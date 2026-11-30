import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Cli } from "../src/cli";
import {
  PersonalSession,
  dedicatedConnectionAction,
  usesDedicatedSession,
} from "../src/personal-session";

test("dedicated sessions accept only the dedicated profile type", async () => {
  const cli = new Cli(process.execPath);
  for (const client of ["browser_core", "browser-core"]) {
    const config = { desktop_client: client, desktop_account: "personal" };
    assert.equal(dedicatedConnectionAction(config, "disconnect"), false);
    assert.equal(dedicatedConnectionAction(config, "recover"), false);
    assert.throws(() => dedicatedConnectionAction(config, "connect"), {
      kind: "lightweight_profile",
    });
    assert.throws(() => usesDedicatedSession(config), {
      kind: "lightweight_profile",
    });
    await assert.rejects(cli.startPersonal("fixture", config, false), {
      kind: "lightweight_profile",
    });
  }
  assert.equal(usesDedicatedSession({ desktop_client: "browser" }), false);
  assert.equal(usesDedicatedSession({ desktop_client: "dedicated" }), true);
  await cli.close();
});

test("personal history reads never select a chat and the protocol closes on stdin EOF", async () => {
  const dir = await mkdtemp(join(tmpdir(), "teams-personal-protocol-"));
  const file = join(dir, "fixture.cjs"),
    log = join(dir, "requests");
  const source = `
    const fs=require("fs"),readline=require("readline");
    console.log(JSON.stringify({protocol:1}));
    let selected;
    readline.createInterface({input:process.stdin}).on("line",line=>{
      const req=JSON.parse(line); fs.appendFileSync(process.argv[2],req.op+"\\n");
      if(req.op==="open") selected=req.chat;
      console.log(JSON.stringify(req.op==="history" && req.chat!==selected?{error:"chat_not_selected"}:{items:[]}));
    });
    process.stdin.on("end",()=>fs.appendFileSync(process.argv[2],"closed\\n"));
  `;
  await writeFile(file, source);
  try {
    const client = await PersonalSession.start(
      process.execPath,
      [file, log],
      "fixture",
    );
    try {
      await assert.rejects(
        client.call(["messages", "list", "--chat", "chat-b"]),
        { kind: "personal_selection" },
      );
      await client.open("chat-a");
      await client.call(["messages", "list", "--chat", "chat-a"]);
      await assert.rejects(
        client.call(["messages", "list", "--chat", "chat-b"]),
        { kind: "personal_selection" },
      );
    } finally {
      await client.close();
    }
    assert.equal(
      await readFile(log, "utf8"),
      "history\nopen\nhistory\nhistory\nclosed\n",
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a changed or removed profile closes its active personal browser", async () => {
  const dir = await mkdtemp(join(tmpdir(), "teams-personal-profile-"));
  const file = join(dir, "fixture.cjs"),
    state = join(dir, "config"),
    log = join(dir, "closed");
  const saved = {
    desktop_client: "dedicated",
    desktop_account: "personal",
    desktop_port: 9223,
    read_only: true,
    config_path: "fixture",
  };
  await writeFile(state, JSON.stringify(saved));
  await writeFile(
    file,
    `const fs=require('fs'), args=process.argv.slice(4);
    if(args.includes('schema')) console.log(JSON.stringify({version:"0.2.7",commands:["profile list","chats list","messages list","messages send","messages status","desktop personal-session"].map(name=>({name}))}));
    else if(args.includes('config')) console.log(fs.readFileSync(process.argv[2],"utf8"));
    else if(args.includes('personal-session')){
      console.log('{"protocol":1}');process.stdin.resume();
      process.stdin.on("end",()=>fs.appendFileSync(process.argv[3],"closed\\n"));
    }else process.exitCode=1;`,
  );
  const client = new Cli(process.execPath, () => {}, [file, state, log]);
  try {
    await client.verify();
    await client.startPersonal("fixture", saved, false);
    await writeFile(state, JSON.stringify({ ...saved, read_only: false }));
    await client.reconcilePersonal([{ name: "fixture", backend: "desktop" }]);
    assert.equal(client.hasPersonalSession, false);
    assert.equal(await readFile(log, "utf8"), "closed\n");
    await client.startPersonal(
      "fixture",
      { ...saved, read_only: false },
      false,
    );
    await client.reconcilePersonal([]);
    assert.equal(await readFile(log, "utf8"), "closed\nclosed\n");
  } finally {
    await client.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("managed release verification requires the pinned version and session protocol used by the extension", async () => {
  const commands = [
    "profile list",
    "chats list",
    "messages list",
    "messages send",
    "messages status",
    "desktop supervise",
  ].map((name) => ({ name }));
  const requests = ["chats", "open", "history", "send", "close"];
  const protocol = {
    version: 1,
    transport: "stdio",
    on_demand: true,
    requests,
  };
  const dir = await mkdtemp(join(tmpdir(), "teams-managed-schema-"));
  const path = join(dir, "schema.cjs");
  const cli = new Cli(process.execPath, () => {}, [path]);
  async function fixture(
    value?: object,
    version = "0.2.7",
    scoped = version.includes("-"),
    transport = "tls_loopback",
  ) {
    const schema = {
      version,
      extensions: { backends: { desktop: { shared_sessions: !scoped } } },
      commands: [
        ...commands.filter(
          ({ name }) => !(scoped && name === "desktop supervise"),
        ),
        ...(scoped
          ? [
              {
                name: "desktop chat-port",
                extensions: {
                  protocol: { version: 1, transport, profile: "on_demand" },
                },
              },
            ]
          : []),
        ...(value
          ? ["personal", "work"].map((account) => ({
              name: `desktop ${account}-session`,
              extensions: { protocol: value },
            }))
          : []),
      ],
    };
    await writeFile(
      path,
      "console.log(" + JSON.stringify(JSON.stringify(schema)) + ")",
    );
  }
  try {
    await fixture();
    assert.equal(await cli.verify(), "0.2.7");
    await assert.rejects(cli.verify(undefined, true), /separately signed-in/);
    await assert.rejects(cli.verify("0.2.8"), /pinned release/);
    if (process.platform !== "win32") {
      for (const invalid of [
        undefined,
        { ...protocol, transport: "http" },
        { ...protocol, on_demand: false },
        { ...protocol, version: 2 },
        { ...protocol, requests: requests.slice(0, -1) },
      ]) {
        await fixture(invalid);
        await assert.rejects(cli.verify("0.2.7"), /personal chat protocol/);
      }
    }
    await fixture(protocol);
    assert.equal(await cli.verify("0.2.7"), "0.2.7");
    await fixture(protocol, "0.2.7-rc.1", false);
    await assert.rejects(cli.verify("0.2.7-rc.1"), /separately signed-in/);
    if (process.platform !== "win32") {
      await fixture(protocol, "0.2.7-rc.1", true, "http");
      await assert.rejects(cli.verify("0.2.7-rc.1"), /authenticated on-demand/);
    }
    await fixture(protocol, "0.2.7-rc.1");
    await assert.rejects(cli.verify(), /stable/);
    assert.equal(await cli.verify("0.2.7-rc.1"), "0.2.7-rc.1");
    assert.equal(
      cli.needsSeparateProfile({
        backend: "desktop",
        desktop_client: "native",
      }),
      true,
    );
    assert.equal(cli.needsSeparateProfile({ backend: "graph" }), false);
    await assert.rejects(cli.verify("0.2.7-rc.2"), /pinned release/);
    if (process.platform !== "win32") {
      await fixture({ ...protocol, on_demand: false }, "0.2.7-rc.1");
      await assert.rejects(cli.verify("0.2.7-rc.1"), /personal chat protocol/);
    }
  } finally {
    await cli.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("on-demand rejects unsupported actions before starting a process", async () => {
  const cli = new Cli("/nonexistent/teams-test");
  const api = cli.onDemand("fixture", { desktop_client: "on_demand" });
  for (const args of [
    ["messages", "status", "--chat", "a"],
    ["chats", "list", "--cursor", "old"],
  ]) {
    await assert.rejects(api.call(args), { kind: "unsupported" });
    assert.equal(cli.hasPersonalSession, false);
  }
});

test("a browser profile locked by another window reports a busy connection", async () => {
  const cli =
    "console.error(JSON.stringify({error:{kind:'desktop_error',message:'This Teams browser is already open in another window.'}}));process.exitCode=1";
  await assert.rejects(
    PersonalSession.start(process.execPath, ["-e", cli, "--"], "fixture"),
    { kind: "desktop_busy" },
  );
});

test("an exited sign-in worker does not block the next on-demand read", async () => {
  const dir = await mkdtemp(join(tmpdir(), "teams-ended-sign-in-"));
  const file = join(dir, "fixture.cjs");
  const saved = {
    desktop_client: "on_demand",
    desktop_port: 9223,
    desktop_account: "personal",
    read_only: true,
  };
  await writeFile(
    file,
    `
  const args=process.argv,readline=require("node:readline");
  if(args.includes("schema")) console.log(JSON.stringify({version:"0.2.7", commands:["profile list","chats list","messages list","messages send","messages status","desktop personal-session"].map(name=>({name}))}));
  else if(args.includes("config")) console.log(${JSON.stringify(JSON.stringify(saved))});
  else if(args.includes("personal-session")) {
    console.log('{"protocol":1}');
    if(args.includes("--visible")) setTimeout(()=>process.exit(0),50);
    else readline.createInterface({input:process.stdin}).once("line",()=>console.log('{"items":[]}'));
  }`,
  );
  const cli = new Cli(process.execPath, () => {}, [file]);
  try {
    await cli.verify();
    await cli.startPersonal("fixture", saved, true);
    const deadline = Date.now() + 3000;
    while (cli.hasPersonalSession && Date.now() < deadline)
      await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(cli.hasPersonalSession, false);
    assert.deepEqual(
      await cli.onDemand("fixture", saved).call(["chats", "list"]),
      { items: [] },
    );
  } finally {
    await cli.close();
    await rm(dir, { recursive: true, force: true });
  }
});
