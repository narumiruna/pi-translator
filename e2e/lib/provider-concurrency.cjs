const assert = require("node:assert/strict");
const { callBackground, waitFor } = require("./extension-test-helpers.cjs");
const { buildMockTranslationText } = require("./mock-api-server.cjs");
const { getExtensionWorker } = require("./youtube-fixture.cjs");

const LIMIT = 3;

async function translateConcurrencyPage(page, origin, tabNumber) {
	await page.goto(
		`${origin}/test/page-lifecycle.html?concurrency=${tabNumber}`,
	);
	const sources = await page.locator("main > p").evaluateAll(
		(paragraphs, tab) =>
			paragraphs.map((paragraph, index) => {
				// Source IDs normally restart in each tab. Give the mock disjoint ranges.
				const id = `ot-${tab * 100 + index + 1}`;
				paragraph.dataset.otSourceId = id;
				paragraph.textContent = `Tab ${tab}: ${paragraph.textContent}`;
				return { id, text: paragraph.textContent };
			}),
		tabNumber,
	);
	assert.equal(sources.length, 6);
	const result = await callBackground(page.context(), "translatePage", {
		pageUrl: page.url(),
	});
	assert.equal(result.ok, true);
	const bodies = page.locator(
		'[data-ot-role="note"][data-phase="ready"] [data-ot-role="note-body"]',
	);
	await waitFor(async () => (await bodies.count()) === sources.length, {
		timeoutMs: 30000,
		timeoutMessage: `Tab ${tabNumber} did not finish all translations.`,
	});
	assert.deepEqual(
		await bodies.allTextContents(),
		sources.map(({ text }) => buildMockTranslationText(text)),
	);
	return sources.map(({ id }) => id);
}

function checkRequests(requests, groups, label) {
	assert.equal(groups.length, 2);
	const ids = groups.flat();
	assert.equal(new Set(ids).size, ids.length);
	assert.ok(
		requests.every(
			(request) => !request.aborted && request.finishedAt !== null,
		),
	);
	assert.deepEqual(
		requests.map(({ itemIds }) => itemIds).sort(),
		ids.map((id) => [id]).sort(),
		`${label}: expected one uncached request per source.`,
	);

	// Count [start, finish) intervals only in this case, not the server-wide peak.
	let peak = 0;
	let mixedPeak = 0;
	for (const { startedAt } of requests) {
		const unfinished = requests.filter(
			(request) => request.finishedAt > startedAt,
		);
		const active = unfinished.filter(
			(request) => request.startedAt <= startedAt,
		);
		peak = Math.max(peak, active.length);
		const bothUnderLoad = groups.every((group) => {
			const belongs = (request) => group.includes(request.itemIds[0]);
			return active.some(belongs) && unfinished.filter(belongs).length >= LIMIT;
		});
		if (bothUnderLoad) mixedPeak = Math.max(mixedPeak, active.length);
	}
	assert.equal(peak, LIMIT, `${label}: unexpected provider peak.`);
	assert.equal(
		mixedPeak,
		LIMIT,
		`${label}: sessions did not overlap under load.`,
	);
	console.log(
		`${label}: ${requests.length} requests, peak ${peak}, mixed peak ${mixedPeak}, active 0.`,
	);
}

async function checkSharedProviderConcurrency(runState, mock, label, runBoth) {
	const { context, extensionId } = runState;
	const worker = getExtensionWorker(context, extensionId);
	const settings = await worker.evaluate(
		async () => (await chrome.storage.sync.get("settings")).settings,
	);
	assert.equal(settings.provider, "openai-compatible");
	const pages = await Promise.all([context.newPage(), context.newPage()]);
	try {
		await worker.evaluate((settings) => chrome.storage.sync.set({ settings }), {
			...settings,
			providerConcurrency: { "openai-compatible": LIMIT },
		});
		assert.equal(mock.getActiveResponseCount(), 0);
		const start = mock.getRequests().length;
		// Allow both sessions to start, then stagger releases across the first wave.
		mock.delayNextResponses(3000);
		mock.delayNextResponses(2000, LIMIT - 1);
		mock.setResponseDelayMs(400);
		const groups = await runBoth(...pages);
		assert.equal(mock.getActiveResponseCount(), 0);
		checkRequests(mock.getRequests().slice(start), groups, label);
	} finally {
		mock.setResponseDelayMs(0);
		await worker.evaluate(
			(settings) => chrome.storage.sync.set({ settings }),
			settings,
		);
		await Promise.all(pages.map((page) => page.close()));
	}
}

module.exports = { checkSharedProviderConcurrency, translateConcurrencyPage };
