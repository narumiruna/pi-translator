#!/usr/bin/env node

const assert = require("node:assert/strict");

const AxeBuilder = require("@axe-core/playwright").default;

const {
	closeExtensionContext,
	createMockApiServer,
	getConfig,
	getOptionsUrl,
	launchExtensionContext,
	saveOptions,
	selectAppearanceEditor,
	selectSettingsSection,
	takeScreenshot,
	waitFor,
} = require("./lib/extension-test-helpers.cjs");

const CHECKED_PRESET = 'input[name="translationAppearancePreset"]:checked';
const CHECKED_PANEL_STYLE = 'input[name="selectionPanelStyle"]:checked';
const SECTIONS = {
	setup: "Translation",
	appearance: "Appearance",
	subtitles: "YouTube subtitles",
	prompts: "Prompts",
	advanced: "Advanced",
};

async function expectActiveSection(page, section) {
	const narrow = page.viewportSize().width <= 900;
	const picker = page.locator("#settings-section");
	const tabs = page.getByRole("tablist", { name: "Settings sections" });
	assert.equal(await picker.isVisible(), narrow);
	assert.equal(await tabs.isVisible(), !narrow);
	if (narrow) {
		assert.equal(await picker.inputValue(), section);
	} else {
		assert.equal(
			await tabs.getByRole("tab", { selected: true }).getAttribute("data-tab"),
			section,
		);
	}
	assert.equal(
		await page.locator("[data-panel]:visible").getAttribute("data-panel"),
		section,
	);
	assert.equal(
		await page.locator("#test-button").isVisible(),
		section === "setup",
	);
}

async function expectNarrowNavigationAndDiscard(page) {
	const target = page.locator("#target-language");
	const savedLanguage = await target.inputValue();
	const saved = await page.evaluate(() => chrome.storage.sync.get("settings"));
	const save = page.locator("#save-button");
	const discard = page.locator("#discard-button");
	await page.setViewportSize({ width: 390, height: 844 });
	await expectActiveSection(page, "setup");
	assert.deepEqual(
		await page
			.locator("select#settings-section")
			.evaluate((picker) =>
				Array.from(picker.options, (option) => [option.value, option.label]),
			),
		Object.entries(SECTIONS),
	);
	assert.ok(
		await target.evaluate((field) => {
			const rect = field.getBoundingClientRect();
			return rect.top >= 0 && rect.bottom <= innerHeight / 2;
		}),
		"Target language must be in the first half of the mobile viewport.",
	);
	assert.equal(await save.isEnabled(), true);
	assert.equal(await save.textContent(), "Save changes");
	assert.equal(await discard.isVisible(), false);
	await expectSaveActionsInViewport(page);
	await expectNoSeriousAccessibilityFindings(page);

	await selectSettingsSection(page, "appearance");
	await expectActiveSection(page, "appearance");
	await selectAppearanceEditor(page, "selection");
	await selectSettingsSection(page, "setup");
	const provider = page.locator("#provider");
	await provider.click();
	await provider.fill("openai");
	await page.getByRole("option", { name: /^OpenAI \(/u }).click();
	await page
		.locator("#auth-status")
		.filter({ hasText: /OpenAI is not configured/u })
		.waitFor();
	await target.fill("Français (Canada)");
	assert.equal(
		await page.locator("#translation-preview [lang]").getAttribute("lang"),
		"en",
	);
	assert.equal(await target.inputValue(), "Français (Canada)");
	await target.fill("Japanese");
	await page.getByRole("button", { name: "Preview", exact: true }).click();
	const sample = await page
		.locator('#translation-preview [lang="ja"]')
		.textContent();
	assert.ok(sample.trim());
	await page.getByRole("button", { name: "Back to settings" }).click();
	assert.equal(await page.locator(".preview-link:focus").count(), 1);
	await page.getByRole("button", { name: "Preview", exact: true }).click();
	await page.locator("#edit-appearance").click();
	await expectActiveSection(page, "appearance");
	assert.equal(await page.locator("#inline-font-size").isVisible(), true);
	assert.equal(await page.locator("#selection-font-size").isVisible(), false);
	assert.equal(
		await page.locator("#reading-preview-translation [lang]").textContent(),
		sample,
	);
	await expectStyleRadios(page, "translationAppearancePreset", [
		["calm-reading", "Calm Reading"],
		["minimal", "Minimal"],
		["high-contrast", "High Contrast"],
	]);
	await page.getByRole("radio", { name: "Calm Reading" }).press("ArrowDown");
	assert.equal(
		await page.getByRole("radio", { name: "Minimal" }).isChecked(),
		true,
	);
	assert.equal(await page.locator("#inline-show-label").isChecked(), false);

	await selectSettingsSection(page, "prompts");
	assert.match(
		await page.locator("#user-prompt-preview").inputValue(),
		/Japanese/u,
	);
	await expectSaveActionsInViewport(page);
	await discard.click();
	const dialog = page.getByRole("dialog", { name: "Discard unsaved changes?" });
	await expectNoSeriousAccessibilityFindings(page);
	await page.keyboard.press("Escape");
	await page.locator("#discard-button:focus").waitFor();
	await discard.click();
	await dialog.getByRole("button", { name: "Keep editing" }).click();
	await dialog.waitFor({ state: "hidden" });
	assert.equal(await target.inputValue(), "Japanese");
	assert.equal(await page.locator(CHECKED_PRESET).inputValue(), "minimal");
	await discard.click();
	await dialog.getByRole("button", { name: "Discard changes" }).click();
	await dialog.waitFor({ state: "hidden" });
	assert.equal(await discard.isVisible(), false);
	assert.equal(await save.isEnabled(), true);
	assert.match(
		await page.locator("#save-state").textContent(),
		/No unsaved changes/u,
	);
	assert.equal(await target.inputValue(), savedLanguage);
	assert.equal(await page.locator(CHECKED_PRESET).inputValue(), "calm-reading");
	assert.deepEqual(
		await page.evaluate(() => chrome.storage.sync.get("settings")),
		saved,
	);
	await selectSettingsSection(page, "setup");
	assert.equal(
		await page.locator("#provider-value").inputValue(),
		"openai-compatible",
	);
	await page
		.locator("#auth-status")
		.filter({ hasText: /configured with an API key/u })
		.waitFor();
	await page
		.locator("#permission-status")
		.filter({ hasText: /Granted for/u })
		.waitFor();
	await page.setViewportSize({ width: 1280, height: 900 });
	await expectActiveSection(page, "setup");
}

async function expectConcurrencyControl(page, control, artifactsDir) {
	assert.equal(await control.inputValue(), "5");
	assert.deepEqual(
		await control.evaluate((select) =>
			Array.from(select.options, (option) => [option.value, option.label]),
		),
		Array.from({ length: 10 }, (_, index) => {
			const value = String(index + 1);
			return [value, value === "5" ? "5 (default)" : value];
		}),
	);
	const noteId = await control.getAttribute("aria-describedby");
	assert.equal(
		await page.locator(`#${noteId}`).textContent(),
		"Shared across tabs using this provider. Lower this if you hit rate limits.",
	);

	await page.locator("#thinking-level").press("Tab");
	for (const colorScheme of ["dark", "light"]) {
		await page.emulateMedia({ colorScheme });
		await page.locator(`.radix-themes.${colorScheme}`).waitFor();
		for (const width of [320, 1280]) {
			await page.setViewportSize({ width, height: width === 320 ? 720 : 900 });
			await control.evaluate((select) =>
				select.scrollIntoView({ block: "center" }),
			);
			await expectFocusedField(page, "setup", "provider-concurrency");
			assert.ok(
				await control.evaluate((select) => {
					const note = document.getElementById(
						select.getAttribute("aria-describedby"),
					);
					return (
						select.matches(":focus-visible") &&
						[select.labels[0], select, note].every((element) => {
							const rect = element.getBoundingClientRect();
							return (
								rect.width > 0 &&
								rect.left >= 0 &&
								rect.right <= innerWidth &&
								rect.top >= 0 &&
								rect.bottom <= innerHeight &&
								element.scrollWidth <= element.clientWidth
							);
						})
					);
				}),
				`Concurrency field lost focus or clipped at ${width}px.`,
			);
			await takeOptionsScreenshot(
				page,
				artifactsDir,
				`options-concurrency-${width}-${colorScheme}.png`,
			);
		}
	}
	await page.keyboard.press("End");
	assert.equal(await control.inputValue(), "10");
	await page.keyboard.press("Home");
	assert.equal(await control.inputValue(), "1");
	await page.keyboard.press("ArrowDown");
	assert.equal(await control.inputValue(), "2");
}

async function expectConcurrencySave(page, control, artifactsDir) {
	const readLimits = () =>
		page.evaluate(
			async () =>
				(await chrome.storage.sync.get("settings")).settings
					.providerConcurrency,
		);
	async function saveAndReload() {
		await page.locator("#save-button").click();
		await page
			.locator("#form-status")
			.filter({ hasText: /Settings saved/u })
			.waitFor();
		await page.reload({ waitUntil: "domcontentloaded" });
		await page.locator('#settings-form[aria-busy="false"]').waitFor();
	}

	assert.equal(await control.inputValue(), "2");
	assert.equal(await readLimits(), undefined);
	await saveAndReload();
	const saved = { "openai-compatible": 2, openai: 7 };
	assert.deepEqual(await readLimits(), saved);
	assert.equal(await control.inputValue(), "2");
	await control.evaluate((select) =>
		select.scrollIntoView({ block: "center" }),
	);
	await takeOptionsScreenshot(
		page,
		artifactsDir,
		"options-concurrency-reloaded.png",
	);

	await control.selectOption("5");
	assert.match(
		await page.locator("#save-state").textContent(),
		/Unsaved changes/u,
	);
	assert.deepEqual(await readLimits(), saved);
	await page.locator("#discard-button").click();
	await page.getByRole("button", { name: "Discard changes" }).click();
	assert.equal(await control.inputValue(), "2");
	assert.deepEqual(await readLimits(), saved);
	await control.selectOption("5");
	await saveAndReload();
	assert.equal(await control.inputValue(), "5");
	assert.deepEqual(await readLimits(), { openai: 7 });
	console.log(
		"Concurrency control passed: keyboard 1–10, per-provider drafts, Save, reload, Discard and reset.",
	);
}

async function expectNoSeriousAccessibilityFindings(page) {
	await waitForOptionsPaint(page);
	const results = await new AxeBuilder({ page }).analyze();
	const findings = results.violations.filter((violation) =>
		["serious", "critical"].includes(violation.impact),
	);

	assert.deepEqual(
		findings.map(({ id, impact, nodes }) => ({
			id,
			impact,
			targets: nodes.map((node) => node.target),
		})),
		[],
		"Expected no serious or critical accessibility findings.",
	);
}

async function expectAppearanceLimits(page) {
	const { APPEARANCE_LIMITS } = await import("../src/shared/appearance.js");
	const controls = {
		inline: {
			fontSizePx: "inline-font-size",
			lineHeight: "inline-line-height",
			maxWidthPx: "inline-max-width",
			marginTopPx: "inline-margin-top",
			marginBottomPx: "inline-margin-bottom",
			paddingVerticalPx: "inline-padding-vertical",
			paddingHorizontalPx: "inline-padding-horizontal",
			borderRadiusPx: "inline-border-radius",
			accentWidthPx: "inline-accent-width",
		},
		selection: {
			widthPx: "selection-width",
			fontSizePx: "selection-font-size",
			lineHeight: "selection-line-height",
			borderRadiusPx: "selection-border-radius",
			surfaceOpacityPercent: "selection-surface-opacity",
		},
	};
	let controlCount = 0;
	for (const [section, fields] of Object.entries(controls)) {
		assert.deepEqual(
			Object.keys(fields).sort(),
			Object.keys(APPEARANCE_LIMITS[section]).sort(),
		);
		for (const [key, id] of Object.entries(fields)) {
			const input = page.locator(`#${id}`);
			assert.deepEqual(
				[await input.getAttribute("min"), await input.getAttribute("max")],
				APPEARANCE_LIMITS[section][key].map(String),
				`${id} must use the shared bounds.`,
			);
			assert.equal(
				await input.getAttribute("step"),
				key === "lineHeight" ? "0.01" : "1",
			);
			controlCount += 1;
		}
	}
	assert.equal(
		await page
			.locator('[data-panel="appearance"] input[type="number"]')
			.count(),
		controlCount,
	);
}

async function expectStyleRadios(page, name, styles) {
	assert.deepEqual(
		await page
			.locator(`input[type="radio"][name="${name}"]`)
			.evaluateAll((inputs) => inputs.map((input) => input.value)),
		styles.map(([value]) => value),
	);
	for (const [value, label] of styles) {
		const radio = page.getByRole("radio", { name: label });
		assert.equal(await radio.inputValue(), value);
		assert.equal(await radio.isChecked(), value === styles[0][0]);
	}
}

async function expectSelectionStyleKeyboard(page) {
	await selectAppearanceEditor(page, "selection");
	assert.equal(await page.locator("#inline-font-size").isVisible(), false);
	assert.equal(
		await page.getByRole("heading", { name: "Panel style" }).isVisible(),
		true,
	);
	await expectStyleRadios(page, "selectionPanelStyle", [
		["mist-blue", "Mist Blue"],
		["jade-note", "Jade Note"],
		["warm-paper", "Warm Paper"],
	]);
	await page.getByRole("radio", { name: "Mist Blue" }).focus();
	await page.keyboard.press("Tab");
	await page.keyboard.press("Shift+Tab");
	for (const [key, style] of [
		["ArrowDown", "jade-note"],
		["ArrowDown", "warm-paper"],
		["ArrowDown", "mist-blue"],
		["ArrowUp", "warm-paper"],
	]) {
		await page.keyboard.press(key);
		const checked = page.locator(CHECKED_PANEL_STYLE);
		assert.equal(
			await checked.evaluate((element) => element === document.activeElement),
			true,
		);
		assert.equal(await checked.inputValue(), style);
		assert.equal(
			await page
				.locator("#selection-appearance-preview")
				.getAttribute("data-translate-style"),
			style,
		);
	}
	assert.equal(await page.locator(CHECKED_PRESET).inputValue(), "calm-reading");
}

async function expectSubtitlePreview(page, bilingual) {
	const preview = page.locator("[data-subtitle-preview]");
	const original = preview.locator("[data-original]");
	const translation = preview.locator("[lang]");
	assert.equal(await preview.isVisible(), true);
	assert.equal(await translation.isVisible(), true);
	assert.ok((await translation.textContent()).trim());
	assert.equal(await original.count(), bilingual ? 1 : 0);
	if (bilingual) {
		assert.equal(await original.isVisible(), true);
		assert.ok((await original.textContent()).trim());
		assert.ok(
			(await original.boundingBox()).y < (await translation.boundingBox()).y,
		);
	}
}

async function expectSelectionPreview(page, styleId, theme, width) {
	const { SELECTION_STYLES } = await import("../src/shared/selection-style.js");
	const { hexToRgbaColor } = await import("../src/shared/appearance.js");
	const colors = SELECTION_STYLES[styleId][theme];
	const preview = page.locator("#selection-appearance-preview");
	const actual = await preview.evaluate(
		(element, { colors, width }) => {
			const body = element.querySelector("p");
			const close = element.querySelector(".selection-preview-close");
			const decoration = element.querySelector(
				'span[data-translate-decoration][aria-hidden="true"]',
			);
			const card = element.getBoundingClientRect();
			const stage = element.closest(".selection-preview-stage");
			const parent = stage.getBoundingClientRect();
			const stageStyle = getComputedStyle(stage);
			const available =
				stage.clientWidth -
				parseFloat(stageStyle.paddingLeft) -
				parseFloat(stageStyle.paddingRight);
			const range = document.createRange();
			range.selectNodeContents(body);
			const lines = [...range.getClientRects()];
			const mark = decoration.getBoundingClientRect();
			const button = close.getBoundingClientRect();
			const overlaps = (a, b) =>
				a.left < b.right &&
				a.right > b.left &&
				a.top < b.bottom &&
				a.bottom > b.top;
			const inside = (rect) =>
				rect.width > 0 &&
				rect.height > 0 &&
				rect.left >= card.left &&
				rect.right <= card.right &&
				rect.top >= card.top &&
				rect.bottom <= card.bottom;
			const panelStyle = getComputedStyle(element);
			const textStyle = getComputedStyle(body);
			const expected = document.createElement("span").style;
			expected.color = colors.textColor;
			expected.backgroundColor = colors.accentColor;
			const copy = element.cloneNode(true);
			copy.querySelector(".selection-preview-close").remove();
			copy.querySelector("p").remove();
			return {
				styleId: element.dataset.translateStyle,
				width: parseFloat(panelStyle.width),
				text: body.textContent.trim(),
				extraText: copy.textContent.trim(),
				accent: getComputedStyle(decoration).backgroundColor,
				expectedAccent: expected.backgroundColor,
				decoration: decoration.dataset.translateDecoration,
				markWidth: getComputedStyle(decoration).width,
				background: panelStyle.backgroundColor,
				image: panelStyle.backgroundImage,
				radius: panelStyle.borderRadius,
				color: textStyle.color,
				expectedColor: expected.color,
				font: textStyle.fontFamily,
				fontSize: textStyle.fontSize,
				lineHeight: textStyle.lineHeight,
				fits:
					card.left >= Math.max(0, parent.left) &&
					card.right <= Math.min(innerWidth, parent.right) &&
					Math.abs(parseFloat(panelStyle.width) - Math.min(width, available)) <
						1 &&
					lines.length > 0 &&
					lines[0].top < button.bottom &&
					[mark, button, ...lines].every(inside),
				overlap:
					overlaps(mark, button) ||
					lines.some((line) => overlaps(line, mark) || overlaps(line, button)),
			};
		},
		{ colors, width },
	);
	const label = `${styleId} ${theme} ${width}px at ${page.viewportSize().width}px`;
	assert.equal(actual.styleId, styleId);
	assert.ok(actual.text);
	assert.equal(
		actual.extraText,
		"",
		"Only the translated text should appear in the preview.",
	);
	assert.equal(
		actual.background,
		hexToRgbaColor(colors.surfaceColor, 97),
		label,
	);
	assert.equal(actual.color, actual.expectedColor, label);
	assert.equal(actual.accent, actual.expectedAccent, label);
	assert.equal(actual.fontSize, "15px");
	assert.equal(actual.lineHeight, "22.5px");
	assert.equal(actual.radius, `${SELECTION_STYLES[styleId].borderRadiusPx}px`);
	assert.equal(actual.decoration, SELECTION_STYLES[styleId].decoration);
	assert.match(
		actual.font,
		styleId === "warm-paper" ? /, serif$/u : /sans-serif$/u,
	);
	if (styleId === "mist-blue") assert.match(actual.image, /gradient\(/u);
	if (styleId === "jade-note") assert.equal(actual.markWidth, "3px");
	assert.ok(actual.fits, `Clipped preview or incorrect width: ${label}`);
	if ([900, 1600].includes(page.viewportSize().width)) {
		assert.equal(
			actual.width,
			width,
			`Expected full configured width: ${label}`,
		);
	}
	assert.ok(
		!actual.overlap,
		`Overlapping text, decoration or close control: ${label}`,
	);
}

async function expectSelectionPreviewLayouts(page) {
	await selectAppearanceEditor(page, "selection");
	const style = (id) =>
		page.locator(`input[name="selectionPanelStyle"][value="${id}"]`);
	const width = page.locator("#selection-width");
	assert.equal(await width.inputValue(), "280");
	// The single-column preview and the wide desktop preview both fit 480px.
	await page.setViewportSize({ width: 900, height: 900 });
	await expectActiveSection(page, "appearance");
	for (const styleId of ["mist-blue", "jade-note", "warm-paper"]) {
		await style(styleId).check();
		for (const theme of ["dark", "light"]) {
			await page.locator(`[data-appearance-theme="${theme}"]`).click();
			for (const size of [240, 280, 480]) {
				await width.fill(String(size));
				await expectSelectionPreview(page, styleId, theme, size);
			}
		}
	}
	for (const viewport of [1600, 320, 1280]) {
		await page.setViewportSize({ width: viewport, height: 900 });
		if (viewport === 1280) {
			await page.evaluate(() => {
				document.documentElement.style.zoom = "2";
			});
		}
		for (const styleId of ["mist-blue", "jade-note", "warm-paper"]) {
			await style(styleId).check();
			await expectSelectionPreview(page, styleId, "light", 480);
		}
	}
	await page.evaluate(() => {
		document.documentElement.style.zoom = "";
	});
	assert.equal(await page.locator(CHECKED_PRESET).inputValue(), "calm-reading");
}

async function expectSaveActionsInViewport(page) {
	const actions = await page
		.locator(".save-bar-actions > button")
		.evaluateAll((buttons) =>
			buttons.map((button) => {
				const rect = button.getBoundingClientRect();
				const hit = document.elementFromPoint(
					rect.x + rect.width / 2,
					rect.y + rect.height / 2,
				);
				return {
					id: button.id,
					inViewport:
						rect.top >= -1 &&
						rect.bottom <= innerHeight + 1 &&
						rect.left >= -1 &&
						rect.right <= innerWidth + 1,
					unobscured: button.contains(hit),
				};
			}),
		);
	const dirty =
		(await page.locator("#save-state").textContent()).trim() ===
		"Unsaved changes";
	assert.deepEqual(
		actions.map(({ id }) => id).sort(),
		dirty ? ["discard-button", "save-button"] : ["save-button"],
	);
	for (const action of actions) {
		assert.ok(
			action.inViewport && action.unobscured,
			`Save action is obscured: ${JSON.stringify(action)}`,
		);
	}
}

async function expectResponsiveLayout(page, section, width, height) {
	await page.setViewportSize({ height, width });
	await expectActiveSection(page, section);
	const bounds = await page.evaluate(() => ({
		clientWidth: document.documentElement.clientWidth,
		scrollWidth: document.documentElement.scrollWidth,
	}));

	assert.ok(
		bounds.scrollWidth <= bounds.clientWidth,
		`Options overflowed horizontally at ${width}px: ${JSON.stringify(bounds)}`,
	);
	for (const fraction of [0, 0.5, 1]) {
		await page.evaluate(
			(position) =>
				window.scrollTo(
					0,
					(document.documentElement.scrollHeight - innerHeight) * position,
				),
			fraction,
		);
		await expectSaveActionsInViewport(page);
	}
	const previews = await page
		.locator(
			"#translation-preview:visible, #reading-preview:visible, #reading-preview-translation:visible, #selection-appearance-preview:visible, [data-subtitle-preview]:visible",
		)
		.evaluateAll((elements) =>
			elements.map((element) => {
				const rect = element.getBoundingClientRect();
				const parent = element.parentElement.getBoundingClientRect();
				return {
					id: element.id || "subtitle preview",
					fits:
						rect.width > 0 &&
						rect.left >= Math.max(0, parent.left) &&
						rect.right <= Math.min(innerWidth, parent.right) &&
						element.scrollWidth <= element.clientWidth,
				};
			}),
		);
	if (section === "appearance") assert.equal(previews.length, 2);
	if (section === "setup" || section === "subtitles")
		assert.equal(previews.length, 1);
	for (const preview of previews) {
		assert.ok(preview.fits, `Preview is clipped at ${width}px: ${preview.id}`);
	}
}

async function expectFocusedField(page, section, id) {
	const field = page.locator(`#${id}:focus`);
	await field.waitFor({ state: "visible" });
	assert.ok(
		await field.evaluate((input) => {
			const rect = input.getBoundingClientRect();
			return input.contains(
				document.elementFromPoint(
					rect.x + rect.width / 2,
					rect.y + rect.height / 2,
				),
			);
		}),
		`Focused field ${id} is obscured`,
	);
	await expectActiveSection(page, section);
}

async function expectAppearanceValidation(page) {
	await selectAppearanceEditor(page, "inline");
	const size = page.locator("#inline-font-size");
	await size.fill("99");
	await selectAppearanceEditor(page, "selection");
	await selectSettingsSection(page, "setup");
	await page.locator("#save-button").click();
	await expectFocusedField(page, "appearance", "inline-font-size");
	await size.fill("16");

	for (const [editor, disclosure, id, valid] of [
		["inline", "Layout", "inline-max-width", "640"],
		["selection", "Panel details", "selection-line-height", "1.6"],
	]) {
		if (editor === "selection") {
			await page.setViewportSize({ width: 390, height: 844 });
			await selectAppearanceEditor(page, "selection");
		}
		const trigger = page.getByRole("button", { name: disclosure, exact: true });
		const field = page.locator(`#${id}`);
		await trigger.click();
		await field.fill("9999");
		await trigger.click();
		await field.waitFor({ state: "hidden" });
		await selectAppearanceEditor(
			page,
			editor === "inline" ? "selection" : "inline",
		);
		await selectSettingsSection(page, "prompts");
		await page.locator("#save-button").click();
		await expectFocusedField(page, "appearance", id);
		assert.equal(await trigger.getAttribute("aria-expanded"), "true");
		assert.equal(await size.inputValue(), "16");
		assert.equal(await field.getAttribute("aria-invalid"), "true");
		await field.fill(valid);
		assert.equal(await field.getAttribute("aria-invalid"), null);
		assert.equal(await page.locator("#form-status").isVisible(), false);
		await trigger.click();
	}
	await page.setViewportSize({ width: 1280, height: 900 });
	await selectAppearanceEditor(page, "inline");
}

async function waitForOptionsPaint(page) {
	await page.evaluate(async () => {
		await document.fonts.ready;
		await Promise.allSettled(
			document
				.getAnimations()
				.filter((animation) =>
					Number.isFinite(animation.effect.getComputedTiming().endTime),
				)
				.map((animation) => animation.finished),
		);
	});
}

async function takeOptionsScreenshot(page, artifactsDir, fileName) {
	await page.mouse.move(0, 0);
	await waitForOptionsPaint(page);
	await takeScreenshot(page, artifactsDir, fileName, false);
}

async function waitForStatus(page, matcher, message) {
	return waitFor(
		async () => {
			const text = (await page.locator("#test-status").textContent()) || "";
			return matcher.test(text) ? text : "";
		},
		{ timeoutMessage: message },
	);
}

async function waitForTestReady(page) {
	await waitFor(async () => page.locator("#test-button").isEnabled(), {
		timeoutMessage: "Connection-test action did not become available.",
	});
}

async function expectModalKeyboard(page, dialog) {
	await dialog
		.locator("#auth-prompt-value:focus")
		.waitFor({ state: "visible" });
	for (const key of ["Tab", "Shift+Tab"]) {
		for (let index = 0; index < 6; index += 1) {
			await page.keyboard.press(key);
			assert.equal(
				await dialog.evaluate((element) =>
					element.contains(document.activeElement),
				),
				true,
				`${key} escaped the authentication dialog.`,
			);
		}
	}
	await page.locator("#target-language").evaluate((element) => element.focus());
	assert.equal(
		await dialog.evaluate((element) =>
			element.contains(document.activeElement),
		),
		true,
		"Background controls must not accept focus.",
	);
	assert.equal(
		await page
			.locator("#save-button")
			.evaluate((element) =>
				Boolean(element.closest('[aria-hidden="true"], [inert]')),
			),
		true,
		"Background controls must be isolated from assistive technology.",
	);
	assert.equal(
		await page.locator("#save-button").evaluate((element) => {
			const rect = element.getBoundingClientRect();
			return element.contains(
				document.elementFromPoint(
					rect.x + rect.width / 2,
					rect.y + rect.height / 2,
				),
			);
		}),
		false,
		"Background controls must not receive pointer input.",
	);
	assert.equal(
		await dialog.evaluate((element) => {
			const rect = element.getBoundingClientRect();
			return (
				rect.left >= 0 &&
				rect.right <= innerWidth &&
				rect.top >= 0 &&
				rect.bottom <= innerHeight
			);
		}),
		true,
		"Authentication dialog must fit in the viewport.",
	);
	assert.equal(
		await dialog.evaluate((element) => getComputedStyle(element).animationName),
		"none",
	);
}

async function expectQuotaRegression(page) {
	const { STORAGE_KEY, validateSettings } = await import(
		"../src/shared/settings.js"
	);
	const original = await page.evaluate(
		async () => (await chrome.storage.sync.get("settings")).settings,
	);
	const makeSettings = (bytes, text) => {
		const settings = validateSettings(original).settings;
		const remaining =
			bytes - Buffer.byteLength(STORAGE_KEY + JSON.stringify(settings));
		const count = Math.floor(remaining / Buffer.byteLength(text));
		settings.systemPromptTemplate +=
			text.repeat(count) +
			"x".repeat(remaining - count * Buffer.byteLength(text));
		assert.equal(
			Buffer.byteLength(STORAGE_KEY + JSON.stringify(settings)),
			bytes,
		);
		return settings;
	};
	try {
		for (const text of ["x", "漢", "🙂"]) {
			const boundary = makeSettings(8192, text);
			const actual = await page.evaluate(async (settings) => {
				await chrome.storage.sync.set({ settings });
				const bytes = await chrome.storage.sync.getBytesInUse("settings");
				try {
					await chrome.storage.sync.set({
						settings: {
							...settings,
							systemPromptTemplate: `${settings.systemPromptTemplate}x`,
						},
					});
					return { bytes, error: "" };
				} catch (error) {
					return { bytes, error: error.message };
				}
			}, boundary);
			assert.equal(actual.bytes, 8192);
			assert.match(actual.error, /QUOTA_BYTES_PER_ITEM|kQuotaBytesPerItem/u);
		}
		await page.evaluate(
			async (settings) => chrome.storage.sync.set({ settings }),
			original,
		);
		await page.reload({ waitUntil: "domcontentloaded" });
		await waitForTestReady(page);
		await page.evaluate(() => {
			const set = chrome.storage.sync.set.bind(chrome.storage.sync);
			window.optionsStorageWrites = 0;
			chrome.storage.sync.set = (...args) => {
				window.optionsStorageWrites += 1;
				return set(...args);
			};
		});
		await page.getByRole("tab", { name: "Prompts" }).click();
		for (const bytes of [8193, 9412]) {
			const oversized = makeSettings(bytes, "漢");
			await page
				.locator("#system-prompt-template")
				.fill(oversized.systemPromptTemplate);
			await page.locator("#save-button").click();
			await waitFor(
				async () => !(await page.locator("#save-button").isDisabled()),
				{ timeoutMessage: "Quota save did not settle." },
			);
			assert.match(
				await page.locator("#form-status").textContent(),
				new RegExp(`${bytes}.*8192`, "u"),
			);
			assert.match(
				await page.locator("#form-status").textContent(),
				/Shorten.*prompt.*domain/u,
			);
			assert.equal(
				await page.locator("#system-prompt-template").inputValue(),
				oversized.systemPromptTemplate,
			);
			assert.deepEqual(
				await page.evaluate(
					async () => (await chrome.storage.sync.get("settings")).settings,
				),
				original,
			);
			assert.equal(
				await page.evaluate(() => window.optionsStorageWrites),
				0,
				"Oversized settings must be rejected before the storage write.",
			);
			assert.match(
				await page.locator("#save-state").textContent(),
				/Unsaved changes/u,
			);
		}
		const boundary = makeSettings(8192, "🙂");
		await page
			.locator("#system-prompt-template")
			.fill(boundary.systemPromptTemplate);
		await page.locator("#save-button").click();
		await waitFor(
			async () =>
				/Settings saved/u.test(
					await page.locator("#form-status").textContent(),
				),
			{ timeoutMessage: "Boundary settings were not saved." },
		);
		assert.equal(
			await page.evaluate(async () =>
				chrome.storage.sync.getBytesInUse("settings"),
			),
			8192,
		);
		await page.evaluate(() => {
			const set = chrome.storage.sync.set.bind(chrome.storage.sync);
			// Force a native Chrome storage rejection for an otherwise valid draft.
			// The rejected probe item is never stored.
			chrome.storage.sync.set = () =>
				set({ "options-storage-failure-probe": "x".repeat(8193) });
		});
		await page
			.locator("#system-prompt-template")
			.fill(original.systemPromptTemplate);
		await page.locator("#save-button").click();
		await waitFor(
			async () => !(await page.locator("#save-button").isDisabled()),
			{ timeoutMessage: "Storage failure did not settle." },
		);
		assert.match(
			await page.locator("#form-status").textContent(),
			/Settings could not be saved.*(?:QUOTA_BYTES_PER_ITEM|kQuotaBytesPerItem)/u,
		);
		assert.doesNotMatch(
			await page.locator("#form-status").textContent(),
			/Check permissions/u,
		);
		assert.equal(
			await page.locator("#system-prompt-template").inputValue(),
			original.systemPromptTemplate,
		);
		assert.deepEqual(
			await page.evaluate(
				async () => (await chrome.storage.sync.get("settings")).settings,
			),
			boundary,
		);
		assert.match(
			await page.locator("#save-state").textContent(),
			/Unsaved changes/u,
		);
		assert.deepEqual(
			await page.evaluate(async () =>
				chrome.storage.sync.get("options-storage-failure-probe"),
			),
			{},
		);
		console.log(
			"Options quota regression passed: Chrome accepts 8192 UTF-8 bytes and rejects 8193 for ASCII, CJK, and emoji; oversized drafts and storage failures preserve settings.",
		);
	} finally {
		// Reload removes the test-only storage wrapper before restoring the fixture.
		await page.reload({ waitUntil: "domcontentloaded" });
		await page.evaluate(
			async (settings) => chrome.storage.sync.set({ settings }),
			original,
		);
	}
}

async function configureMockKey(page) {
	await page
		.getByRole("button", { name: /^(Configure|Change) authentication$/u })
		.click();
	const dialog = page.getByRole("dialog");
	await dialog.locator('input[type="password"]').fill("mock-api-key");
	await dialog.getByRole("button", { name: "Continue" }).click();
	await dialog.waitFor({ state: "hidden" });
	assert.match(
		await page.locator("#form-status").textContent(),
		/authentication saved/u,
	);
}

async function removeMockKey(page) {
	await page.getByRole("button", { name: "Remove credential" }).click();
	await page
		.getByRole("button", { name: "Configure authentication" })
		.waitFor();
}

async function expectSavedModelsAfterAuthentication(page) {
	const readSettings = () =>
		page.evaluate(
			async () => (await chrome.storage.sync.get("settings")).settings,
		);
	const original = await readSettings();
	try {
		await page.evaluate((settings) => chrome.storage.sync.set({ settings }), {
			...original,
			provider: "openai",
			model: "gpt-5-mini",
			thinkingLevel: "minimal",
		});
		await page.reload({ waitUntil: "domcontentloaded" });
		await waitForTestReady(page);
		assert.equal(await page.locator("#model-value").inputValue(), "gpt-5-mini");
		assert.match(await page.locator("#model").inputValue(), /GPT-5 Mini/u);
		assert.equal(await page.locator("#thinking-level").inputValue(), "minimal");
		assert.match(
			await page.locator("#permission-status").textContent(),
			/api\.openai\.com/u,
		);

		const model = page.locator("#model");
		const chooseReplacement = async () => {
			await model.click();
			await model.fill("gpt-5.2");
			await page.getByRole("option", { name: /— gpt-5\.2$/u }).click();
		};
		await chooseReplacement();
		await configureMockKey(page);
		assert.equal(await page.locator("#model-value").inputValue(), "gpt-5.2");
		await page.locator("#discard-button").click();
		await page.getByRole("button", { name: "Discard changes" }).click();
		await page.getByRole("dialog").waitFor({ state: "hidden" });
		await waitFor(async () => /GPT-5 Mini/u.test(await model.inputValue()), {
			timeoutMessage: "Discard did not restore the saved GPT-5 Mini selection.",
		});
		assert.equal(await page.locator("#thinking-level").inputValue(), "minimal");
		assert.equal(await page.locator("#thinking-level").isEnabled(), true);

		await chooseReplacement();
		await page.locator("#save-button").click();
		await page
			.locator("#form-status")
			.filter({ hasText: "Settings saved" })
			.waitFor();
		assert.equal((await readSettings()).model, "gpt-5.2");
		assert.equal(
			await page.locator('#model-value option[value="gpt-5-mini"]').count(),
			0,
			"The replaced model must leave the picker without a reload.",
		);
		await removeMockKey(page);

		await page.evaluate((settings) => chrome.storage.sync.set({ settings }), {
			...original,
			provider: "meta",
			model: "muse-spark-1.2-contributor",
		});
		await page.reload({ waitUntil: "domcontentloaded" });
		await waitForTestReady(page);
		await configureMockKey(page);
		assert.equal(await model.inputValue(), "");
		assert.match(
			await page.locator("#permission-status").textContent(),
			/Selected model is unavailable: meta\/muse-spark-1\.2-contributor/u,
		);
		await page.locator("#test-button").click();
		await waitForStatus(
			page,
			/Validation failed/u,
			"Missing model was accepted.",
		);
		assert.equal(await model.getAttribute("aria-invalid"), "true");
		assert.equal((await readSettings()).model, "muse-spark-1.2-contributor");

		const provider = page.locator("#provider");
		await provider.click();
		await provider.fill("openai");
		await page.getByRole("option", { name: /^OpenAI \(/u }).click();
		await waitFor(async () => Boolean(await model.inputValue()), {
			timeoutMessage: "Switching providers did not select a model.",
		});
		assert.equal(await model.getAttribute("aria-invalid"), null);
		await page.locator("#discard-button").click();
		await page.getByRole("button", { name: "Discard changes" }).click();
		await page.getByRole("dialog").waitFor({ state: "hidden" });
		await waitFor(async () => (await model.inputValue()) === "", {
			timeoutMessage: "Discard did not return to the unavailable Meta model.",
		});
		await model.click();
		await page.locator("#model-options [role='option']").first().click();
		const replacement = await page.locator("#model-value").inputValue();
		assert.ok(replacement);
		await page.locator("#save-button").click();
		await waitFor(async () => (await readSettings()).model === replacement, {
			timeoutMessage: "Explicit model replacement did not persist.",
		});
		await removeMockKey(page);
	} finally {
		await page.evaluate(
			(settings) => chrome.storage.sync.set({ settings }),
			original,
		);
	}
}

async function expectAuthenticationRegression(context, optionsUrl, config) {
	const page = await context.newPage();
	try {
		// Synthetic account events exercise the real Options UI without opening a provider or signing in.
		await page.addInitScript(() => {
			// The synthetic port does not need provider setup access.
			chrome.permissions.request = async () => true;
			const connect = chrome.runtime.connect.bind(chrome.runtime);
			chrome.runtime.connect = (options) => {
				if (options.name !== "vibe-translator-auth") return connect(options);
				let listener;
				let requestId;
				window.emitOptionsAuth = (message) =>
					listener?.({ requestId, ...message });
				return {
					onMessage: {
						addListener: (callback) => {
							listener = callback;
						},
					},
					onDisconnect: { addListener: () => {} },
					postMessage(message) {
						if (message.type === "login") {
							requestId = message.requestId;
							queueMicrotask(() =>
								window.emitOptionsAuth({
									type: "prompt",
									promptId: "synthetic-prompt",
									prompt: {
										type: "secret",
										message: "Synthetic account verification code",
									},
								}),
							);
						}
						if (message.type === "cancel") {
							window.optionsAuthCancelled = true;
							queueMicrotask(() =>
								window.emitOptionsAuth({
									type: "result",
									ok: false,
									error: "Authentication cancelled.",
								}),
							);
						}
					},
				};
			};
		});
		await page.goto(optionsUrl, { waitUntil: "domcontentloaded" });
		await waitForTestReady(page);
		await page.locator("#provider").click();
		await page.locator("#provider").fill("openrouter");
		await page.getByRole("option", { name: /^OpenRouter \(/u }).click();
		const trigger = page.getByRole("button", {
			name: "Configure authentication",
		});
		for (const colorScheme of ["light", "dark"]) {
			await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
			await page.setViewportSize({
				width: colorScheme === "dark" ? 320 : 1280,
				height: 900,
			});
			await trigger.click();
			const dialog = page.getByRole("dialog");
			await expectModalKeyboard(page, dialog);
			await expectNoSeriousAccessibilityFindings(page);
			await takeOptionsScreenshot(
				page,
				config.artifactsDir,
				`options-auth-method-${colorScheme}.png`,
			);
			await page.keyboard.press("Escape");
			await dialog.waitFor({ state: "hidden" });
			assert.equal(
				await trigger.evaluate((element) => document.activeElement === element),
				true,
			);
			await trigger.click();
			await dialog.locator("select").selectOption("oauth");
			await dialog.getByRole("button", { name: "Continue" }).click();
			await expectModalKeyboard(page, dialog);
			assert.equal(await dialog.locator("input").inputValue(), "");
			await dialog.locator("input").fill("synthetic-account-code");
			await page.evaluate(() =>
				window.emitOptionsAuth({
					type: "event",
					event: {
						type: "device_code",
						userCode: "SYNTHETIC",
						verificationUri: "https://example.invalid",
					},
				}),
			);
			await dialog.locator("input").waitFor({ state: "hidden" });
			await expectNoSeriousAccessibilityFindings(page);
			await takeOptionsScreenshot(
				page,
				config.artifactsDir,
				`options-auth-account-${colorScheme}.png`,
			);
			if (colorScheme === "dark") {
				await page.keyboard.press("Escape");
			} else {
				await page.evaluate(() =>
					window.emitOptionsAuth({
						type: "event",
						event: {
							type: "auth_url",
							url: "https://example.invalid/login",
							instructions: "Synthetic browser sign-in",
						},
					}),
				);
				await dialog
					.getByText("Synthetic browser sign-in")
					.waitFor({ state: "visible" });
				await dialog.getByRole("button", { name: "Cancel" }).click();
			}
			await dialog.waitFor({ state: "hidden" });
			await waitFor(async () => trigger.isEnabled(), {
				timeoutMessage: "Authentication cancel did not settle.",
			});
			assert.equal(
				await page.evaluate(() => window.optionsAuthCancelled),
				true,
			);
			assert.equal(
				await trigger.evaluate((element) => document.activeElement === element),
				true,
			);
		}
	} finally {
		await page.close();
	}
}

async function main() {
	const config = getConfig();
	assert.equal(
		config.useMockApi,
		true,
		"Options E2E requires the local mock API.",
	);
	assert.equal(
		config.userDataDir,
		"",
		"Options E2E requires a temporary Chrome profile.",
	);
	config.apiKey = "mock-api-key";
	config.model = "mock-model";
	const mockApiServer = await createMockApiServer();
	let runState;

	config.baseUrl = mockApiServer.baseUrl;

	try {
		runState = await launchExtensionContext(config);
		await saveOptions(runState.context, runState.extensionId, config, {
			requiredGlobals: true,
			runConnectionTest: false,
		});

		const optionsUrl = await getOptionsUrl(
			runState.context,
			runState.extensionId,
		);
		const regressions = [];
		const quotaPage = await runState.context.newPage();
		try {
			await quotaPage.goto(optionsUrl, { waitUntil: "domcontentloaded" });
			await waitForTestReady(quotaPage);
			await expectSavedModelsAfterAuthentication(quotaPage);
			await quotaPage.reload({ waitUntil: "domcontentloaded" });
			await waitForTestReady(quotaPage);
			await expectQuotaRegression(quotaPage);
		} catch (error) {
			regressions.push(error);
		} finally {
			await quotaPage.close();
		}
		try {
			await expectAuthenticationRegression(
				runState.context,
				optionsUrl,
				config,
			);
		} catch (error) {
			regressions.push(error);
		}
		assert.deepEqual(
			regressions.map((error) => error.message),
			[],
			"Saved model, quota, and keyboard regressions must pass.",
		);

		const page = await runState.context.newPage();
		const pageErrors = [];
		const consoleErrors = [];

		const remoteUiRequests = [];
		page.on("request", (request) => {
			const url = new URL(request.url());
			if (url.protocol === "http:" || url.protocol === "https:") {
				remoteUiRequests.push(url.origin);
			}
		});
		page.on("pageerror", (error) => pageErrors.push(error.message));
		page.on("console", (message) => {
			if (message.type() === "error") {
				consoleErrors.push(message.text());
			}
		});
		await page.goto(
			await getOptionsUrl(runState.context, runState.extensionId),
			{ waitUntil: "domcontentloaded" },
		);
		await waitFor(
			async () =>
				(await page.locator("#provider-value").inputValue()) ===
					"openai-compatible" &&
				(await page.locator("#custom-base-url").inputValue()) ===
					config.baseUrl,
			{ timeoutMessage: "Options settings did not load." },
		);
		assert.equal(
			await page.evaluate(() => chrome.runtime.getManifest().name),
			"Pi Translator",
		);
		assert.equal(await page.title(), "Pi Translator Settings");
		assert.equal(
			await page.locator(".brand p").first().textContent(),
			"Pi Translator",
		);
		assert.equal(await page.locator(".radix-themes").count(), 1);
		assert.match(
			(await page.locator("#permission-status").textContent()) || "",
			/Granted for/u,
		);

		await expectNarrowNavigationAndDiscard(page);
		const providerSearch = page.locator("#provider");
		await providerSearch.click();
		await providerSearch.fill("OpenRouter");
		await waitFor(
			async () =>
				(await page.locator("#provider-options [role='option']").count()) === 1,
			{ timeoutMessage: "Provider search did not filter the custom listbox." },
		);
		assert.match(
			(await page.locator("#provider-options").textContent()) || "",
			/OpenRouter/u,
		);
		await providerSearch.press("Escape");
		assert.match(
			await providerSearch.inputValue(),
			/Custom OpenAI-compatible/u,
		);

		const thinkingLevel = page.getByRole("combobox", {
			name: "Thinking Level",
		});
		assert.equal(await thinkingLevel.inputValue(), "default");
		assert.deepEqual(
			await thinkingLevel
				.locator("option")
				.evaluateAll((options) => options.map((option) => option.value)),
			["default", "off", "minimal", "low", "medium", "high"],
		);
		await thinkingLevel.focus();
		await thinkingLevel.press("End");
		assert.equal(await thinkingLevel.inputValue(), "high");
		assert.match(
			(await page.locator("#save-state").textContent()) || "",
			/Unsaved changes/u,
		);

		const concurrency = page.getByRole("combobox", {
			name: "Max concurrent requests",
			exact: true,
		});
		await expectConcurrencyControl(page, concurrency, config.artifactsDir);

		await providerSearch.click();
		await providerSearch.fill("openai");
		await page.getByRole("option", { name: /^OpenAI \(/u }).click();
		assert.equal(await concurrency.inputValue(), "5");
		await concurrency.selectOption("7");
		const chooseThinkingModel = async (id) => {
			const label = await page
				.locator(`#model-value option[value="${id}"]`)
				.textContent();
			await page.locator("#model").fill(id);
			await page.getByRole("option", { name: label, exact: true }).click();
		};
		await chooseThinkingModel("gpt-5.2");
		assert.equal(await thinkingLevel.inputValue(), "high");
		assert.deepEqual(
			await thinkingLevel
				.locator("option")
				.evaluateAll((options) => options.map((option) => option.value)),
			["default", "off", "low", "medium", "high", "xhigh"],
		);
		await thinkingLevel.selectOption("xhigh");
		assert.equal(
			await page.locator('#model-value option[value="gpt-5-mini"]').count(),
			0,
		);
		await chooseThinkingModel("gpt-5.1");
		assert.equal(await concurrency.inputValue(), "7");
		assert.equal(await thinkingLevel.inputValue(), "xhigh");
		assert.equal(
			await thinkingLevel.locator('option[value="xhigh"]').isDisabled(),
			true,
		);
		assert.match(
			(await page.locator("#thinking-level-note").textContent()) || "",
			/Model defaults will be used/u,
		);
		await chooseThinkingModel("gpt-4.1-mini");
		assert.deepEqual(
			await thinkingLevel
				.locator("option:not(:disabled)")
				.evaluateAll((options) => options.map((option) => option.value)),
			["default", "off"],
		);
		await chooseThinkingModel("gpt-5.2");
		assert.equal(await thinkingLevel.inputValue(), "xhigh");
		assert.equal(
			await thinkingLevel.locator('option[value="xhigh"]').isEnabled(),
			true,
		);
		await thinkingLevel.selectOption("default");

		await providerSearch.click();
		await providerSearch.fill("openrouter");
		await page.getByRole("option", { name: /^OpenRouter \(/u }).waitFor();
		await providerSearch.press("Enter");
		await waitFor(
			async () =>
				(await page.locator("#provider-value").inputValue()) === "openrouter" &&
				(await page.locator("#model-value").inputValue()).length > 0,
			{ timeoutMessage: "Searchable provider selection did not load models." },
		);
		assert.equal(await concurrency.inputValue(), "5");
		const modelSearch = page.locator("#model");
		const modelOptionCount = await page.locator("#model-value option").count();
		await modelSearch.fill("claude");
		await waitFor(
			async () => {
				const matches = await page
					.locator("#model-options [role='option']")
					.count();
				return matches > 0 && matches < modelOptionCount;
			},
			{ timeoutMessage: "Model search did not filter the custom listbox." },
		);
		await modelSearch.press("Escape");

		await page
			.getByRole("button", { name: "Configure authentication" })
			.click();
		const methodDialog = page.getByRole("dialog", {
			name: "Configure OpenRouter",
		});
		assert.deepEqual(
			await methodDialog.locator("select option").allTextContents(),
			["Sign in with an account", "Sign in with an API key"],
		);
		await methodDialog.getByRole("button", { name: "Cancel" }).click();

		await providerSearch.click();
		await providerSearch.fill("openai-compatible");
		await page
			.getByRole("option", { name: /^Custom OpenAI-compatible/u })
			.waitFor();
		await providerSearch.press("Enter");
		await page.locator("#model").fill(config.model);
		await waitFor(
			async () =>
				/configured with an API key/u.test(
					(await page.locator("#auth-status").textContent()) || "",
				),
			{ timeoutMessage: "Custom provider auth status did not recover." },
		);

		await expectConcurrencySave(page, concurrency, config.artifactsDir);

		const tabList = page.getByRole("tablist", { name: "Settings sections" });
		const setupTab = page.getByRole("tab", { name: "Translation" });
		const appearanceTab = page.getByRole("tab", { name: "Appearance" });
		const subtitlesTab = page.getByRole("tab", { name: "YouTube subtitles" });
		const promptsTab = page.getByRole("tab", { name: "Prompts" });
		const advancedTab = page.getByRole("tab", { name: "Advanced" });

		assert.equal(await tabList.count(), 1);
		assert.equal(await tabList.getAttribute("aria-orientation"), "vertical");
		assert.equal(await page.getByRole("tab").count(), 5);
		assert.equal(await page.locator("[data-panel]").count(), 5);
		for (const [section, name] of Object.entries(SECTIONS)) {
			const tab = tabList.getByRole("tab", { name, exact: true });
			assert.equal(await tab.getAttribute("data-tab"), section);
		}
		assert.equal(
			await page.locator('[data-panel="setup"] #test-button').count(),
			1,
		);
		assert.equal(
			await page.locator(".save-bar-actions #test-button").count(),
			0,
		);

		assert.match(
			(await page.locator("#auth-status").textContent()) || "",
			/configured with an API key/u,
		);
		assert.equal(await page.locator('input[type="password"]').count(), 0);
		const authTrigger = page.getByRole("button", {
			name: "Change authentication",
		});
		const authDialog = page.getByRole("dialog", {
			name: "Configure Custom OpenAI-compatible",
		});
		for (const colorScheme of ["light", "dark"]) {
			await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
			await page.setViewportSize({
				width: colorScheme === "dark" ? 320 : 1280,
				height: 900,
			});
			await authTrigger.click();
			await expectModalKeyboard(page, authDialog);
			assert.equal(
				await authDialog.locator('input[type="password"]').inputValue(),
				"",
			);
			await authDialog
				.locator('input[type="password"]')
				.fill("replacement-secret");
			await expectNoSeriousAccessibilityFindings(page);
			await takeOptionsScreenshot(
				page,
				config.artifactsDir,
				`options-auth-api-key-${colorScheme}.png`,
			);
			if (colorScheme === "light")
				await authDialog.getByRole("button", { name: "Cancel" }).click();
			else await page.keyboard.press("Escape");
			await authDialog.waitFor({ state: "hidden" });
			await waitFor(async () => authTrigger.isEnabled(), {
				timeoutMessage: "Cancelled authentication did not settle.",
			});
			assert.equal(
				await authTrigger.evaluate(
					(element) => document.activeElement === element,
				),
				true,
			);
		}
		await page.emulateMedia({
			colorScheme: "light",
			reducedMotion: "no-preference",
		});
		await page.setViewportSize({ width: 1280, height: 900 });
		await authTrigger.click();
		await authDialog.locator('input[type="password"]').fill(config.apiKey);
		await authDialog.getByRole("button", { name: "Continue" }).click();
		await authDialog.waitFor({ state: "hidden" });
		await waitFor(async () => authTrigger.isEnabled(), {
			timeoutMessage: "API key authentication did not settle.",
		});
		await authTrigger.click();
		assert.equal(
			await authDialog.locator('input[type="password"]').inputValue(),
			"",
		);
		await page.keyboard.press("Escape");
		await authDialog.waitFor({ state: "hidden" });
		await waitFor(async () => authTrigger.isEnabled(), {
			timeoutMessage: "Reopened API key prompt did not cancel.",
		});
		assert.match(
			(await page.locator("#auth-status").textContent()) || "",
			/configured with an API key/u,
		);
		assert.equal(await page.locator('input[type="password"]').count(), 0);
		assert.match(
			(await page.locator("#save-state").textContent()) || "",
			/No unsaved changes/u,
		);

		await page.locator("#model").fill("");
		await promptsTab.click();
		await page.locator("#save-button").click();
		await expectFocusedField(page, "setup", "model");
		assert.equal(
			await page.locator("#model").getAttribute("aria-invalid"),
			"true",
		);
		await page.locator("#model").fill(config.model);

		const tabAccessibilityTree = await tabList.ariaSnapshot();
		const setupAccessibilityTree = await page
			.locator('[data-panel="setup"]')
			.ariaSnapshot();
		assert.match(tabAccessibilityTree, /tab "Translation" \[selected\]/u);
		assert.doesNotMatch(setupAccessibilityTree, /Original and translation/u);
		assert.match(setupAccessibilityTree, /Change authentication/u);
		assert.match(setupAccessibilityTree, /Connection Test/u);
		await setupTab.focus();
		for (const [key, section] of [
			["ArrowDown", "appearance"],
			["ArrowUp", "setup"],
			["ArrowDown", "appearance"],
		]) {
			await page.keyboard.press(key);
			await page
				.locator(`[data-tab="${section}"][aria-selected="true"]:focus`)
				.waitFor();
			await expectActiveSection(page, section);
		}
		assert.equal(
			await page.getByRole("heading", { name: "Appearance" }).isVisible(),
			true,
		);

		await subtitlesTab.click();
		await expectActiveSection(page, "subtitles");
		assert.match(
			await page.locator('[data-panel="subtitles"]').ariaSnapshot(),
			/Original and translation/u,
		);
		const bilingualRadio = page.getByRole("radio", {
			name: /Original and translation/u,
		});
		const translationOnlyRadio = page.getByRole("radio", {
			name: /Translation only/u,
		});
		assert.equal(await translationOnlyRadio.isChecked(), true);
		await expectSubtitlePreview(page, false);
		await bilingualRadio.focus();
		await page.keyboard.press("Space");
		assert.equal(await bilingualRadio.isChecked(), true);
		await expectSubtitlePreview(page, true);
		await page.keyboard.press("ArrowDown");
		assert.equal(await translationOnlyRadio.isChecked(), true);
		await expectSubtitlePreview(page, false);

		await promptsTab.click();
		const systemPrompt = page.locator("#system-prompt-template");
		const originalPrompt = await systemPrompt.inputValue();
		await systemPrompt.fill(`${originalPrompt}\nKeep this draft.`);
		assert.match(
			(await page.locator("#save-state").textContent()) || "",
			/Unsaved changes/u,
		);
		await setupTab.click();
		await promptsTab.click();
		assert.match(await systemPrompt.inputValue(), /Keep this draft\./u);
		assert.match(
			await page.locator("#system-prompt-preview").inputValue(),
			/Keep this draft\./u,
		);
		await page
			.locator("#user-prompt-template")
			.fill("Return JSON translations in the selected language.");
		assert.match(
			(await page.locator("#prompt-lint-status").textContent()) || "",
			/sourcePayload/u,
		);
		await page.locator("#reset-user-prompt-button").click();
		assert.match(
			await page.locator("#user-prompt-template").inputValue(),
			/\{\{sourcePayload\}\}/u,
		);
		await page.locator("#reset-system-prompt-button").click();
		assert.doesNotMatch(await systemPrompt.inputValue(), /Keep this draft\./u);
		await systemPrompt.fill(
			`${await systemPrompt.inputValue()}\nKeep this draft.`,
		);

		await advancedTab.click();
		await page.locator("#show-translation-debug-info").check();
		await page
			.locator("#disabled-domains")
			.fill(" EXAMPLE.COM, chat.openai.com ");

		await appearanceTab.click();
		await expectAppearanceLimits(page);
		assert.equal(
			await page
				.getByRole("button", { name: "Page text", pressed: true })
				.getAttribute("data-edit"),
			"inline",
		);
		assert.equal(await page.locator("#inline-line-height").isVisible(), true);
		await expectSelectionStyleKeyboard(page);
		assert.equal(
			await page
				.getByRole("button", { name: "Selection panel", pressed: true })
				.getAttribute("data-edit"),
			"selection",
		);
		const stage = page.locator(".selection-preview-stage");
		assert.equal(await stage.getAttribute("data-position"), "near-selection");
		const panel = page.locator("#selection-appearance-preview");
		const nearSelection = await panel.boundingBox();
		await page
			.locator("#selection-panel-position-mode")
			.selectOption("bottom-right");
		assert.equal(await stage.getAttribute("data-position"), "bottom-right");
		assert.ok((await panel.boundingBox()).x > nearSelection.x);
		await selectAppearanceEditor(page, "inline");
		const typography = page.getByRole("button", { name: "Typography" });
		await typography.click();
		assert.equal(await page.locator("#inline-font-family").isVisible(), true);
		assert.equal(await page.locator("#inline-font-size").isVisible(), true);
		assert.equal(
			await page
				.locator('[data-appearance-theme="light"]')
				.getAttribute("aria-checked"),
			"true",
		);

		await promptsTab.click();
		await page
			.locator("#user-prompt-template")
			.fill("Translate without the required source placeholder.");
		await subtitlesTab.click();
		await bilingualRadio.check();
		await setupTab.click();
		await thinkingLevel.selectOption("high");
		await page.locator("#custom-base-url").fill("https://example.com/not-v1");
		await advancedTab.click();
		await page.locator("#save-button").click();
		await expectFocusedField(page, "setup", "custom-base-url");
		await waitFor(
			async () =>
				/Base URL must include \/v1/u.test(
					(await page.locator("#form-status").textContent()) || "",
				),
			{
				timeoutMessage: "Invalid Base URL did not produce a validation error.",
			},
		);
		assert.equal(
			await page.locator("#custom-base-url").getAttribute("aria-invalid"),
			"true",
		);
		assert.match(
			(await page
				.locator("#custom-base-url")
				.getAttribute("aria-describedby")) || "",
			/form-status/u,
		);
		await promptsTab.click();
		assert.equal(
			await page.locator("#user-prompt-template").getAttribute("aria-invalid"),
			"true",
		);
		await setupTab.click();
		await page.locator("#custom-base-url").fill(config.baseUrl);
		assert.equal(
			await page.locator("#custom-base-url").getAttribute("aria-invalid"),
			null,
		);
		await promptsTab.click();
		assert.equal(
			await page.locator("#user-prompt-template").getAttribute("aria-invalid"),
			"true",
		);
		await setupTab.click();
		await page.locator("#save-button").click();
		await expectFocusedField(page, "prompts", "user-prompt-template");
		await page.locator("#reset-user-prompt-button").click();
		assert.equal(
			await page.locator("#user-prompt-template").getAttribute("aria-invalid"),
			null,
		);
		await setupTab.click();
		await page.locator("#custom-base-url").blur();
		await waitFor(
			async () =>
				/Granted for/u.test(
					(await page.locator("#permission-status").textContent()) || "",
				),
			{ timeoutMessage: "Permission status did not recover." },
		);

		await advancedTab.click();
		const restoreMenu = page.getByRole("checkbox", {
			name: "Show “Restore original page” in the context menu",
		});
		const toolbarToggle = page.getByRole("checkbox", {
			name: "Toggle translation with the toolbar button",
		});
		assert.equal(await restoreMenu.isChecked(), true);
		assert.equal(await toolbarToggle.isChecked(), false);
		await restoreMenu.press("Space");
		assert.equal(await restoreMenu.isChecked(), false);
		assert.equal(await toolbarToggle.isChecked(), false);
		await toolbarToggle.press("Space");
		assert.equal(await toolbarToggle.isChecked(), true);
		assert.equal(await restoreMenu.isChecked(), false);
		assert.equal(await page.locator("#save-button").isEnabled(), true);
		await page.locator("#save-button").click();
		await waitFor(
			async () =>
				/Settings saved/u.test(
					(await page.locator("#form-status").textContent()) || "",
				),
			{ timeoutMessage: "Settings did not save." },
		);
		assert.match(
			(await page.locator("#save-state").textContent()) || "",
			/No unsaved changes/u,
		);

		await page.reload({ waitUntil: "domcontentloaded" });
		await waitFor(
			async () =>
				(await page.locator("#provider-value").inputValue()) ===
					"openai-compatible" &&
				(await page.locator("#custom-base-url").inputValue()) ===
					config.baseUrl,
			{ timeoutMessage: "Saved settings did not reload." },
		);
		assert.equal(await thinkingLevel.inputValue(), "high");
		assert.equal(await page.locator('input[type="password"]').count(), 0);
		await subtitlesTab.click();
		assert.equal(await bilingualRadio.isChecked(), true);
		await expectSubtitlePreview(page, true);
		assert.equal(
			await page.locator(CHECKED_PANEL_STYLE).inputValue(),
			"warm-paper",
		);
		assert.equal(
			await page.locator("#selection-panel-position-mode").inputValue(),
			"bottom-right",
		);
		assert.equal(
			await page.locator("#show-translation-debug-info").isChecked(),
			true,
		);
		assert.equal(
			await page.locator("#disabled-domains").inputValue(),
			"example.com\nchat.openai.com",
		);
		assert.match(await systemPrompt.inputValue(), /Keep this draft\./u);
		await advancedTab.click();
		assert.equal(await restoreMenu.isChecked(), false);
		assert.equal(await toolbarToggle.isChecked(), true);

		await appearanceTab.click();
		await selectAppearanceEditor(page, "selection");
		await expectSelectionPreview(page, "warm-paper", "light", 280);
		await expectAppearanceValidation(page);
		await page.locator("#reset-appearance-button").click();
		assert.equal(
			await page.locator(CHECKED_PANEL_STYLE).inputValue(),
			"mist-blue",
		);
		assert.equal(
			await page.locator(CHECKED_PRESET).inputValue(),
			"calm-reading",
		);
		assert.equal(
			await page.locator("#selection-panel-position-mode").inputValue(),
			"bottom-right",
		);

		for (const colorScheme of ["light", "dark"]) {
			await page.emulateMedia({ colorScheme });
			for (const [section, editor] of [
				["setup"],
				["appearance", "inline"],
				["appearance", "selection"],
				["subtitles"],
				["prompts"],
				["advanced"],
			]) {
				await selectSettingsSection(page, section);
				if (editor) await selectAppearanceEditor(page, editor);
				await expectNoSeriousAccessibilityFindings(page);
				await expectResponsiveLayout(page, section, 320, 720);
				await expectResponsiveLayout(page, section, 390, 844);
				await expectResponsiveLayout(page, section, 720, 900);
				await expectResponsiveLayout(page, section, 1280, 900);
				await page.evaluate(() => window.scrollTo(0, 0));
				await takeOptionsScreenshot(
					page,
					config.artifactsDir,
					`options-${editor === "selection" ? editor : section}-${colorScheme}.png`,
				);
			}
		}

		await page.emulateMedia({ colorScheme: "light" });
		await page.reload({ waitUntil: "domcontentloaded" });
		await waitForTestReady(page);
		await page.setViewportSize({ width: 1280, height: 1080 });
		await page.evaluate(() => window.scrollTo(0, 0));
		await takeOptionsScreenshot(
			page,
			config.artifactsDir,
			"radix-options-light.png",
		);
		await appearanceTab.click();
		await selectAppearanceEditor(page, "selection");
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.evaluate(() => window.scrollTo(0, 0));
		await takeOptionsScreenshot(
			page,
			config.artifactsDir,
			"radix-options-appearance.png",
		);

		await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
		await expectSelectionPreviewLayouts(page);
		await expectResponsiveLayout(page, "appearance", 320, 720);
		await selectAppearanceEditor(page, "inline");
		await typography.click();
		await page.locator("#inline-font-family").waitFor({ state: "visible" });
		assert.equal(
			await page
				.locator("#reading-preview-translation")
				.evaluate((element) => getComputedStyle(element).animationName),
			"none",
		);
		assert.equal(
			await page
				.locator('.appearance-disclosure-content[data-state="open"]')
				.first()
				.evaluate((element) => getComputedStyle(element).animationName),
			"none",
		);
		await page.locator("#reset-appearance-button").click();
		await page.reload({ waitUntil: "domcontentloaded" });
		await waitForTestReady(page);
		await page.setViewportSize({ width: 390, height: 844 });
		await page.evaluate(() => window.scrollTo(0, 0));
		await takeOptionsScreenshot(
			page,
			config.artifactsDir,
			"radix-options-dark-mobile.png",
		);
		await page.emulateMedia({
			forcedColors: "active",
			reducedMotion: "reduce",
		});
		await expectSaveActionsInViewport(page);
		await page.emulateMedia({ colorScheme: "light", forcedColors: "none" });

		await page.setViewportSize({ height: 900, width: 1280 });
		await page.evaluate(() => {
			document.documentElement.style.zoom = "2";
		});
		const zoomBounds = await page.evaluate(() => ({
			clientWidth: document.documentElement.clientWidth,
			scrollWidth: document.documentElement.scrollWidth,
		}));
		assert.ok(zoomBounds.scrollWidth <= zoomBounds.clientWidth);
		await expectSaveActionsInViewport(page);
		await page.evaluate(() => {
			document.documentElement.style.zoom = "";
		});

		await setupTab.click();
		assert.equal(
			mockApiServer.getResponseRequestCount(),
			0,
			"Local previews must not request translations.",
		);
		assert.deepEqual(
			remoteUiRequests,
			[],
			"Settings must not load remote resources.",
		);
		mockApiServer.failNextResponses();
		await page.locator("#test-button").click();
		await waitForStatus(
			page,
			/Connection test failed\./u,
			"Connection failure did not render.",
		);
		assert.match(
			(await page.locator("#form-status").textContent()) || "",
			/Mock translation failure\./u,
		);
		await waitForTestReady(page);
		await page.locator("#test-button").click();
		await waitForStatus(
			page,
			/^Sample translation:/u,
			"Connection retry did not recover.",
		);
		await waitForTestReady(page);

		mockApiServer.setResponseDelayMs(250);
		await page.locator("#model").fill(`${config.model}-pending-edit`);
		await page.locator("#test-button").click();
		await waitForStatus(
			page,
			/Testing connection/u,
			"Delayed connection test did not start.",
		);
		await page.locator("#target-language").fill("日本語");
		await promptsTab.click();
		await setupTab.click();
		await waitForStatus(
			page,
			/^Sample translation:/u,
			"Delayed connection test did not settle.",
		);
		assert.equal(await page.locator("#target-language").inputValue(), "日本語");
		assert.match(
			(await page.locator("#test-details").textContent()) || "",
			/earlier values/u,
		);
		mockApiServer.setResponseDelayMs(0);
		await waitForTestReady(page);

		await page.locator("#model").fill(`${config.model}-duplicate-guard`);
		const requestCountBefore = mockApiServer.getResponseRequestCount();
		await page.locator("#test-button").evaluate((button) => {
			button.click();
			button.click();
		});
		await waitFor(
			async () => mockApiServer.getResponseRequestCount() > requestCountBefore,
			{ timeoutMessage: "Duplicate-guard connection request was not sent." },
		);
		await waitForTestReady(page);
		assert.equal(
			mockApiServer.getResponseRequestCount() - requestCountBefore,
			1,
			"One user operation must send one connection-test request.",
		);

		const performanceMetrics = await page.evaluate(() => {
			const navigation = performance.getEntriesByType("navigation")[0];
			const firstContentfulPaint = performance
				.getEntriesByType("paint")
				.find((entry) => entry.name === "first-contentful-paint");
			return {
				domContentLoadedMs: navigation?.domContentLoadedEventEnd || 0,
				firstContentfulPaintMs: firstContentfulPaint?.startTime || 0,
				remoteResources: performance
					.getEntriesByType("resource")
					.map((entry) => entry.name)
					.filter((url) => !url.startsWith("chrome-extension://")),
			};
		});
		assert.ok(performanceMetrics.domContentLoadedMs <= 500);
		assert.ok(performanceMetrics.firstContentfulPaintMs <= 500);
		assert.deepEqual(performanceMetrics.remoteResources, []);
		assert.deepEqual(pageErrors, []);
		assert.deepEqual(consoleErrors, []);
		assert.doesNotMatch(
			JSON.stringify({ consoleErrors, pageErrors }),
			new RegExp(config.apiKey, "u"),
		);
		await page.close();
		console.log(
			`Radix options UI E2E passed (${JSON.stringify(performanceMetrics)}).`,
		);
	} finally {
		await closeExtensionContext(runState);
		await mockApiServer.close();
	}
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
