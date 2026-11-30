import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { once } from "node:events";
import {
  CliError,
  classifyError,
  parseError,
  type Api,
  type CallOptions,
} from "./cli";
import { obj } from "./models";

export function isLightweightProfile(config: Record<string, unknown>) {
  return ["browser_core", "browser-core"].includes(
    String(config.desktop_client),
  );
}

export function isOnDemand(config: Record<string, unknown>) {
  return ["on_demand", "on-demand"].includes(String(config.desktop_client));
}

export function usesDedicatedSession(config: Record<string, unknown>) {
  if (isLightweightProfile(config)) throw new CliError("lightweight_profile");
  return config.desktop_client === "dedicated" || isOnDemand(config);
}

export function dedicatedConnectionAction(
  config: Record<string, unknown>,
  action: "connect" | "disconnect" | "recover",
) {
  if (action !== "connect" && isLightweightProfile(config)) return false;
  return usesDedicatedSession(config);
}

export function chatRequest(args: string[], options: CallOptions) {
  const chat = args[args.indexOf("--chat") + 1];
  if (args.includes("--cursor")) throw new CliError("unsupported");
  if (args[0] === "chats" && args[1] === "list")
    return { op: "chats" as const };
  if (
    args[0] === "messages" &&
    args[1] === "list" &&
    args.includes("--chat") &&
    chat
  )
    return { op: "history" as const, chat };
  if (
    args[0] === "--yes" &&
    args[1] === "messages" &&
    args[2] === "send" &&
    args.includes("--chat") &&
    chat &&
    options.mutation &&
    options.body
  )
    return { op: "send" as const, chat, body: options.body };
  throw new CliError("unsupported");
}

// A single process owns this window's browser. Closing stdin ends the session.
export class PersonalSession implements Api {
  private buffer = Buffer.alloc(0);
  private stopped = false;
  private selected?: string;
  isSelected(chat: string) {
    return this.connected && this.selected === chat;
  }
  private waiting?: {
    resolve(value: unknown): void;
    reject(error: Error): void;
  };
  private queue: Promise<unknown> = Promise.resolve();
  private readonly ready: Promise<unknown>;
  private constructor(private child: ChildProcessWithoutNullStreams) {
    this.ready = this.response(120_000);
    let startupError = Buffer.alloc(0);
    const collect = (chunk: Buffer) => {
      startupError = Buffer.concat([startupError, chunk]).subarray(-8192);
    };
    child.stderr.on("data", collect);
    void this.ready.then(
      () => {
        child.stderr.off("data", collect);
        startupError = Buffer.alloc(0);
      },
      () => {},
    );

    child.stdin.on("error", () => this.stop());
    child.once("error", () => this.stop());
    child.once("close", () => {
      const error = parseError(startupError.toString("utf8"));
      this.stop(
        typeof error.kind === "string"
          ? classifyError(error.kind, String(error.message))
          : "desktop_disconnected",
      );
    });
    child.stdout.on("data", (chunk: Buffer) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      if (this.buffer.length > 4 * 1024 * 1024) return this.stop();
      const end = this.buffer.indexOf(10);
      if (end < 0) return;
      if (!this.waiting || end !== this.buffer.length - 1) return this.stop();
      try {
        const parsed: unknown = JSON.parse(
          this.buffer.subarray(0, end).toString("utf8"),
        );
        this.buffer = Buffer.alloc(0);
        this.waiting.resolve(parsed);
      } catch {
        this.stop();
      }
    });
  }
  static async start(
    executable: string,
    prefix: readonly string[],
    profile: string,
    visible = false,
    command: "personal-session" | "work-session" = "personal-session",
    onDemand = false,
    port?: number,
    signal?: AbortSignal,
  ) {
    const child = spawn(
      executable,
      [
        ...prefix,
        "--json",
        "--profile",
        profile,
        "--yes",
        "desktop",
        command,
        ...(port !== undefined ? ["--expected-port", String(port)] : []),
        ...(onDemand ? ["--on-demand"] : []),
        ...(visible ? ["--visible"] : []),
      ],
      { stdio: "pipe", shell: false, windowsHide: true },
    );
    const session = new PersonalSession(child);
    const abort = () => session.stop("cancelled");
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) abort();
    try {
      if (obj(await session.ready).protocol !== 1)
        throw new CliError("protocol");
      return session;
    } catch (error) {
      await session.close();
      throw error;
    } finally {
      signal?.removeEventListener("abort", abort);
    }
  }
  get connected() {
    return !this.stopped;
  }
  private stop(kind = "desktop_disconnected") {
    this.stopped = true;
    this.waiting?.reject(new CliError(kind));
    this.child.stdin.end();
  }
  async close() {
    this.stop();
    if (
      this.child.exitCode !== null ||
      this.child.signalCode !== null ||
      !this.child.pid
    )
      return;
    const timer = setTimeout(() => this.child.kill(), 10000);
    try {
      await once(this.child, "close");
    } finally {
      clearTimeout(timer);
    }
  }
  private response(timeout: number): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.stop(), timeout);
      this.waiting = {
        resolve: (value) => {
          clearTimeout(timer);
          this.waiting = undefined;
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          this.waiting = undefined;
          reject(error);
        },
      };
    });
  }
  private request(
    op: string,
    chat?: string,
    signal?: AbortSignal,
    body?: string,
  ): Promise<unknown> {
    const perform = async () => {
      if (!this.connected || signal?.aborted)
        throw new CliError(
          signal?.aborted ? "cancelled" : "desktop_disconnected",
        );
      if (op === "open") this.selected = undefined;
      const reply = this.response(35_000);
      let value;
      try {
        this.child.stdin.write(JSON.stringify({ op, chat, body }) + "\n");
        value = obj(await reply);
      } catch (error) {
        if (op === "send") throw new CliError("unconfirmed", true);
        throw error;
      }
      if (
        op === "send" &&
        ["draft_review", "draft_exists", "draft_changed"].includes(
          String(value.error),
        )
      )
        throw new CliError("personal_draft");
      if (op === "send" && value.error) {
        const definite = [
          "read_only",
          "invalid_input",
          "profile_changed",
          "chat_not_selected",
          "sign_in",
          "send_unavailable",
          "view_timeout",
          "chat_unavailable",
          "chat_list_unavailable",
        ];
        if (!definite.includes(String(value.error)))
          throw new CliError("unconfirmed", true);
        throw new CliError(
          ["invalid_input", "read_only"].includes(String(value.error))
            ? String(value.error)
            : "personal_send_blocked",
        );
      }
      if (value.error)
        throw new CliError(
          value.error === "sign_in"
            ? "auth"
            : value.error === "chat_not_selected"
              ? "personal_selection"
              : "personal_history",
        );
      if (op === "open" && value.opened === true) this.selected = chat;
      return value;
    };
    const result = this.queue.then(perform);
    this.queue = result.catch(() => {});
    return result;
  }
  open(chat: string) {
    return this.request("open", chat);
  }
  async call(args: string[], options: CallOptions = {}): Promise<unknown> {
    const request = chatRequest(args, options);
    return this.request(request.op, request.chat, options.signal, request.body);
  }
}
