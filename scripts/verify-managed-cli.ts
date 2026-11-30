// Exercise the public download in a new installation with disposable CLI profiles.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Cli } from "../src/cli";
import { CLI_VERSION, installCli } from "../src/installer";
import { obj } from "../src/models";

async function main() {
  const root = await mkdtemp(join(tmpdir(), "teams-release-"));
  try {
    await installCli(root, {
      verify: async (executable) => {
        const cli = new Cli(executable);
        try {
          await cli.verify(CLI_VERSION);
          const env = { XDG_CONFIG_HOME: join(root, "config") };
          const configPath = join(env.XDG_CONFIG_HOME, "teams", "config.toml");
          assert.equal(await cli.call(["config", "path"], { env }), configPath);
          await cli.call(["init", "--backend", "graph", "--no-login"], {
            env,
            profile: "graph-check",
          });
          for (const client of ["native", "browser"]) {
            await assert.rejects(
              cli.call(
                [
                  "init",
                  "--backend",
                  "desktop",
                  "--desktop-client",
                  client,
                  "--no-login",
                ],
                { env, profile: "unsupported-check" },
              ),
              (error: unknown) =>
                error instanceof Error &&
                "kind" in error &&
                error.kind === "unsupported",
            );
          }
          const routes: string[][] = [];
          if (process.platform !== "win32")
            routes.push(
              ["on-demand", "personal"],
              ["on-demand", "work-school"],
              ["dedicated", "personal"],
              ["dedicated", "work-school"],
            );
          for (const [client, account] of routes) {
            const options = {
              profile: `release-check-${client}-${account}`,
              env,
            };
            await cli.call(
              [
                "init",
                "--backend",
                "desktop",
                "--desktop-client",
                client,
                "--desktop-account",
                account,
                "--no-login",
              ],
              options,
            );
            const profile = obj(await cli.call(["config", "show"], options));
            assert.equal(profile.config_path, configPath);
            assert.equal(profile.desktop_client, client.replace("-", "_"));
            assert.equal(profile.desktop_account, account.replace("-", "_"));
          }
        } finally {
          await cli.close();
        }
      },
    });
    console.log(
      `Verified managed Teams CLI ${CLI_VERSION} on ${process.platform}.`,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Managed CLI verification failed.",
  );
  process.exitCode = 1;
});
