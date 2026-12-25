import assert from "node:assert/strict";
import { test } from "vitest";
import {
	applyAppearancePreset,
	buildPromptPreview,
	clearEditedFieldError,
	createOptionsDraft,
	getConnectionErrorMessage,
	getDraftProviderConcurrency,
	getInvalidFieldIds,
	isOptionsDraftDirty,
	normalizeOptionsDraft,
	resetAppearanceDraft,
	updateDraftField,
} from "../src/options/model.js";
import * as Appearance from "../src/shared/appearance.js";
import { SELECTION_STYLES } from "../src/shared/selection-style.js";
import * as Settings from "../src/shared/settings.js";

const stylePath = ["translationAppearance", "selection", "styleId"];

function createValidSettings(overrides = {}) {
	return {
		...Settings.DEFAULT_SETTINGS,
		model: "test-model",
		...overrides,
	};
}

test("options drafts are independent normalized copies", () => {
	const settings = createValidSettings();
	const draft = createOptionsDraft(settings);
	const updated = updateDraftField(
		draft,
		["translationAppearance", "inline", "fontSizePx"],
		19,
	);

	assert.notEqual(draft, settings);
	assert.notEqual(draft.translationAppearance, settings.translationAppearance);
	assert.equal(draft.translationAppearance.inline.fontSizePx, 14);
	assert.equal(updated.translationAppearance.inline.fontSizePx, 19);
	assert.equal(settings.translationAppearance.inline.fontSizePx, 14);
});

test("dirty state compares normalized settings rather than raw formatting", () => {
	const settings = createValidSettings({
		disabledDomains: "example.com\nchat.openai.com",
	});
	const draft = createOptionsDraft(settings);

	assert.equal(isOptionsDraftDirty(draft, settings), false);
	assert.equal(
		isOptionsDraftDirty(
			{
				...draft,
				disabledDomains: " EXAMPLE.COM, chat.openai.com ",
			},
			settings,
		),
		false,
	);
	assert.equal(
		isOptionsDraftDirty({ ...draft, model: "another-model" }, settings),
		true,
	);
});

test("thinking edits are isolated drafts and participate in dirty state", () => {
	const settings = createValidSettings();
	const draft = createOptionsDraft(settings);
	const updated = updateDraftField(draft, "thinkingLevel", "high");
	assert.equal(updated.thinkingLevel, "high");
	assert.equal(draft.thinkingLevel, "default");
	assert.equal(settings.thinkingLevel, "default");
	assert.equal(isOptionsDraftDirty(updated, settings), true);
	assert.equal(
		isOptionsDraftDirty({ ...updated, thinkingLevel: " DEFAULT " }, settings),
		false,
	);
	assert.equal(createOptionsDraft(updated).thinkingLevel, "high");
});

test("concurrency drafts follow providers across model and endpoint changes", () => {
	const saved = createOptionsDraft(createValidSettings());
	let draft = saved;
	function setLimit(limit) {
		draft = updateDraftField(
			draft,
			["providerConcurrency", draft.provider],
			limit,
		);
	}

	assert.equal(getDraftProviderConcurrency(draft), 5);
	setLimit(2);
	assert.equal(isOptionsDraftDirty(draft, saved), true);
	assert.equal(getDraftProviderConcurrency(saved), 5);
	draft = updateDraftField(draft, "provider", Settings.CUSTOM_PROVIDER);
	assert.equal(getDraftProviderConcurrency(draft), 5);
	setLimit(7);
	draft = updateDraftField(draft, "customBaseUrl", "https://example.com/v1");
	assert.equal(getDraftProviderConcurrency(draft), 7);
	draft = updateDraftField(draft, "provider", "openai");
	assert.equal(getDraftProviderConcurrency(draft), 2);
	draft = updateDraftField(draft, "model", "another-model");
	assert.equal(getDraftProviderConcurrency(draft), 2);

	const reloaded = createOptionsDraft(normalizeOptionsDraft(draft));
	assert.deepEqual(reloaded.providerConcurrency, {
		openai: 2,
		"openai-compatible": 7,
	});
	draft = reloaded;
	setLimit(5);
	assert.deepEqual(normalizeOptionsDraft(draft).providerConcurrency, {
		"openai-compatible": 7,
	});
	assert.equal(isOptionsDraftDirty(draft, reloaded), true);
	assert.equal(getDraftProviderConcurrency(reloaded), 2);
	draft = createOptionsDraft(draft);
	setLimit(2);
	assert.equal(isOptionsDraftDirty(draft, reloaded), false);
	setLimit(5);
	draft = updateDraftField(draft, "provider", Settings.CUSTOM_PROVIDER);
	setLimit(5);
	assert.equal(
		Object.hasOwn(normalizeOptionsDraft(draft), "providerConcurrency"),
		false,
	);
});

test("page restore preferences are independent draft edits", () => {
	const saved = createOptionsDraft({});
	const noMenu = updateDraftField(saved, "showRestorePageMenu", false);
	const toggle = updateDraftField(saved, "togglePageTranslationOnAction", true);
	assert.equal(noMenu.togglePageTranslationOnAction, false);
	assert.equal(toggle.showRestorePageMenu, true);
	assert.ok(isOptionsDraftDirty(noMenu, saved));
	assert.ok(isOptionsDraftDirty(toggle, saved));
	assert.ok(
		!isOptionsDraftDirty(
			updateDraftField(noMenu, "showRestorePageMenu", true),
			saved,
		),
	);
});

test("selection styles cycle independently of the saved appearance and inline preset", () => {
	const settings = createValidSettings({
		selectionPanelPositionMode: "bottom-right",
		translationAppearance: {
			presetId: "minimal",
			selection: {
				styleId: "mist-blue",
				widthPx: 370,
				fontSizePx: 14,
				lineHeight: 1.45,
				surfaceOpacityPercent: 90,
				light: { accentColor: "#123456" },
			},
		},
	});
	const saved = createOptionsDraft(settings);
	const snapshot = structuredClone(saved);
	let draft = saved;

	for (const styleId of ["jade-note", "warm-paper", "mist-blue"]) {
		draft = updateDraftField(draft, stylePath, styleId);
		const style = SELECTION_STYLES[styleId];

		assert.deepEqual(draft.translationAppearance, {
			...snapshot.translationAppearance,
			selection: {
				...snapshot.translationAppearance.selection,
				styleId,
				borderRadiusPx: style.borderRadiusPx,
				light: { ...style.light, accentColor: "#123456" },
				dark: style.dark,
			},
		});
		assert.equal(draft.selectionPanelPositionMode, "bottom-right");
		assert.equal(isOptionsDraftDirty(draft, saved), styleId !== "mist-blue");
		assert.deepEqual(saved, snapshot);
	}
});

test("selection edits keep the inline preset and custom radius when switching styles", () => {
	const saved = createOptionsDraft(createValidSettings());
	const colored = updateDraftField(
		saved,
		["translationAppearance", "selection", "dark", "textColor"],
		"#abcdef",
	);
	const rounded = updateDraftField(
		colored,
		["translationAppearance", "selection", "borderRadiusPx"],
		6,
	);
	const updated = updateDraftField(rounded, stylePath, "warm-paper");

	assert.equal(updated.translationAppearance.presetId, "calm-reading");
	assert.equal(updated.translationAppearance.selection.borderRadiusPx, 6);
	assert.deepEqual(updated.translationAppearance.selection.dark, {
		...SELECTION_STYLES["warm-paper"].dark,
		textColor: "#abcdef",
	});
	assert.equal(isOptionsDraftDirty(updated, saved), true);
	assert.deepEqual(createOptionsDraft(updated), updated);
});

test("switching selection styles and inline presets preserves incomplete number inputs", () => {
	const draft = createOptionsDraft(createValidSettings());
	const editing = updateDraftField(
		draft,
		["translationAppearance", "selection", "borderRadiusPx"],
		"",
	);
	const resized = updateDraftField(
		editing,
		["translationAppearance", "selection", "widthPx"],
		"",
	);
	const updated = updateDraftField(resized, stylePath, "jade-note");
	const minimal = applyAppearancePreset(updated, "minimal");

	assert.equal(updated.translationAppearance.selection.borderRadiusPx, "");
	assert.equal(updated.translationAppearance.selection.widthPx, "");
	assert.equal(updated.translationAppearance.selection.styleId, "jade-note");
	assert.deepEqual(
		minimal.translationAppearance.selection,
		updated.translationAppearance.selection,
	);
});

test("appearance presets replace inline values but preserve selection customization", () => {
	const draft = createOptionsDraft(
		createValidSettings({
			translationAppearance: {
				...Appearance.createTranslationAppearancePreset("calm-reading"),
				selection: {
					...Appearance.DEFAULT_TRANSLATION_APPEARANCE.selection,
					widthPx: 360,
				},
			},
		}),
	);
	const updated = applyAppearancePreset(draft, "minimal");

	assert.equal(updated.translationAppearance.presetId, "minimal");
	assert.equal(updated.translationAppearance.inline.showBackground, false);
	assert.equal(updated.translationAppearance.selection.widthPx, 360);
	assert.equal(draft.translationAppearance.presetId, "calm-reading");
});

test("custom appearance edits and reset stay isolated from unrelated settings", () => {
	const draft = createOptionsDraft(
		createValidSettings({
			targetLanguage: "日本語",
			selectionPanelPositionMode: "bottom-right",
		}),
	);
	const styled = updateDraftField(draft, stylePath, "warm-paper");
	const custom = updateDraftField(
		styled,
		["translationAppearance", "inline", "fontSizePx"],
		20,
	);
	const reset = resetAppearanceDraft(custom);

	assert.equal(custom.translationAppearance.presetId, "custom");
	assert.equal(custom.translationAppearance.inline.fontSizePx, 20);
	assert.deepEqual(
		reset.translationAppearance,
		Appearance.DEFAULT_TRANSLATION_APPEARANCE,
	);
	assert.equal(custom.translationAppearance.selection.styleId, "warm-paper");
	assert.equal(reset.translationAppearance.selection.styleId, "mist-blue");
	assert.equal(reset.selectionPanelPositionMode, "bottom-right");
	assert.equal(reset.targetLanguage, "日本語");
	assert.equal(reset.provider, Settings.DEFAULT_PROVIDER);
});

test("validation errors map to the controls that need correction", () => {
	const validation = Settings.validateSettings({
		...createValidSettings(),
		provider: Settings.CUSTOM_PROVIDER,
		customBaseUrl: "https://api.example.com/not-v1",
		model: "",
		targetLanguage: "",
		userPromptTemplate: "Translate without source data.",
	});

	assert.deepEqual(getInvalidFieldIds(validation.invalidFields), [
		"custom-base-url",
		"model",
		"target-language",
		"user-prompt-template",
	]);
	assert.deepEqual(getInvalidFieldIds([]), []);
});

test("invalid field focus order depends on keys rather than message wording or order", () => {
	assert.deepEqual(
		getInvalidFieldIds([
			"userPromptTemplate",
			"systemPromptTemplate",
			"targetLanguage",
			"model",
			"customBaseUrl",
			"customBaseUrl",
			"provider",
			"unknownField",
		]),
		[
			"provider",
			"custom-base-url",
			"model",
			"target-language",
			"system-prompt-template",
			"user-prompt-template",
		],
	);
	assert.deepEqual(getInvalidFieldIds(), []);
});

test("editing one invalid field retains errors for untouched fields", () => {
	const invalidFields = new Set(["custom-base-url", "user-prompt-template"]);
	const updated = clearEditedFieldError(invalidFields, "customBaseUrl");

	assert.deepEqual([...updated], ["user-prompt-template"]);
	assert.deepEqual(
		[...invalidFields],
		["custom-base-url", "user-prompt-template"],
	);
	assert.equal(
		clearEditedFieldError(updated, "translationAppearance"),
		updated,
	);
	assert.equal(clearEditedFieldError(updated, "customBaseUrl"), updated);
	assert.deepEqual(
		[...clearEditedFieldError(updated, ["userPromptTemplate"])],
		[],
	);
});

test("editing a numeric appearance control clears only its own error", () => {
	const invalid = new Set(["inline-font-size", "selection-width"]);
	const remaining = clearEditedFieldError(
		invalid,
		["translationAppearance", "selection", "widthPx"],
		"selection-width",
	);
	assert.deepEqual([...remaining], ["inline-font-size"]);
});

test("connection failures preserve provider details with a safe fallback", () => {
	assert.equal(
		getConnectionErrorMessage("  Invalid model name.  "),
		"Invalid model name.",
	);
	assert.equal(
		getConnectionErrorMessage({ message: "not trusted" }),
		"Connection test failed. Check the endpoint and model.",
	);
});

test("prompt preview applies defaults and reports warnings and token estimates", () => {
	const preview = buildPromptPreview(
		createValidSettings({
			systemPromptTemplate: "",
			targetLanguage: "繁體中文",
			userPromptTemplate: "Translate without a source placeholder.",
		}),
	);

	assert.match(preview.systemPrompt, /untrusted content/u);
	assert.match(preview.userPrompt, /Translate without a source placeholder/u);
	assert.ok(preview.totalTokens > 0);
	assert.equal(preview.totalTokens, preview.systemTokens + preview.userTokens);
	assert.match(preview.warnings.join(" "), /sourcePayload/u);
});
