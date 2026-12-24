import { readFile, writeFile } from "node:fs/promises";
import process from "node:process";
import { assertChromeVersion } from "./chrome-version.mjs";

const packageJson = JSON.parse(await readFile("package.json", "utf8"));
const manifest = JSON.parse(await readFile("manifest.json", "utf8"));
const version = packageJson.version;

assertChromeVersion(version);

if (process.argv.includes("--check")) {
	if (manifest.version !== version) {
		throw new Error(
			"Manifest version differs from package.json. Run npm run version.",
		);
	}
} else {
	manifest.version = version;
	await writeFile("manifest.json", `${JSON.stringify(manifest, null, "\t")}\n`);
}
