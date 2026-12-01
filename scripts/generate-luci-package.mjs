import assert from "node:assert/strict";
import { cp, mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const name = "luci-app-portweaver";
const repo = fileURLToPath(new URL("../", import.meta.url));
const template = join(repo, "package", name);
const dist = join(repo, "dist", "package", name);
const viewDir = "htdocs/luci-static/resources/view";

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
for (const entry of ["Makefile", "root", "po"]) {
  await cp(join(template, entry), join(dist, entry), { recursive: true });
}
await cp(join(repo, "dist/luci"), join(dist, viewDir, "portweaver"), {
  recursive: true,
});

async function readPackageFile(path) {
  const text = await readFile(join(dist, path), "utf8");
  assert(text.trim(), `Empty package file: ${path}`);
  return text;
}

const menu = JSON.parse(
  await readPackageFile(`root/usr/share/luci/menu.d/${name}.json`),
)["admin/network/portweaver"];
assert.equal(menu?.action?.type, "view");
assert.equal(menu.action.path, "portweaver/config");
assert(menu.depends?.acl?.includes(name), `Menu must require ${name} ACL`);

const acl = JSON.parse(
  await readPackageFile(`root/usr/share/rpcd/acl.d/${name}.json`),
);
assert(acl[name], `Missing ${name} ACL`);

const config = await readPackageFile(`${viewDir}/${menu.action.path}.js`);
assert(config.startsWith("'use strict';"), "Missing LuCI entry header");
assert(config.trimEnd().endsWith("return main;"), "Missing LuCI module return");
assert(config.includes('"portweaver-taplo"'), "Missing Taplo worker reference");
await readPackageFile(`${viewDir}/portweaver/async/portweaver-taplo.js`);
await readPackageFile("root/etc/uci-defaults/40_luci-portweaver");
await readPackageFile("po/zh_Hans/portweaver.po");

console.log(`Generated and validated dist/package/${name}`);
