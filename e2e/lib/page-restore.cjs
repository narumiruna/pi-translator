const assert = require("node:assert/strict");
const {
	getOptionsUrl,
	takeScreenshot,
	waitFor,
} = require("./extension-test-helpers.cjs");
const {
	createWorkerStopper,
	getExtensionWorker,
} = require("./youtube-fixture.cjs");

const NOTE = '[data-ot-role="note"]';
const READY = `${NOTE}[data-phase="ready"]`;
const TOAST = '[data-ot-role="toast"]';
const RESTORED = "Original page restored.";
const PREFERENCE_KEY = "settings";

function findTab(worker, url) {
	return worker.evaluate(
		async (pageUrl) => (await chrome.tabs.query({ url: pageUrl }))[0].id,
		url,
	);
}

async function setPreferences(worker, preferences) {
	await worker.evaluate(
		async ({ key, preferences }) => {
			const stored = await chrome.storage.sync.get(key);
			await chrome.storage.sync.set({
				[key]: { ...stored[key], ...preferences },
			});
		},
		{ key: PREFERENCE_KEY, preferences },
	);
}

async function verifyRestoreAndRetranslate({
	click,
	config,
	mock,
	openFixture,
	ready,
	session,
	worker,
}) {
	const { page, tabId } = await openFixture("restore-current-tab");
	const neighbor = await openFixture("restore-neighbor-tab");
	await click(neighbor.tabId, "context-menu");
	await ready(neighbor.page);
	const firstText = await page.locator("main > p").textContent();
	const narrow = { width: 700, height: 800 };
	const wide = { width: 1000, height: 800 };
	await page.setViewportSize(narrow);
	await page.addStyleTag({
		content: "@media (max-width: 800px) { main { display: grid; } }",
	});
	await page.evaluate(() => {
		const main = document.querySelector("main");
		const input = document.createElement("input");
		input.id = "restore-preserved-input";
		main.append(input);
		globalThis.restoreFixtureInput = input;
	});
	await page
		.locator("#restore-preserved-input")
		.fill("User text remains after restore");
	await click(tabId, "context-menu");
	await ready(page);
	assert.equal(await page.locator(`main > p > ${READY}`).count(), 1);
	await takeScreenshot(
		page,
		config.artifactsDir,
		"restore-page-translated.png",
	);

	await worker.evaluate(async (tabId) => {
		const tab = await chrome.tabs.get(tabId);
		chrome.contextMenus.onClicked.dispatch(
			{
				menuItemId: "translate-selection",
				selectionText:
					"A separate selected sentence should remain in its own translation panel.",
				frameId: 0,
			},
			tab,
		);
	}, tabId);
	const selection = page.locator(
		'[data-ot-role="selection-panel"][data-state="ready"]',
	);
	await selection.waitFor();

	const beforeAbort = mock.getAbortedResponseCount();
	mock.stallNextResponses();
	await page.locator("main").evaluate((main) => {
		const pending = document.createElement("p");
		pending.id = "restore-pending";
		pending.textContent =
			"This new readable source starts a request that must stop when the original page is restored.";
		main.append(pending);
	});
	await waitFor(() => mock.getActiveResponseCount() === 1);
	await page.locator(`${NOTE}[data-phase="pending"]`).waitFor();
	const oldSession = (await session(tabId)).sessionId;
	const oldSource = await page
		.locator("#restore-pending")
		.getAttribute("data-ot-source-id");
	assert.ok(oldSession && oldSource);
	await click(tabId, "toolbar");
	await page.locator(TOAST).filter({ hasText: RESTORED }).waitFor();
	await waitFor(() => mock.getAbortedResponseCount() === beforeAbort + 1);
	assert.equal(await page.locator(NOTE).count(), 0);
	assert.equal(await page.locator('[data-ot-role="debug-panel"]').count(), 0);
	assert.equal(
		await page
			.locator(
				"[data-ot-source-id], [data-ot-queued], [data-ot-translated], [data-translated]",
			)
			.count(),
		0,
	);
	assert.equal(await page.locator("main > p").first().textContent(), firstText);
	assert.equal(
		await page.locator("#restore-preserved-input").inputValue(),
		"User text remains after restore",
	);
	assert.equal(
		await page
			.locator("#restore-preserved-input")
			.evaluate((input) => input === globalThis.restoreFixtureInput),
		true,
	);
	assert.equal(await selection.isVisible(), true);
	assert.equal(await neighbor.page.locator(READY).count(), 1);
	assert.equal(
		await worker.evaluate(
			(tabId) => chrome.action.getBadgeText({ tabId }),
			tabId,
		),
		"",
	);
	assert.equal((await session(tabId)).active, false);
	const stale = await worker.evaluate(
		({ tabId, oldSession, oldSource }) =>
			chrome.tabs.sendMessage(
				tabId,
				{
					type: "render-page-translation-updates",
					payload: {
						sessionId: oldSession,
						translations: [
							{ id: oldSource, translation: "Obsolete translation" },
						],
					},
				},
				{ frameId: 0 },
			),
		{ tabId, oldSession, oldSource },
	);
	assert.deepEqual(stale, { ok: false, stale: true });
	await takeScreenshot(page, config.artifactsDir, "restore-page-original.png");

	const restoredRequestCount = mock.getResponseRequestCount();
	await page.locator("#restore-pending").evaluate((source) => {
		source.textContent =
			"The page can update its original text while restored without automatically sending a request.";
		window.dispatchEvent(new Event("scroll"));
	});
	await page.waitForTimeout(650);
	assert.equal(mock.getResponseRequestCount(), restoredRequestCount);
	assert.equal(await page.locator(NOTE).count(), 0);
	await page.setViewportSize(wide);
	await click(tabId, "toolbar");
	const siblingNotes = page.locator(`main > p + ${READY}`);
	const nestedNotes = page.locator(`main > p > ${READY}`);
	await waitFor(async () => (await siblingNotes.count()) === 2);
	assert.notEqual((await session(tabId)).sessionId, oldSession);
	await page.setViewportSize(narrow);
	await waitFor(async () => (await nestedNotes.count()) === 2, {
		timeoutMessage:
			"Ready notes must move into their sources when the restored and retranslated page switches to grid.",
	});
	await page.setViewportSize(wide);
	await waitFor(async () => (await siblingNotes.count()) === 2, {
		timeoutMessage:
			"Ready notes must move back beside their sources when the page leaves grid.",
	});
	await click(tabId, "restore");
	await page.locator(NOTE).first().waitFor({ state: "detached" });

	await setPreferences(worker, { showRestorePageMenu: false });
	// Observe the middle restore so an implementation that just translates three times cannot pass.
	await worker.evaluate(async (tabId) => {
		globalThis.__restoreAckCount = 0;
		const send = chrome.tabs.sendMessage.bind(chrome.tabs);
		globalThis.__originalSendForRestore = chrome.tabs.sendMessage;
		chrome.tabs.sendMessage = async (...args) => {
			const reply = await send(...args);
			if (args[1]?.type === "restore-original-page")
				globalThis.__restoreAckCount += 1;
			return reply;
		};
		const tab = await chrome.tabs.get(tabId);
		for (let count = 0; count < 3; count += 1)
			chrome.action.onClicked.dispatch(tab);
	}, tabId);
	try {
		await waitFor(
			async () =>
				(await worker.evaluate(() => globalThis.__restoreAckCount)) === 1,
		);
		await waitFor(async () => (await page.locator(READY).count()) === 2);
	} finally {
		await worker.evaluate(() => {
			chrome.tabs.sendMessage = globalThis.__originalSendForRestore;
			delete globalThis.__originalSendForRestore;
			delete globalThis.__restoreAckCount;
		});
	}
	await page.close();
	await neighbor.page.close();
	console.log(
		"Packaged restore: cancels SSE, rejects stale results, preserves the page and selection, and permits rapid toolbar toggles.",
	);
}

async function verifyEmbeddedRestore({
	click,
	context,
	extensionId,
	ready,
	worker,
}) {
	await setPreferences(worker, { showRestorePageMenu: true });
	const articleUrl = "https://antirez.com/news/restore-prose-fixture";
	const framePageUrl = "https://antirez.com/news/restore-frame-fixture";
	const frameUrl = "https://disqus.com/embed/comments/restore-frame-fixture";
	await context.route(articleUrl, (route) =>
		route.fulfill({
			contentType: "text/html",
			body: '<main id="content"><article class="comment"><pre><span id="live">This retained inline node is part of the first readable comment paragraph.</span>\n\nThis is another complete paragraph of preformatted prose.<img id="retained-image" alt="" width="1" height="1">\n\n<span id="empty-span"></span></pre></article></main>',
		}),
	);
	await context.route(framePageUrl, (route) =>
		route.fulfill({
			contentType: "text/html",
			body: `<main id="content"><iframe src="${frameUrl}" width="600" height="300"></iframe></main>`,
		}),
	);
	await context.route(frameUrl, (route) =>
		route.fulfill({
			contentType: "text/html",
			body: '<main id="posts"><div data-role="message"><p>This local comment only exists in the eligible embedded frame, with no prose in the surrounding page.</p></div></main>',
		}),
	);

	const article = await context.newPage();
	await article.goto(articleUrl);
	const before = await article.locator("pre").textContent();
	await article.locator("#live").evaluate((node) => {
		globalThis.restoreFixtureProse = node;
	});
	const articleId = await findTab(worker, articleUrl);
	await click(articleId, "context-menu");
	await ready(article);
	assert.ok(await article.locator("[data-ot-prose-block]").count());
	await article.locator("#live").evaluate((node) => {
		node.textContent += " A live edit stays on the page.";
	});
	await click(articleId, "restore");
	await article.locator(NOTE).first().waitFor({ state: "detached" });
	assert.equal(
		await article
			.locator("[data-ot-prose-block], [data-ot-prose-split]")
			.count(),
		0,
	);
	assert.equal(
		await article.locator("pre").textContent(),
		before.replace(
			"comment paragraph.",
			"comment paragraph. A live edit stays on the page.",
		),
	);
	assert.equal(
		await article
			.locator("#live")
			.evaluate((node) => node === globalThis.restoreFixtureProse),
		true,
	);
	assert.equal(
		await article.locator("pre > #empty-span, pre > #retained-image").count(),
		2,
	);
	await article.close();

	const page = await context.newPage();
	await page.goto(framePageUrl);
	const frame = page.frameLocator("iframe");
	const tabId = await findTab(worker, framePageUrl);
	await click(tabId, "context-menu");
	await frame.locator(READY).waitFor();
	assert.equal(await page.locator(NOTE).count(), 0);
	const options = await context.newPage();
	await options.goto(await getOptionsUrl(context, extensionId));
	const stopper = await createWorkerStopper(context, page, extensionId);
	try {
		const restarted = await stopper.stop();
		await options.evaluate(() =>
			chrome.runtime.sendMessage({ type: "get-runtime-health" }),
		);
		await restarted();
		assert.equal(await frame.locator(READY).count(), 1);
		const newWorker = getExtensionWorker(context, extensionId);
		await newWorker.evaluate(async (tabId) => {
			globalThis.__restorePermissionRequests = 0;
			chrome.permissions.request = async () => {
				globalThis.__restorePermissionRequests += 1;
				return false;
			};
			chrome.action.onClicked.dispatch(await chrome.tabs.get(tabId));
		}, tabId);
		await frame.locator(NOTE).waitFor({ state: "detached" });
		await page.locator(TOAST).filter({ hasText: RESTORED }).waitFor();
		assert.equal(
			await newWorker.evaluate(() => globalThis.__restorePermissionRequests),
			0,
		);
	} finally {
		await stopper.close();
		await options.close();
		await page.close();
	}
	console.log(
		"Packaged restore: split prose preserves live edits, and the toolbar restores child-only translations after a real worker restart.",
	);
}

async function runPageRestoreCases(options) {
	await setPreferences(options.worker, {
		togglePageTranslationOnAction: true,
		showTranslationDebugInfo: true,
	});
	await verifyRestoreAndRetranslate(options);
	await verifyEmbeddedRestore(options);
}

module.exports = { runPageRestoreCases };
