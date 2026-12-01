import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { createBackgroundPlatform } from "../src/background/platform.js";
import { validateSettings } from "../src/shared/settings.js";

const RESTORE = "restore-original-page";

test("overlapping menu setups converge on the saved restore visibility", async () => {
	const items = new Map();
	let showRestorePageMenu;
	let resume;
	const chrome = {
		runtime: {},
		contextMenus: {
			removeAll: vi.fn((done) => {
				items.clear();
				if (!resume) resume = done;
				else done();
			}),
			create(properties, done) {
				assert.ok(!items.has(properties.id), `Duplicate menu ${properties.id}`);
				items.set(properties.id, properties);
				done();
			},
		},
	};
	const platform = createBackgroundPlatform({
		chrome,
		Settings: {
			async getSettings() {
				return validateSettings({ showRestorePageMenu }).settings;
			},
		},
	});
	const install = platform.setupContextMenus();
	await vi.waitFor(() => assert.equal(typeof resume, "function"));
	showRestorePageMenu = false;
	const save = platform.setupContextMenus();
	resume();
	await Promise.all([install, save]);
	assert.equal(items.get(RESTORE).visible, false);
	assert.equal(items.size, 4);
	assert.deepEqual(items.get("translate-page").contexts, ["page"]);
	assert.deepEqual(items.get("translate-selection").contexts, ["selection"]);
	assert.deepEqual(items.get("open-pdf-reader").contexts, ["page"]);

	showRestorePageMenu = undefined;
	await platform.setupContextMenus();
	assert.deepEqual(items.get(RESTORE), {
		id: RESTORE,
		title: "Restore original page",
		contexts: ["page"],
		documentUrlPatterns: ["http://*/*", "https://*/*"],
		visible: true,
	});
});
