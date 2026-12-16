import { MixerHorizontalIcon } from "@radix-ui/react-icons";
import { CheckboxField, FormSection, TextAreaInput } from "./components.jsx";

function AdvancedSection({ draft, onField }) {
	return (
		<FormSection
			id="advanced-section-title"
			icon={MixerHorizontalIcon}
			title="Page controls and sites"
			description="Choose how to start and restore page translation, where it runs, and what diagnostic details you see."
		>
			<div className="field-stack">
				<CheckboxField
					checked={draft.showRestorePageMenu}
					id="show-restore-page-menu"
					label="Show “Restore original page” in the context menu"
					note="Add a right-click command that removes page translations and stops pending work without reloading."
					onChange={(event) =>
						onField("showRestorePageMenu", event.target.checked)
					}
				/>
				<CheckboxField
					checked={draft.togglePageTranslationOnAction}
					id="toggle-page-translation-on-action"
					label="Toggle translation with the toolbar button"
					note="Click to translate the current page. Click again to restore it, even if translation is still running."
					onChange={(event) =>
						onField("togglePageTranslationOnAction", event.target.checked)
					}
				/>
				<CheckboxField
					checked={draft.showTranslationDebugInfo}
					id="show-translation-debug-info"
					label="Show translation debug info on translated pages"
					note="Shows queued item ids, estimated token counts, and skipped extraction reasons in a page overlay."
					onChange={(event) =>
						onField("showTranslationDebugInfo", event.target.checked)
					}
				/>
				<TextAreaInput
					id="disabled-domains"
					label="Disabled Domains"
					name="disabledDomains"
					note="One domain per line. Translation is skipped on these sites."
					onChange={(event) => onField("disabledDomains", event.target.value)}
					placeholder={"chat.openai.com\nexample.com"}
					rows={4}
					value={draft.disabledDomains}
				/>
			</div>
		</FormSection>
	);
}

export { AdvancedSection };
export default AdvancedSection;
