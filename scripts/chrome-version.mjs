import assert from "node:assert/strict";

export function assertChromeVersion(version) {
	assert(
		typeof version === "string" &&
			/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u.test(version) &&
			version.split(".").every((part) => Number(part) <= 65535) &&
			version !== "0.0.0",
		"Package version must be a stable Chrome version (three integers from 0 to 65535, not all zero).",
	);
}

export function releaseVersion(tag) {
	assert(tag?.startsWith("v"), "Expected a release tag in the form vX.Y.Z.");
	const version = tag.slice(1);
	assertChromeVersion(version);
	return version;
}
