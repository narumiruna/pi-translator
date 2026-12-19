import assert from "node:assert/strict";
import { access, cp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const dist = path.resolve(import.meta.dirname, "../dist");
const chromeDir = path.join(dist, "chrome");
const ladybirdDir = path.join(dist, "ladybird");
const manifest = JSON.parse(
	await readFile(path.join(chromeDir, "manifest.json"), "utf8"),
);

// Ladybird runs background modules in a page and rejects a worker-only manifest.
const worker = manifest.background?.service_worker;
assert.ok(worker, "Missing Chrome background service worker");
assert.equal(manifest.background.type, "module");
manifest.background = { scripts: [worker], type: "module" };

await rm(ladybirdDir, { recursive: true, force: true });
await cp(chromeDir, ladybirdDir, { recursive: true });
await access(path.join(ladybirdDir, worker));
await writeFile(
	path.join(ladybirdDir, "manifest.json"),
	`${JSON.stringify(manifest, null, "\t")}\n`,
);
