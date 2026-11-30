import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

test("VSIX packaging requires a successful managed CLI check before building", async (t) => {
  const project = JSON.parse(await readFile("package.json", "utf8"));
  const cwd = await mkdtemp(join(tmpdir(), "teams-package-test-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await mkdir(join(cwd, "scripts"));
  await writeFile(join(cwd, "scripts/licenses.mjs"), "");
  await writeFile(join(cwd, "README.md"), "# Package test\n");
  await writeFile(join(cwd, "LICENSE"), "MIT\n");
  await writeFile(
    join(cwd, "test.cjs"),
    [
      "const step = process.argv[2];",
      "console.log('fixture step ' + step);",
      "if (step === 'verify' && process.env.FIXTURE_CLI === 'incompatible') process.exitCode = 1;",
    ].join("\n"),
  );
  await writeFile(
    join(cwd, "package.json"),
    JSON.stringify({
      name: project.name,
      version: project.version,
      publisher: project.publisher,
      engines: project.engines,
      repository: project.repository,
      scripts: {
        "vscode:prepublish": project.scripts["vscode:prepublish"],
        "verify:managed-cli": "node test.cjs verify",
        check: "node test.cjs check",
        build: "node test.cjs build",
      },
    }),
  );
  const artifact = join(cwd, "result.vsix");
  for (const compatibility of ["incompatible", "compatible"]) {
    const run = spawnSync(
      process.execPath,
      [
        resolve("node_modules/@vscode/vsce/vsce"),
        "package",
        "--no-dependencies",
        "--githubBranch",
        "main",
        "--out",
        artifact,
      ],
      {
        cwd,
        env: { ...process.env, FIXTURE_CLI: compatibility },
        encoding: "utf8",
        timeout: 60000,
      },
    );
    assert.ifError(run.error);
    const output = run.stdout + run.stderr;
    assert.match(output, /fixture step verify/, output);
    if (compatibility === "incompatible") {
      assert.notEqual(run.status, 0);
      assert.doesNotMatch(output, /fixture step build/);
      assert.equal(existsSync(artifact), false);
    } else {
      assert.equal(run.status, 0, output);
      assert.match(output, /fixture step build/);
      assert.equal(existsSync(artifact), true);
    }
  }
});

test("preview verification requires both Marketplace channel markers", async (t) => {
  const { default: JSZip } = await import("jszip");
  const cwd = await mkdtemp(join(tmpdir(), "teams-preview-channel-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const project = JSON.parse(await readFile("package.json", "utf8"));
  assert.equal(project.preview, true);
  await writeFile(join(cwd, "package.json"), JSON.stringify(project));
  const zip = new JSZip();
  zip.file("extension/package.json", JSON.stringify(project));
  for (const path of [
    "[Content_Types].xml",
    "extension/LICENSE.txt",
    "extension/THIRD_PARTY_NOTICES.md",
    "extension/changelog.md",
    "extension/readme.md",
    "extension/media/teams.svg",
    "extension/media/icon.png",
  ])
    zip.file(path, "fixture");
  await mkdir(join(cwd, "dist"));
  for (const name of [
    "extension.js",
    "conversation.js",
    "conversation.css",
    "sidebar.js",
    "sidebar.css",
  ]) {
    await writeFile(join(cwd, "dist", name), "fixture");
    zip.file("extension/dist/" + name, "fixture");
  }
  const artifact = join(cwd, project.name + "-" + project.version + ".vsix");
  for (const [gallery, prerelease] of [
    [true, false],
    [false, true],
    [true, true],
  ]) {
    zip.file(
      "extension.vsixmanifest",
      "<GalleryFlags>" +
        (gallery ? "Preview" : "Public") +
        "</GalleryFlags>" +
        (prerelease
          ? '<Property Id="Microsoft.VisualStudio.Code.PreRelease" Value="true"/>'
          : ""),
    );
    await writeFile(artifact, await zip.generateAsync({ type: "nodebuffer" }));
    const run = spawnSync(
      process.execPath,
      [resolve("scripts/verify-package.mjs")],
      { cwd, encoding: "utf8", timeout: 15000 },
    );
    assert.ifError(run.error);
    if (gallery && prerelease) {
      assert.equal(run.status, 0, run.stderr);
      assert.equal(JSON.parse(run.stdout).preRelease, true);
    } else {
      assert.notEqual(run.status, 0);
      assert.match(run.stderr, /both Marketplace preview flags/);
    }
  }
});
