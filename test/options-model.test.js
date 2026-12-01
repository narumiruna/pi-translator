import assert from "node:assert/strict";
import { test } from "vitest";
import {
	applyAppearancePreset,
	buildPromptPreview,
	clearEditedFieldError,
	createOptionsDraft,
	getConnectionErrorMessage,
	getInvalidFieldIds,
	isOptionsDraftDirty,
	resetAppearanceDraft,
	updateDraftField,
} from "../src/options/model.js";
import * as Appearance from "../src/shared/appearance.js";
import * as Settings from "../src/shared/settings.js";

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
		createValidSettings({ targetLanguage: "日本語" }),
	);
	const custom = updateDraftField(
		draft,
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
