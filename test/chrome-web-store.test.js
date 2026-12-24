import assert from "node:assert/strict";
import { afterEach, test, vi } from "vitest";
import { submitChromeRelease } from "../scripts/submit-chrome-web-store.mjs";

vi.mock("node:timers/promises", () => ({ setTimeout: vi.fn() }));

const release = {
	version: "0.3.0",
	archive: new Uint8Array([80, 75]),
	publisherId: "publisher-id",
	extensionId: "a".repeat(32),
	token: "test-token",
};
const item = `v2/publishers/${release.publisherId}/items/${release.extensionId}`;
const origin = "https://chromewebstore.googleapis.com";
const uploaded = { uploadState: "SUCCEEDED", crxVersion: release.version };

function revision(state, ...versions) {
	return {
		state,
		distributionChannels: versions.map((crxVersion) => ({ crxVersion })),
	};
}

function mockStore(...responses) {
	const request = vi.fn(async () => {
		const data = responses.shift();
		assert.ok(data, "Unexpected store request");
		return data instanceof Response
			? data
			: Response.json({ itemId: release.extensionId, ...data });
	});
	vi.stubGlobal("fetch", request);
	return request.mock.calls;
}

afterEach(() => vi.unstubAllGlobals());

test("upload the release ZIP and request normal review, not immediate publication", async () => {
	const calls = mockStore(
		{ publishedItemRevisionStatus: revision("PUBLISHED", "0.1.6") },
		uploaded,
		{ state: "PENDING_REVIEW" },
	);
	assert.match(await submitChromeRelease(release), /PENDING_REVIEW/u);
	assert.deepEqual(
		calls.map(([url, options]) => [options.method, url]),
		[
			["GET", `${origin}/${item}:fetchStatus`],
			["POST", `${origin}/upload/${item}:upload`],
			["POST", `${origin}/${item}:publish`],
		],
	);
	for (const [, { headers, redirect }] of calls) {
		assert.equal(headers.Authorization, `Bearer ${release.token}`);
		assert.equal(redirect, "error");
	}
	assert.equal(calls[1][1].body, release.archive);
	assert.equal(calls[1][1].headers["Content-Type"], "application/zip");
	assert.deepEqual(JSON.parse(calls[2][1].body), {
		publishType: "DEFAULT_PUBLISH",
	});
});

test("wait for asynchronous upload success before submitting", async () => {
	const calls = mockStore(
		{},
		{ uploadState: "IN_PROGRESS" },
		{ lastAsyncUploadState: "IN_PROGRESS" },
		{ lastAsyncUploadState: "SUCCEEDED" },
		{ state: "PUBLISHED_TO_TESTERS" },
	);
	assert.match(await submitChromeRelease(release), /PUBLISHED_TO_TESTERS/u);
	assert.deepEqual(
		calls.map(([url]) => url.split(":").at(-1)),
		["fetchStatus", "upload", "fetchStatus", "fetchStatus", "publish"],
	);
});

test.each(["PENDING_REVIEW", "STAGED", "PUBLISHED", "PUBLISHED_TO_TESTERS"])(
	"do not upload a version already in state %s",
	async (state) => {
		const key = state.startsWith("PUBLISHED")
			? "publishedItemRevisionStatus"
			: "submittedItemRevisionStatus";
		const calls = mockStore({ [key]: revision(state, "0.2.0", "0.3.0.0") });
		const result = await submitChromeRelease(release);
		assert.ok(result.includes(state));
		assert.equal(calls.length, 1);
	},
);

test.each([
	{ takenDown: true },
	{ lastAsyncUploadState: "IN_PROGRESS" },
	{ submittedItemRevisionStatus: revision("PENDING_REVIEW", "0.2.0") },
	{ submittedItemRevisionStatus: revision("REJECTED", "0.3.0") },
	{ publishedItemRevisionStatus: revision("PUBLISHED", "0.10.0") },
	{ publishedItemRevisionStatus: revision("PUBLISHED") },
	{ itemId: "different-item" },
])("stop before upload on conflicting store status %j", async (status) => {
	const calls = mockStore(status);
	await assert.rejects(
		submitChromeRelease(release),
		/Developer Dashboard|Unexpected item/u,
	);
	assert.equal(calls.length, 1);
});

test.each([
	[{ uploadState: "FAILED" }],
	[{ ...uploaded, crxVersion: "0.2.0" }],
	[{ uploadState: "IN_PROGRESS" }, { lastAsyncUploadState: "FAILED" }],
])("never publish after an unsuccessful upload %j", async (...responses) => {
	const calls = mockStore({}, ...responses);
	await assert.rejects(submitChromeRelease(release), /upload/u);
	assert.equal(calls.length, 1 + responses.length);
});

test("stop polling if the upload does not finish", async () => {
	const calls = mockStore(
		{},
		{ uploadState: "IN_PROGRESS" },
		...Array(24).fill({ lastAsyncUploadState: "IN_PROGRESS" }),
	);
	await assert.rejects(submitChromeRelease(release), /IN_PROGRESS/u);
	assert.equal(calls.length, 26);
});

test("fail on a rejected submission or HTTP error without logging the response body", async () => {
	mockStore({}, uploaded, { state: "REJECTED" });
	await assert.rejects(submitChromeRelease(release), /REJECTED/u);
	mockStore(new Response("private details", { status: 403 }));
	await assert.rejects(submitChromeRelease(release), {
		message: "Chrome Web Store fetchStatus failed (HTTP 403).",
	});
});
