import {
	GlobeIcon,
	LightningBoltIcon,
	LockClosedIcon,
} from "@radix-ui/react-icons";
import { Heading, Spinner, Text, TextField } from "@radix-ui/themes";
import { Dialog } from "radix-ui";
import { useEffect, useRef } from "react";

import {
	BASIC_THINKING_LEVELS,
	DEFAULT_PROVIDER_CONCURRENCY,
	MAX_PROVIDER_CONCURRENCY,
} from "../shared/settings.js";
import { LivePreview, PreviewLink } from "./appearance-preview.jsx";
import {
	Button,
	NativeSelect,
	SearchableSelect,
	TextInput,
} from "./components.jsx";

function AuthenticationDialog({ flow, onCancel, onOpenUrl, onSubmit }) {
	const promptRef = useRef(null);
	const prompt = flow.prompt;

	useEffect(() => {
		if (flow.open && prompt) {
			promptRef.current?.focus();
		}
	}, [flow.open, prompt]);
	const authUrl = flow.event?.type === "auth_url" ? flow.event : null;
	const deviceCode = flow.event?.type === "device_code" ? flow.event : null;
	const info = ["info", "progress"].includes(flow.event?.type)
		? flow.event
		: null;

	return (
		<Dialog.Root
			open={flow.open}
			onOpenChange={(open) => {
				if (!open) onCancel();
			}}
		>
			<Dialog.Portal container={document.querySelector(".radix-themes")}>
				<Dialog.Overlay className="auth-dialog-backdrop" />
				<Dialog.Content
					className="auth-dialog"
					aria-describedby={undefined}
					onCloseAutoFocus={(event) => event.preventDefault()}
					onInteractOutside={(event) => event.preventDefault()}
				>
					<Dialog.Title asChild>
						<h2>Configure {flow.providerName}</h2>
					</Dialog.Title>
					{authUrl ? (
						<div className="auth-url-flow">
							<Text as="p" size="2">
								{authUrl.instructions ||
									"Continue authentication in your browser."}
							</Text>
							<Button
								highContrast
								onClick={() => onOpenUrl(authUrl.url)}
								type="button"
							>
								Open sign-in page
							</Button>
							{!prompt ? (
								<Button
									color="gray"
									onClick={onCancel}
									type="button"
									variant="soft"
								>
									Cancel
								</Button>
							) : null}
						</div>
					) : null}
					{prompt ? (
						<form onSubmit={onSubmit}>
							<label className="field" htmlFor="auth-prompt-value">
								<span className="field-label">{prompt.message}</span>
								{prompt.type === "select" ? (
									<select
										className="native-select"
										ref={promptRef}
										id="auth-prompt-value"
										onChange={(event) => flow.setValue(event.target.value)}
										value={flow.value}
									>
										{prompt.options.map((option) => (
											<option key={option.id} value={option.id}>
												{option.label}
												{option.description ? ` — ${option.description}` : ""}
											</option>
										))}
									</select>
								) : (
									<input
										autoComplete="off"
										className="auth-prompt-input"
										ref={promptRef}
										key={prompt.type}
										id="auth-prompt-value"
										onChange={(event) => flow.setValue(event.target.value)}
										placeholder={prompt.placeholder || ""}
										type={prompt.type === "secret" ? "password" : "text"}
										value={flow.value}
									/>
								)}
							</label>
							<div className="auth-dialog-actions">
								<Button
									color="gray"
									onClick={onCancel}
									type="button"
									variant="soft"
								>
									Cancel
								</Button>
								<Button highContrast type="submit">
									Continue
								</Button>
							</div>
						</form>
					) : null}
					{deviceCode ? (
						<div className="device-code-flow">
							<Text as="p" size="2">
								Open the sign-in page and enter this one-time code:
							</Text>
							<output className="device-code">{deviceCode.userCode}</output>
							<div className="auth-dialog-actions">
								<Button
									color="gray"
									onClick={onCancel}
									type="button"
									variant="soft"
								>
									Cancel
								</Button>
								<Button
									highContrast
									onClick={() => onOpenUrl(deviceCode.verificationUri)}
									type="button"
								>
									Open sign-in page
								</Button>
							</div>
						</div>
					) : null}
					{!prompt && !deviceCode && !authUrl ? (
						<div>
							<Text as="p" aria-live="polite" size="2">
								{info?.message || "Starting authentication…"}
							</Text>
							{info?.links?.map((link) => (
								<Button
									key={link.url}
									onClick={() => onOpenUrl(link.url)}
									type="button"
									variant="soft"
								>
									{link.label || "Open documentation"}
								</Button>
							))}
							<div className="auth-dialog-actions">
								<Button
									color="gray"
									onClick={onCancel}
									type="button"
									variant="soft"
								>
									Cancel
								</Button>
							</div>
						</div>
					) : null}
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}

function SetupSection({
	auth,
	catalog,
	draft,
	invalidFields,
	onAuthenticate,
	onBlurProvider,
	onField,
	onLogout,
	onProvider,
	onRefreshCredential,
	permission,
	providerConcurrency,
	testState,
	testing,
	saving,
	onTest,
	onEditAppearance,
	previewTheme,
	setPreviewTheme,
}) {
	const provider = catalog.find((item) => item.id === draft.provider);
	const models = provider?.models || [];
	const selectedModel = models.find((item) => item.id === draft.model);
	const customProvider = draft.provider === "openai-compatible";
	const thinkingLevels = customProvider
		? BASIC_THINKING_LEVELS
		: selectedModel?.thinkingLevels || [];
	const unsupportedThinkingLevel =
		draft.thinkingLevel !== "default" &&
		!thinkingLevels.includes(draft.thinkingLevel);
	const thinkingNote = unsupportedThinkingLevel
		? "The saved level is unavailable for this model. Model defaults will be used until you choose a supported level."
		: customProvider
			? "Check endpoint support. Higher levels may increase latency and cost."
			: !selectedModel?.reasoning
				? "Thinking is unavailable for this model."
				: "Higher levels may increase latency and cost.";

	return (
		<div className="settings-split">
			<div className="translation-settings">
				<div className="language-field">
					<PreviewLink />
					<TextInput
						id="target-language"
						invalid={invalidFields.has("target-language")}
						label="Target language"
						name="targetLanguage"
						note="For pages, selected text, PDFs and YouTube subtitles."
						onChange={(event) => onField("targetLanguage", event.target.value)}
						placeholder="Traditional Chinese (Taiwan)"
						required
						value={draft.targetLanguage}
					>
						<TextField.Slot>
							<GlobeIcon aria-hidden="true" />
						</TextField.Slot>
					</TextInput>
				</div>
				<Heading as="h2" size="4">
					Model connection
				</Heading>
				<div className={customProvider ? "custom-fields" : "model-fields"}>
					<SearchableSelect
						id="provider"
						invalid={invalidFields.has("provider")}
						label="Provider"
						name="provider"
						note="Search by name or ID."
						onValueChange={onProvider}
						options={catalog.map((item) => ({
							keywords: [item.id],
							label: `${item.name} (${item.models.length})`,
							value: item.id,
						}))}
						placeholder="Search providers"
						required
						value={draft.provider}
					/>
					{customProvider ? (
						<>
							<TextInput
								autoCapitalize="none"
								id="custom-base-url"
								inputMode="url"
								invalid={invalidFields.has("custom-base-url")}
								label="Base URL"
								name="customBaseUrl"
								note={
									<>
										Your OpenAI-compatible Responses endpoint, including{" "}
										<code>/v1</code>.
									</>
								}
								onBlur={onBlurProvider}
								onChange={(event) =>
									onField("customBaseUrl", event.target.value)
								}
								placeholder="https://api.example.com/v1"
								required
								spellCheck={false}
								type="url"
								value={draft.customBaseUrl}
							/>
							<TextInput
								autoCapitalize="none"
								id="model"
								invalid={invalidFields.has("model")}
								label="Model"
								name="model"
								note="Use the exact model name exposed by the endpoint."
								onChange={(event) => onField("model", event.target.value)}
								placeholder="model-name"
								required
								spellCheck={false}
								value={draft.model}
							/>
						</>
					) : (
						<SearchableSelect
							id="model"
							invalid={invalidFields.has("model")}
							label="Model"
							name="model"
							note={
								selectedModel
									? `${selectedModel.api} · ${selectedModel.contextWindow.toLocaleString()} token context${selectedModel.reasoning ? " · reasoning" : ""}`
									: "Select a model from this provider."
							}
							onBlur={onBlurProvider}
							onValueChange={(value) => onField("model", value)}
							options={models.map((item) => ({
								keywords: [item.id, item.name, item.api],
								label:
									item.name === item.id ? item.id : `${item.name} — ${item.id}`,
								value: item.id,
							}))}
							placeholder="Search models"
							required
							value={draft.model}
						/>
					)}
				</div>
				<NativeSelect
					disabled={!customProvider && !selectedModel}
					id="thinking-level"
					label="Thinking Level"
					name="thinkingLevel"
					note={thinkingNote}
					onChange={(event) => onField("thinkingLevel", event.target.value)}
					value={draft.thinkingLevel}
				>
					<option value="default">Default</option>
					{thinkingLevels.map((level) => (
						<option key={level} value={level}>
							{level === "xhigh"
								? "Extra High"
								: level[0].toUpperCase() + level.slice(1)}
						</option>
					))}
					{unsupportedThinkingLevel ? (
						<option disabled value={draft.thinkingLevel}>
							{draft.thinkingLevel} (unavailable)
						</option>
					) : null}
				</NativeSelect>
				<NativeSelect
					disabled={!provider}
					id="provider-concurrency"
					label="Max concurrent requests"
					name="providerConcurrency"
					note="Shared across tabs using this provider. Lower this if you hit rate limits."
					onChange={(event) =>
						onField(
							["providerConcurrency", draft.provider],
							Number(event.target.value),
						)
					}
					value={providerConcurrency}
				>
					{Array.from({ length: MAX_PROVIDER_CONCURRENCY }, (_, index) => {
						const limit = index + 1;
						return (
							<option key={limit} value={limit}>
								{limit === DEFAULT_PROVIDER_CONCURRENCY
									? `${limit} (default)`
									: limit}
							</option>
						);
					})}
				</NativeSelect>

				<div className="credential-panel">
					<div>
						<Text as="p" size="2" weight="medium">
							Authentication
						</Text>
						<Text as="p" className="field-note" id="auth-status" size="1">
							{auth.status.message}
						</Text>
					</div>
					<div className="credential-actions">
						{provider?.authMethods.length > 0 ? (
							<Button
								disabled={auth.busy}
								highContrast
								onClick={onAuthenticate}
								type="button"
								variant="soft"
							>
								{auth.status.loggedIn
									? "Change authentication"
									: "Configure authentication"}
							</Button>
						) : null}
						{auth.status.loggedIn && auth.status.type === "oauth" ? (
							<Button
								disabled={auth.busy}
								highContrast
								onClick={onRefreshCredential}
								type="button"
								variant="soft"
							>
								Refresh credential
							</Button>
						) : null}
						{auth.status.loggedIn ? (
							<Button
								color="red"
								disabled={auth.busy}
								highContrast
								onClick={onLogout}
								type="button"
								variant="soft"
							>
								Remove credential
							</Button>
						) : null}
					</div>
				</div>

				<section aria-label="Connection Test">
					<div className="connection-row">
						<div>
							<Text as="p" size="2" weight="medium">
								Endpoint access
							</Text>
							<Text
								as="p"
								aria-live="polite"
								className="field-note"
								data-status={permission.status}
								id="permission-status"
								size="1"
							>
								{permission.message}
							</Text>
						</div>
						<Button
							disabled={saving || testing}
							id="test-button"
							onClick={onTest}
							type="button"
							variant="surface"
						>
							{testing ? (
								<Spinner size="1" />
							) : (
								<LightningBoltIcon aria-hidden="true" />
							)}
							{testing ? "Testing…" : "Test Connection"}
						</Button>
					</div>
					<div aria-live="polite">
						{testState && (
							<div className="connection-result">
								<Text as="p" id="test-status" size="2" weight="medium">
									{testState.status}
								</Text>
								<Text as="p" className="field-note" id="test-details" size="1">
									{testState.details}
								</Text>
							</div>
						)}
					</div>
				</section>
				<div className="privacy-note">
					<LockClosedIcon aria-hidden="true" />
					<Text as="p" size="1">
						Credentials are stored locally. Test Connection sends a sample to
						the selected endpoint.
					</Text>
				</div>
			</div>
			<LivePreview
				draft={draft}
				mode="inline"
				onEditAppearance={onEditAppearance}
				previewTheme={previewTheme}
				setPreviewTheme={setPreviewTheme}
			/>
		</div>
	);
}

function SubtitlesSection({ draft, onField }) {
	return (
		<div className="settings-split">
			<fieldset
				className="choice-group"
				aria-describedby="youtube-subtitle-display-note"
			>
				<legend>Display Mode</legend>
				<Text
					as="p"
					className="field-note"
					id="youtube-subtitle-display-note"
					size="1"
				>
					Choose how translated captions appear in the player.
				</Text>
				<label className="choice-option">
					<input
						checked={draft.youtubeSubtitleDisplayMode === "bilingual"}
						name="youtubeSubtitleDisplayMode"
						onChange={(event) =>
							onField("youtubeSubtitleDisplayMode", event.target.value)
						}
						type="radio"
						value="bilingual"
					/>
					<span>
						<strong>Original and translation</strong>
						<small>Keep the original above its translation.</small>
					</span>
				</label>
				<label className="choice-option">
					<input
						checked={draft.youtubeSubtitleDisplayMode === "translation-only"}
						name="youtubeSubtitleDisplayMode"
						onChange={(event) =>
							onField("youtubeSubtitleDisplayMode", event.target.value)
						}
						type="radio"
						value="translation-only"
					/>
					<span>
						<strong>Translation only</strong>
						<small>Hide the original when its translation is ready.</small>
					</span>
				</label>
			</fieldset>
			<LivePreview draft={draft} mode="subtitles" />
		</div>
	);
}

export { AuthenticationDialog, SetupSection, SubtitlesSection };
