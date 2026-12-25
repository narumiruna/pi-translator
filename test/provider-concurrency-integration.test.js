import assert from "node:assert/strict";
import { setImmediate as flush } from "node:timers/promises";
import { afterEach, test, vi } from "vitest";
import { createBackgroundController } from "../src/background/controller.js";
import { createPdfController } from "../src/background/pdf-controller.js";
import { createBackgroundPlatform } from "../src/background/platform.js";
import { waitForAbortable } from "../src/shared/abort.js";
import * as Appearance from "../src/shared/appearance.js";
import * as Messages from "../src/shared/messages.js";
import * as Pdf from "../src/shared/pdf.js";
import * as Settings from "../src/shared/settings.js";
import * as TranslationSession from "../src/shared/translation-session.js";
import {
	clearTranslationCache,
	createTranslationApi,
} from "../src/translation/api.js";
import { createProviderScheduler } from "../src/translation/provider-scheduler.js";

const settings = {
	...Settings.DEFAULT_SETTINGS,
	userPromptTemplate: "{{sourcePayload}}",
	selectionPanelPositionMode: "bottom-right",
};
const tab = (id) => ({ id, url: "https://example.invalid/article" });
const caption = { id: "caption", kind: "subtitle", text: "Visible caption" };
const items = (prefix, count = 1) =>
	Array.from({ length: count }, (_, i) => ({
		id: `${prefix}-${i}`,
		text: `${prefix} paragraph ${i}`,
	}));

afterEach(() => {
	vi.useRealTimers();
	clearTranslationCache();
});

async function openPdf({ Api, chrome, platform }) {
	const controller = createPdfController({ Api, chrome, platform, Pdf });
	const ready = Promise.withResolvers();
	const posted = [];
	let send;
	controller.handleConnect({
		name: Pdf.PDF_PORT_NAME,
		sender: {
			id: chrome.runtime.id,
			tab: tab(77),
			url: chrome.runtime.getURL(Pdf.PDF_READER_PATH),
		},
		onMessage: {
			addListener(listener) {
				send = listener;
			},
		},
		onDisconnect: { addListener() {} },
		postMessage(message) {
			posted.push(message);
			ready.resolve(message);
		},
	});
	send({ type: "start", launchToken: "local" });
	const { type, sessionId } = await ready.promise;
	assert.equal(type, "session-started");
	return {
		posted,
		document(documentId, count) {
			send({ type: "document", sessionId, documentId });
			send({
				type: "queue",
				sessionId,
				documentId,
				requestId: documentId,
				items: items(documentId, count),
			});
		},
		cancel: () => send({ type: "cancel", sessionId }),
	};
}

async function fixture(limits) {
	const active = new Set();
	const started = [];
	let peak = 0;
	const runtime = {
		getModelCacheIdentity: async () => "fixture",
		async complete(_settings, { userPrompt }, { signal }) {
			const { id } = JSON.parse(userPrompt);
			const call = { id, ...Promise.withResolvers() };
			started.push(id);
			active.add(call);
			peak = Math.max(peak, active.size);
			try {
				await waitForAbortable(call.promise, signal);
				const translations = [{ id, translatedText: `Translated ${id}` }];
				return { text: JSON.stringify({ translations }) };
			} finally {
				active.delete(call);
			}
		},
	};
	const scheduler = createProviderScheduler();
	if (limits) scheduler.setLimits(limits);
	const Api = createTranslationApi(runtime, scheduler);
	const rendered = [];
	const panels = [];
	const chrome = {
		runtime: {
			id: "extension",
			getURL: (path) => `chrome-extension://extension/${path}`,
		},
		action: {
			setBadgeText: async () => {},
			setBadgeBackgroundColor: async () => {},
		},
		permissions: { contains: async () => true },
		tabs: {
			get: async (id) => tab(id),
			async sendMessage(_tab, { type, payload }) {
				if (type.startsWith("render-selection-"))
					panels.push([type, payload.requestId]);
				const renderedIds = payload?.translations?.map(({ id }) => id) || [];
				rendered.push(...renderedIds);
				return { ok: true, renderedIds };
			},
		},
	};
	const platform = createBackgroundPlatform({
		chrome,
		Appearance,
		Messages,
		Settings: { ...Settings, getSettings: async () => settings },
		EmbeddedFrames: { discoverEmbeddedFrames: async () => [] },
	});
	const controller = createBackgroundController({
		Api,
		chrome,
		platform,
		Messages,
		Settings,
		TranslationSession,
		SiteProfiles: {},
	});
	const pdf = await openPdf({ Api, chrome, platform });
	return {
		controller,
		pdf,
		panels,
		rendered,
		scheduler,
		started,
		get peak() {
			return peak;
		},
		activeIds: () => Array.from(active, (call) => call.id).sort(),
		async finish(...ids) {
			for (const call of active) {
				if (!ids.length || ids.includes(call.id)) call.resolve();
			}
			await flush();
		},
		async queue(tabId, items, frameId = 0) {
			const { sessionId } = controller.pageTranslationQueue.create(
				tabId,
				settings,
				frameId,
			);
			const result = await controller.handleRuntimeMessage(
				Messages.queuePageTranslationItems({ sessionId, items }),
				{ id: chrome.runtime.id, tab: tab(tabId), frameId },
			);
			assert.equal(result.queued, items.length);
			return sessionId;
		},
	};
}

async function fillThreeSlots() {
	const f = await fixture({ openai: 3 });
	await f.queue(1, items("page"));
	await f.queue(1, items("frame"), 7);
	await f.queue(2, items("other"));
	await flush();
	assert.deepEqual(f.activeIds(), ["frame-0", "other-0", "page-0"]);
	return f;
}

test("tabs, frames, PDF, subtitles, selection and Test Connection share three slots", async () => {
	const f = await fillThreeSlots();
	f.pdf.document("pdf", 2);
	await flush();
	const selection = f.controller.translateSelection(4, "Selected text", 0);
	await f.queue(3, [caption]);
	await flush();
	assert.deepEqual(f.activeIds(), ["frame-0", "other-0", "page-0"]);

	// Both interactive requests must pass the already queued PDF blocks.
	await f.finish("page-0", "frame-0");
	assert.deepEqual(f.activeIds(), ["caption", "other-0", "selection"]);
	const connection = f.controller.handleRuntimeMessage(
		{
			type: Messages.MESSAGE_TYPES.TEST_CONNECTION,
			payload: { ...settings, providerConcurrency: { openai: 10 } },
		},
		{ id: "extension", url: "chrome-extension://extension/options.html" },
	);
	await flush();
	assert.equal(f.started.length, 5, "the draft must not raise the saved limit");
	await f.finish();
	assert.deepEqual(f.activeIds(), ["pdf-0", "pdf-1", "sample"]);
	await f.finish();
	assert.equal((await selection).ok, true);
	assert.equal((await connection).translation, "Translated sample");
	assert.equal(f.pdf.posted.at(-1).completedIds.length, 2);
	assert.deepEqual(f.rendered.sort(), [
		"caption",
		"frame-0",
		"other-0",
		"page-0",
	]);
	assert.equal(f.peak, 3);
	assert.deepEqual(f.activeIds(), []);
});

test("restore, PDF replacement, tab closure and video change cancel only their own work", async () => {
	const f = await fillThreeSlots();
	f.pdf.document("old", 3);
	await flush();
	await f.controller.restoreOriginalPage(tab(1), () => true);
	await flush();
	assert.deepEqual(f.activeIds(), ["old-0", "old-1", "other-0"]);
	f.pdf.document("new", 3);
	await flush();
	assert.deepEqual(f.activeIds(), ["new-0", "new-1", "other-0"]);

	const sessionId = await f.queue(3, [caption]);
	const selection = f.controller.translateSelection(4, "Closed tab", 0);
	await flush();
	f.controller.cancelTabSelections(4);
	f.pdf.cancel();
	await flush();
	assert.deepEqual(f.activeIds(), ["caption", "other-0"]);
	assert.equal((await selection).stale, true);
	const result = await f.controller.handleRuntimeMessage(
		Messages.cancelYoutubeSubtitleTranslation({
			sessionId,
			videoKey: "old-video",
		}),
		{ id: "extension", tab: tab(3), frameId: 0 },
	);
	assert.equal(result.cancelled, true);
	await flush();
	assert.deepEqual(f.activeIds(), ["other-0"]);
	await f.finish();
	assert.deepEqual(f.rendered, ["other-0"]);
	assert.equal(f.pdf.posted.at(-1).type, "cancelled");
	assert.deepEqual(f.started.slice(3).sort(), [
		"caption",
		"new-0",
		"new-1",
		"old-0",
		"old-1",
	]);
	assert.equal(f.peak, 3);
});

test("queued timed requests are promoted only when playback reaches the cue", async () => {
	const f = await fixture({ openai: 1 });
	await f.queue(1, items("active"));
	await flush();
	f.pdf.document("pdf", 1);
	await flush();
	const queue = f.controller.pageTranslationQueue;
	const { sessionId } = queue.create(2, settings);
	const timed = (id) => ({
		id,
		cueId: id,
		kind: "subtitle",
		text: id,
		cueStartMs: 5000,
		durationMs: 1000,
	});
	const cue = timed("now");
	queue.enqueue(2, sessionId, [cue], 0, {
		placement: "back",
		isCurrentCue: () => false,
	});
	await flush();
	queue.enqueue(2, sessionId, [cue, timed("later")], 0, {
		placement: "back",
		isCurrentCue: (item) => item.cueId === "now",
	});
	await f.finish("active-0");
	assert.deepEqual(f.activeIds(), ["now"]);
	await f.finish();
	assert.deepEqual(f.activeIds(), ["pdf-0"]);
	await f.finish();
	assert.deepEqual(f.activeIds(), ["later"]);
	await f.finish();
	assert.equal(f.peak, 1);
});

test("two seeks while blocked promote only the last current cue", async () => {
	const f = await fixture({ openai: 1 });
	await f.queue(1, items("active"));
	await flush();
	const queue = f.controller.pageTranslationQueue;
	const { sessionId } = queue.create(2, settings);
	for (const id of ["future", "seek1", "seek2"]) {
		const cue = {
			id,
			cueId: id,
			kind: "subtitle",
			text: id,
			cueStartMs: 0,
			durationMs: 1000,
		};
		queue.enqueue(2, sessionId, [cue], 0, {
			isCurrentCue: (item) => id !== "future" && item.cueId === id,
		});
		await flush();
	}
	await f.finish();
	assert.deepEqual(f.activeIds(), ["seek2"]);
	await f.finish();
	await f.finish();
	await f.finish();
	assert.deepEqual(f.started, ["active-0", "seek2", "future", "seek1"]);
	assert.equal(f.peak, 1);
});

test("navigation cancels a retry before runtime initialization finishes", async () => {
	const f = await fixture();
	const ready = Promise.withResolvers();
	const retry = f.controller.handleRuntimeMessage(
		Messages.retrySelectionTranslation({ sourceText: "Old selection" }),
		{ id: "extension", tab: tab(4), frameId: 0 },
		ready.promise,
	);
	await flush();
	f.controller.cancelTabSelections(4);
	ready.resolve();
	await flush();
	assert.deepEqual(f.started, []);
	assert.deepEqual(f.panels, []);
	assert.equal((await retry).stale, true);
});

test("selection retry uses a fresh panel ID and serializes chunks even with spare slots", async () => {
	vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
	const f = await fixture({ openai: 3 });
	const sourceText = "Selection text. ".repeat(400);
	const first = f.controller.translateSelection(4, sourceText, 0);
	await flush();
	await vi.advanceTimersByTimeAsync(120_000);
	const failed = await first;
	assert.equal(failed.ok, false);
	const retry = f.controller.handleRuntimeMessage(
		Messages.retrySelectionTranslation({ sourceText }),
		{ id: "extension", tab: tab(4), frameId: 0 },
	);
	await flush();
	assert.deepEqual(f.activeIds(), ["selection__part_1"]);
	await f.finish();
	assert.deepEqual(f.activeIds(), ["selection__part_2"]);
	await f.finish();
	const result = await retry;
	assert.equal(result.ok, true);
	assert.notEqual(result.requestId, failed.requestId);
	assert.equal(f.peak, 1);
	assert.deepEqual(f.panels, [
		["render-selection-placeholder", failed.requestId],
		["render-selection-error", failed.requestId],
		["render-selection-placeholder", result.requestId],
		["render-selection-translation", result.requestId],
	]);
});

test("selection and connection test deadlines start on dispatch and each release the only slot", async () => {
	vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
	const f = await fixture({ openai: 1 });
	const selection = f.controller.translateSelection(4, "Selected text", 0);
	await flush();
	const connection = assert.rejects(
		f.controller.handleRuntimeMessage(
			{
				type: Messages.MESSAGE_TYPES.TEST_CONNECTION,
				payload: settings,
			},
			{ id: "extension", url: "chrome-extension://extension/options.html" },
		),
		/provider request timed out/u,
	);
	await vi.advanceTimersByTimeAsync(119_999);
	assert.deepEqual(f.activeIds(), ["selection"]);
	await vi.advanceTimersByTimeAsync(1);
	assert.equal(
		(await selection).error,
		"The provider request timed out. Try again.",
	);
	assert.deepEqual(f.activeIds(), ["sample"]);
	await vi.advanceTimersByTimeAsync(119_999);
	await f.queue(1, items("next"));
	await flush();
	assert.deepEqual(f.activeIds(), ["sample"]);
	await vi.advanceTimersByTimeAsync(1);
	await connection;
	assert.deepEqual(f.activeIds(), ["next-0"]);
	await f.finish();
	assert.deepEqual(f.rendered, ["next-0"]);
	assert.equal(f.peak, 1);
});

test("queued captions and page work keep their deadlines while a later PDF can proceed", async () => {
	vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
	const f = await fixture({ openai: 2 });
	await f.queue(1, items("page", 2));
	await flush();
	await f.queue(3, [caption]);
	await flush();
	await vi.advanceTimersByTimeAsync(30_000);
	f.pdf.document("pdf", 2);
	await flush();
	await f.finish("page-0");
	assert.deepEqual(f.activeIds(), ["page-1", "pdf-0"]);
	await vi.advanceTimersByTimeAsync(90_000);
	assert.deepEqual(f.activeIds(), ["pdf-0", "pdf-1"]);
	await f.finish();
	assert.deepEqual(f.started, ["page-0", "page-1", "pdf-0", "pdf-1"]);
	assert.equal(f.pdf.posted.at(-1).completedIds.length, 2);
});

test.each(["page", "PDF"])(
	"a single %s fills five slots by default and seven as soon as the limit rises",
	async (source) => {
		const f = await fixture();
		if (source === "page") await f.queue(1, items("page", 8));
		else f.pdf.document("pdf", 8);
		await flush();
		assert.equal(f.activeIds().length, 5);
		f.scheduler.setLimits({ openai: 7 });
		await flush();
		assert.equal(f.activeIds().length, 7);
		await f.finish();
		assert.equal(f.activeIds().length, 1);
		await f.finish();
		const completed =
			source === "page" ? f.rendered : f.pdf.posted.at(-1).completedIds;
		assert.equal(completed.length, 8);
		assert.equal(f.peak, 7);
		assert.deepEqual(f.activeIds(), []);
	},
);
