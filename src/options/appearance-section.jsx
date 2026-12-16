import {
	ChevronDownIcon,
	LayersIcon,
	ReaderIcon,
	ResetIcon,
} from "@radix-ui/react-icons";
import { Accordion, VisuallyHidden } from "radix-ui";
import { APPEARANCE_LIMITS } from "../shared/appearance.js";
import { SELECTION_STYLES } from "../shared/selection-style.js";
import { LivePreview, PreviewLink } from "./appearance-preview.jsx";
import {
	CheckboxField,
	FieldLabel,
	NativeSelect,
	NumberInput,
} from "./components.jsx";
import { READING_STYLES } from "./model.js";

const INLINE_SIZE_FIELDS = [
	["fontSizePx", "font-size", "Font size (px)"],
	["lineHeight", "line-height", "Line height"],
];
const LAYOUT_FIELDS = [
	["maxWidthPx", "max-width", "Max width (px)"],
	["accentWidthPx", "accent-width", "Accent width (px)"],
	["marginTopPx", "margin-top", "Space above (px)"],
	["marginBottomPx", "margin-bottom", "Space below (px)"],
	["paddingVerticalPx", "padding-vertical", "Vertical padding (px)"],
	["paddingHorizontalPx", "padding-horizontal", "Side padding (px)"],
	["borderRadiusPx", "border-radius", "Radius (px)"],
];
const SELECTION_SIZE_FIELDS = [
	["widthPx", "width", "Width (px)"],
	["fontSizePx", "font-size", "Font size (px)"],
];
const PANEL_DETAIL_FIELDS = [
	["lineHeight", "line-height", "Line height"],
	["borderRadiusPx", "border-radius", "Radius (px)"],
	["surfaceOpacityPercent", "surface-opacity", "Opacity (%)"],
];
const INLINE_COLORS = [
	["backgroundColor", "Background"],
	["textColor", "Text"],
	["accentColor", "Accent"],
	["labelColor", "Label"],
];
const SELECTION_COLORS = [
	["surfaceColor", "Surface"],
	["textColor", "Text"],
	["accentColor", "Accent"],
];

function StyleTiles({ active, inline = false, onChange, value }) {
	const id = inline ? "translation-appearance-preset" : "selection-panel-style";
	const name = inline ? "translationAppearancePreset" : "selectionPanelStyle";
	const styles = inline ? READING_STYLES : SELECTION_STYLES;

	return (
		<fieldset
			aria-labelledby={`${id}-label`}
			className="appearance-styles"
			id={id}
		>
			<legend>
				<h2
					className="field-label"
					id={inline ? "reading-style-title" : "selection-panel-title"}
				>
					<span id={`${id}-label`}>
						{inline ? "Reading style" : "Panel style"}
					</span>
					{value === "custom" && (
						<>
							{" "}
							· <span className="field-note">Custom</span>
						</>
					)}
				</h2>
				{active && <PreviewLink />}
			</legend>
			<div className="appearance-tiles">
				{Object.entries(styles).map(([styleId, { label }]) => (
					<label htmlFor={`${id}-${styleId}`} key={styleId}>
						<input
							checked={value === styleId}
							id={`${id}-${styleId}`}
							name={name}
							onChange={() => onChange(styleId)}
							type="radio"
							value={styleId}
						/>
						<span
							aria-hidden="true"
							className="appearance-sample"
							data-style={styleId}
						>
							Aa
						</span>
						{label}
					</label>
				))}
			</div>
		</fieldset>
	);
}

function NumberFields({ fields, invalidFields, mode, onChange, values }) {
	return (
		<div className="appearance-control-grid">
			{fields.map(([key, suffix, label]) => {
				const [min, max] = APPEARANCE_LIMITS[mode][key];
				const id = `${mode}-${suffix}`;
				return (
					<NumberInput
						id={id}
						invalid={invalidFields.has(id)}
						key={key}
						label={label}
						max={max}
						min={min}
						onChange={({ target }) =>
							onChange(
								[mode, key],
								target.value === "" ? "" : target.valueAsNumber,
								id,
							)
						}
						step={key === "lineHeight" ? 0.01 : 1}
						value={values[key]}
					/>
				);
			})}
		</div>
	);
}

function DisclosureGroup({ children, label, value }) {
	return (
		<Accordion.Item className="appearance-disclosure" value={value}>
			<Accordion.Header className="appearance-disclosure-header">
				<Accordion.Trigger className="appearance-disclosure-trigger">
					{label}
					<ChevronDownIcon aria-hidden="true" />
				</Accordion.Trigger>
			</Accordion.Header>
			<Accordion.Content className="appearance-disclosure-content" forceMount>
				{children}
			</Accordion.Content>
		</Accordion.Item>
	);
}

function ColorDisclosures({ mode, onChange, values }) {
	const fields = mode === "inline" ? INLINE_COLORS : SELECTION_COLORS;
	return ["light", "dark"].map((theme) => (
		<DisclosureGroup
			key={theme}
			label={theme === "light" ? "Light Colors" : "Dark Colors"}
			value={`${mode}-${theme}-colors`}
		>
			<div className="appearance-control-grid">
				{fields.map(([key, label]) => {
					const id = `${mode}-${theme}-${key.replace("Color", "")}`;
					return (
						<FieldLabel id={id} key={key} label={label}>
							{() => (
								<input
									id={id}
									onChange={(event) =>
										onChange([mode, theme, key], event.target.value)
									}
									type="color"
									value={values[theme][key]}
								/>
							)}
						</FieldLabel>
					);
				})}
			</div>
		</DisclosureGroup>
	));
}

function InlineEditor({
	active,
	appearance,
	invalidFields,
	onChange,
	onApplyPreset,
}) {
	const { inline, presetId } = appearance;
	return (
		<section
			aria-labelledby="reading-style-title"
			className="appearance-panel field-stack"
			data-editor="inline"
			hidden={!active}
		>
			<StyleTiles
				active={active}
				inline
				onChange={onApplyPreset}
				value={presetId}
			/>
			<NumberFields
				fields={INLINE_SIZE_FIELDS}
				invalidFields={invalidFields}
				mode="inline"
				onChange={onChange}
				values={inline}
			/>
			<div className="appearance-checks">
				<CheckboxField
					checked={inline.showLabel}
					id="inline-show-label"
					label="Show translation label"
					onChange={(event) =>
						onChange(["inline", "showLabel"], event.target.checked)
					}
				/>
				<CheckboxField
					checked={inline.showBackground}
					id="inline-show-background"
					label="Show background"
					onChange={(event) =>
						onChange(["inline", "showBackground"], event.target.checked)
					}
				/>
			</div>
			<Accordion.Root className="appearance-disclosures" type="multiple">
				<DisclosureGroup label="Typography" value="inline-typography">
					<div className="appearance-control-grid">
						<NativeSelect
							id="inline-font-family"
							label="Font family"
							onChange={(event) =>
								onChange(["inline", "fontFamily"], event.target.value)
							}
							value={inline.fontFamily}
						>
							<option value="sans-serif">Sans serif</option>
							<option value="serif">Serif</option>
							<option value="monospace">Monospace</option>
							<option value="inherit">Use page font</option>
						</NativeSelect>
						<NativeSelect
							id="inline-font-weight"
							label="Font weight"
							onChange={(event) =>
								onChange(["inline", "fontWeight"], Number(event.target.value))
							}
							value={inline.fontWeight}
						>
							<option value="400">Regular · 400</option>
							<option value="500">Medium · 500</option>
							<option value="600">Semibold · 600</option>
						</NativeSelect>
					</div>
				</DisclosureGroup>
				<DisclosureGroup label="Layout" value="inline-layout">
					<NumberFields
						fields={LAYOUT_FIELDS}
						invalidFields={invalidFields}
						mode="inline"
						onChange={onChange}
						values={inline}
					/>
					<CheckboxField
						checked={inline.enableFadeAnimation}
						id="inline-enable-fade"
						label="Fade in translations"
						onChange={(event) =>
							onChange(["inline", "enableFadeAnimation"], event.target.checked)
						}
					/>
				</DisclosureGroup>
				<ColorDisclosures mode="inline" onChange={onChange} values={inline} />
			</Accordion.Root>
		</section>
	);
}

function SelectionEditor({ active, draft, invalidFields, onChange, onField }) {
	const { selection } = draft.translationAppearance;
	return (
		<section
			aria-labelledby="selection-panel-title"
			className="appearance-panel field-stack"
			data-editor="selection"
			hidden={!active}
		>
			<StyleTiles
				active={active}
				onChange={(style) => onChange(["selection", "styleId"], style)}
				value={selection.styleId}
			/>
			<NumberFields
				fields={SELECTION_SIZE_FIELDS}
				invalidFields={invalidFields}
				mode="selection"
				onChange={onChange}
				values={selection}
			/>
			<NativeSelect
				id="selection-panel-position-mode"
				label="Panel position"
				name="selectionPanelPositionMode"
				onChange={(event) =>
					onField("selectionPanelPositionMode", event.target.value)
				}
				value={draft.selectionPanelPositionMode}
			>
				<option value="near-selection">Near selected text</option>
				<option value="bottom-right">Bottom-right corner</option>
			</NativeSelect>
			<Accordion.Root className="appearance-disclosures" type="multiple">
				<DisclosureGroup label="Panel details" value="selection-details">
					<NumberFields
						fields={PANEL_DETAIL_FIELDS}
						invalidFields={invalidFields}
						mode="selection"
						onChange={onChange}
						values={selection}
					/>
				</DisclosureGroup>
				<ColorDisclosures
					mode="selection"
					onChange={onChange}
					values={selection}
				/>
			</Accordion.Root>
		</section>
	);
}

function AppearanceSection({
	draft,
	editor,
	invalidFields,
	onAppearanceField,
	onApplyPreset,
	onField,
	onResetAppearance,
	previewTheme,
	setEditor,
	setPreviewTheme,
}) {
	return (
		<div className="appearance-section settings-split">
			<div className="appearance-editor field-stack">
				<fieldset className="appearance-switch">
					<VisuallyHidden.Root asChild>
						<legend>Appearance editor</legend>
					</VisuallyHidden.Root>
					<button
						aria-pressed={editor === "inline"}
						data-edit="inline"
						onClick={() => setEditor("inline")}
						type="button"
					>
						<ReaderIcon aria-hidden="true" /> Page text
					</button>
					<button
						aria-pressed={editor === "selection"}
						data-edit="selection"
						onClick={() => setEditor("selection")}
						type="button"
					>
						<LayersIcon aria-hidden="true" /> Selection panel
					</button>
				</fieldset>
				<InlineEditor
					active={editor === "inline"}
					invalidFields={invalidFields}
					appearance={draft.translationAppearance}
					onApplyPreset={onApplyPreset}
					onChange={onAppearanceField}
				/>
				<SelectionEditor
					active={editor === "selection"}
					invalidFields={invalidFields}
					draft={draft}
					onChange={onAppearanceField}
					onField={onField}
				/>
				<button
					className="appearance-reset"
					id="reset-appearance-button"
					onClick={onResetAppearance}
					type="button"
				>
					<ResetIcon aria-hidden="true" /> Reset appearance
				</button>
			</div>
			<LivePreview
				draft={draft}
				mode={editor}
				previewTheme={previewTheme}
				setPreviewTheme={setPreviewTheme}
			/>
		</div>
	);
}

export { AppearanceSection };
export default AppearanceSection;
