import { readFile } from "node:fs/promises";
import process from "node:process";
import { setTimeout } from "node:timers/promises";
import { releaseVersion } from "./chrome-version.mjs";

const accepted = ["PENDING_REVIEW", "PUBLISHED", "PUBLISHED_TO_TESTERS"];

function compareVersions(storeVersion, version) {
	if (!/^\d+(\.\d+){0,3}$/u.test(storeVersion)) {
		throw new Error(
			"Cannot verify the store version. Check the Developer Dashboard.",
		);
	}
	const a = storeVersion.split(".").map(Number);
	const b = version.split(".").map(Number);
	for (let i = 0; i < 4; i++) {
		const difference = (a[i] ?? 0) - (b[i] ?? 0);
		if (difference !== 0) return difference;
	}
	return 0;
}

function checkStoreStatus(status, version) {
	if (status.takenDown || status.lastAsyncUploadState === "IN_PROGRESS") {
		throw new Error(
			"Item taken down or upload in progress. Check the Developer Dashboard.",
		);
	}
	for (const revision of [
		status.submittedItemRevisionStatus,
		status.publishedItemRevisionStatus,
	]) {
		if (!revision) continue;
		const { state, distributionChannels } = revision;
		if (!distributionChannels?.length) {
			throw new Error(
				"Cannot verify the store revision. Check the Developer Dashboard.",
			);
		}
		for (const { crxVersion } of distributionChannels) {
			const difference = compareVersions(crxVersion, version);
			if (
				difference === 0 &&
				(accepted.includes(state) || state === "STAGED")
			) {
				return state;
			}
			if (difference >= 0) {
				throw new Error(
					`Store version ${crxVersion} is ${state}. Check the Developer Dashboard.`,
				);
			}
		}
		if (
			!["REJECTED", "CANCELLED", "PUBLISHED", "PUBLISHED_TO_TESTERS"].includes(
				state,
			)
		) {
			throw new Error(
				`Another submission is ${state}. Check the Developer Dashboard.`,
			);
		}
	}
}

export async function submitChromeRelease({
	version,
	archive,
	publisherId,
	extensionId,
	token,
}) {
	if (
		!token ||
		!/^[\w-]+$/u.test(publisherId ?? "") ||
		!/^[a-p]{32}$/u.test(extensionId ?? "")
	) {
		throw new Error(
			"Check the Chrome Web Store publisher ID, extension ID and access token.",
		);
	}
	const item = `v2/publishers/${publisherId}/items/${extensionId}`;
	async function request(method, body) {
		const upload = method === "upload";
		const url = `https://chromewebstore.googleapis.com/${upload ? "upload/" : ""}${item}:${method}`;
		const headers = { Authorization: `Bearer ${token}` };
		if (body)
			headers["Content-Type"] = upload ? "application/zip" : "application/json";
		const response = await fetch(url, {
			method: body ? "POST" : "GET",
			headers,
			body,
			redirect: "error",
			signal: AbortSignal.timeout(60_000),
		});
		if (!response.ok) {
			throw new Error(
				`Chrome Web Store ${method} failed (HTTP ${response.status}).`,
			);
		}
		const data = await response.json();
		if (data.itemId !== extensionId) {
			throw new Error(`Unexpected item in ${method} response.`);
		}
		return data;
	}

	const existing = checkStoreStatus(await request("fetchStatus"), version);
	if (existing) return `No upload needed. Store status: ${existing}.`;

	const upload = await request("upload", archive);
	let state = upload.uploadState;
	if (state === "SUCCEEDED" && upload.crxVersion !== version) {
		throw new Error("The uploaded version does not match the release tag.");
	}
	for (let attempt = 0; state === "IN_PROGRESS" && attempt < 24; attempt++) {
		await setTimeout(5000);
		state = (await request("fetchStatus")).lastAsyncUploadState;
	}
	if (state !== "SUCCEEDED") {
		throw new Error(
			`Chrome Web Store upload did not succeed: ${state ?? "unknown"}.`,
		);
	}

	const submission = await request(
		"publish",
		JSON.stringify({ publishType: "DEFAULT_PUBLISH" }),
	);
	if (!accepted.includes(submission.state)) {
		throw new Error(
			`Unexpected submission state: ${submission.state ?? "unknown"}.`,
		);
	}
	const warnings = submission.warningInfo?.warnings?.length ?? 0;
	return `Submitted to Chrome Web Store. Store status: ${submission.state}.${warnings ? ` Check ${warnings} warning(s) in the Developer Dashboard.` : ""}`;
}

if (import.meta.main) {
	const result = await submitChromeRelease({
		version: releaseVersion(process.argv[2]),
		archive: await readFile(process.argv[3]),
		publisherId: process.env.CWS_PUBLISHER_ID,
		extensionId: process.env.CWS_EXTENSION_ID,
		token: process.env.CWS_ACCESS_TOKEN,
	});
	console.log(result);
}
