import { execFileSync } from "node:child_process";
import process from "node:process";
import { releaseVersion } from "./chrome-version.mjs";

const [, , tag, archive] = process.argv;
const version = releaseVersion(tag);
console.log(`### Chrome Web Store: ${tag}`);

const release = JSON.parse(
	execFileSync("gh", [
		"release",
		"view",
		tag,
		"--json",
		"tagName,isDraft,isPrerelease",
	]),
);
if (
	release.tagName !== tag ||
	release.isDraft !== false ||
	release.isPrerelease !== false
) {
	throw new Error(
		"Select a published GitHub Release that is not a prerelease.",
	);
}

execFileSync("gh", [
	"release",
	"download",
	tag,
	"--pattern",
	`pi-translator-${version}-chrome.zip`,
	"--output",
	archive,
]);
execFileSync("unzip", ["-tqq", archive]);
const manifest = JSON.parse(
	execFileSync("unzip", ["-p", archive, "manifest.json"]),
);
if (
	manifest.name !== "Pi Translator" ||
	manifest.manifest_version !== 3 ||
	manifest.version !== version
) {
	throw new Error(
		"Expected a Pi Translator Manifest V3 package matching the release tag.",
	);
}
console.log("Verified the Chrome ZIP from GitHub Releases.");
