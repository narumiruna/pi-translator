import {
	ArrowLeftIcon,
	ArrowRightIcon,
	EyeOpenIcon,
	FontFamilyIcon,
	MoonIcon,
	SewingPinIcon,
	SunIcon,
} from "@radix-ui/react-icons";
import { Button } from "@radix-ui/themes";
import { ToggleGroup } from "radix-ui";
import * as Appearance from "../shared/appearance.js";
import { selectionPanelCss } from "../shared/selection-panel-css.js";
import { SELECTION_STYLES } from "../shared/selection-style.js";
import { READING_STYLES } from "./model.js";

const panelCss = selectionPanelCss(
	"#selection-appearance-preview",
	".selection-preview-close",
);

function Source({ highlight = false }) {
	return (
		<>
			At first light, {highlight ? <mark>a small boat</mark> : "a small boat"}{" "}
			glides across the reflection of Mount Fuji.
		</>
	);
}

// Use local samples only. Changing a preference must never send a translation request.
function getSample(language) {
	switch (language.trim().toLowerCase()) {
		case "traditional chinese (taiwan)":
		case "traditional chinese":
		case "zh-tw":
		case "zh-hant":
		case "繁體中文":
			return {
				lang: "zh-Hant",
				text: "晨光中，一艘小船緩緩劃過富士山的倒影。",
				selection: "一艘小船",
			};
		case "simplified chinese":
		case "zh-cn":
		case "zh-hans":
		case "简体中文":
			return {
				lang: "zh-Hans",
				text: "晨光中，一艘小船缓缓划过富士山的倒影。",
				selection: "一艘小船",
			};
		case "japanese":
		case "ja":
		case "日本語":
			return {
				lang: "ja",
				text: "朝の光が差し込み、富士山の映る湖面を小舟がゆっくりと進む。",
				selection: "小舟",
			};
		case "french":
		case "fr":
			return {
				lang: "fr",
				text: "Au matin, une petite barque glisse sur le reflet du mont Fuji.",
				selection: "une petite barque",
			};
		case "spanish":
		case "es":
			return {
				lang: "es",
				text: "Al amanecer, una pequeña barca cruza el reflejo del monte Fuji.",
				selection: "una pequeña barca",
			};
		case "korean":
		case "ko":
		case "한국어":
			return {
				lang: "ko",
				text: "아침 햇살이 비치자 작은 배 한 척이 후지산이 비친 호수 위를 미끄러지듯 지나간다.",
				selection: "작은 배 한 척",
			};
		default:
			return { lang: "en", text: <Source />, selection: "a small boat" };
	}
}

function ReadingSample({ inline, theme, sample, editing }) {
	const colors = inline[theme];
	const background = inline.showBackground;
	return (
		<div
			className={`reading-preview-translation${inline.enableFadeAnimation ? " has-fade" : ""}`}
			id={editing ? "reading-preview-translation" : undefined}
			style={{
				background: background ? colors.backgroundColor : "transparent",
				borderLeft: `${inline.accentWidthPx}px solid ${background ? colors.accentColor : "currentColor"}`,
				borderRadius: `0 ${inline.borderRadiusPx}px ${inline.borderRadiusPx}px 0`,
				color: background ? colors.textColor : "inherit",
				fontFamily: Appearance.FONT_FAMILY_STACKS[inline.fontFamily],
				fontSize: `${inline.fontSizePx}px`,
				fontWeight: inline.fontWeight,
				lineHeight: inline.lineHeight,
				marginBottom: `${inline.marginBottomPx}px`,
				marginTop: `${inline.marginTopPx}px`,
				maxWidth: `${inline.maxWidthPx}px`,
				padding: `${inline.paddingVerticalPx}px ${inline.paddingHorizontalPx}px`,
			}}
		>
			{inline.showLabel && (
				<span
					className="reading-preview-label"
					style={{
						color: background ? colors.labelColor : "inherit",
						display: background ? "block" : "inline-block",
						margin: background ? "0 0 0.4rem" : "0 0.55em 0 0",
						opacity: background ? 1 : 0.72,
					}}
				>
					Translation
				</span>
			)}
			<span lang={sample.lang}>{sample.text}</span>
		</div>
	);
}

function ContrastStatus({ inline, theme }) {
	const colors = inline[theme];
	const ratio = Appearance.calculateContrastRatio(
		colors.textColor,
		colors.backgroundColor,
	);
	const warn = inline.showBackground && ratio < 4.5;
	return (
		<p
			aria-live="polite"
			className={`contrast-status${warn ? " is-warning" : ""}`}
			id="appearance-contrast-status"
		>
			{inline.showBackground
				? `Text contrast: ${ratio.toFixed(2)}:1 · ${warn ? "Below WCAG AA (4.5:1)" : "WCAG AA"}`
				: "Text and markers inherit the host page color. Contrast depends on the site."}
		</p>
	);
}

function SelectionSample({ selection, theme, sample, position }) {
	const colors = selection[theme];
	const style = SELECTION_STYLES[selection.styleId];
	return (
		<div className="selection-preview-stage" data-position={position}>
			<style>{panelCss}</style>
			<div
				aria-label={`Selection translation panel preview: ${style.label}`}
				className="selection-appearance-preview"
				data-translate-style={selection.styleId}
				id="selection-appearance-preview"
				role="img"
				style={{
					"--pt-panel-accent": colors.accentColor,
					backgroundColor: Appearance.hexToRgbaColor(
						colors.surfaceColor,
						selection.surfaceOpacityPercent,
					),
					borderRadius: `${selection.borderRadiusPx}px`,
					color: colors.textColor,
					fontSize: `${selection.fontSizePx}px`,
					lineHeight: selection.lineHeight,
					width: `min(${selection.widthPx}px, 100%)`,
				}}
			>
				<span aria-hidden="true" data-translate-decoration={style.decoration} />
				<span aria-hidden="true" className="selection-preview-close" />
				<p lang={sample.lang}>{sample.selection}</p>
			</div>
		</div>
	);
}

function jumpTo(event, selector) {
	const target = event.currentTarget
		.closest(".settings-split")
		.querySelector(selector);
	target.focus({ preventScroll: true });
	target.scrollIntoView({ block: "start" });
}

export function PreviewLink() {
	return (
		<Button
			className="preview-link"
			onClick={(event) => jumpTo(event, ".live-preview")}
			type="button"
			variant="ghost"
		>
			<EyeOpenIcon aria-hidden="true" />
			Preview
		</Button>
	);
}

export function LivePreview({
	draft,
	mode,
	onEditAppearance,
	previewTheme,
	setPreviewTheme,
}) {
	const { inline, selection, presetId } =
		Appearance.normalizeTranslationAppearance(draft.translationAppearance);
	const sample = getSample(draft.targetLanguage);
	const video = mode === "subtitles";
	const panel = mode === "selection";
	return (
		<div className="live-preview" tabIndex={-1}>
			<div className="preview-heading">
				<h2>
					<EyeOpenIcon aria-hidden="true" /> Live preview
				</h2>
				{!video && (
					<ToggleGroup.Root
						aria-label="Preview color scheme"
						className="preview-toolbar"
						onValueChange={(value) => value && setPreviewTheme(value)}
						type="single"
						value={previewTheme}
					>
						{["light", "dark"].map((theme) => {
							const Icon = theme === "light" ? SunIcon : MoonIcon;
							const label = theme === "light" ? "Light" : "Dark";
							return (
								<ToggleGroup.Item
									key={theme}
									className="preview-theme-button"
									data-appearance-theme={onEditAppearance ? undefined : theme}
									value={theme}
									aria-label={label}
									title={label}
								>
									<Icon aria-hidden="true" />
								</ToggleGroup.Item>
							);
						})}
					</ToggleGroup.Root>
				)}
			</div>
			{video ? (
				<div className="subtitle-preview" data-subtitle-preview="">
					{draft.youtubeSubtitleDisplayMode === "bilingual" && (
						<span data-original="">
							<Source />
						</span>
					)}
					<span lang={sample.lang}>{sample.text}</span>
				</div>
			) : (
				<article
					className="reading-preview"
					data-preview-theme={previewTheme}
					id={onEditAppearance ? "translation-preview" : "reading-preview"}
				>
					<div className="lake-art" />
					<div className="sample-article">
						<div className="sample-location">
							<SewingPinIcon aria-hidden="true" /> Lake Kawaguchi, Japan
						</div>
						<h3>First light on the lake</h3>
						<p className="reading-preview-source">
							<Source highlight={panel} />
						</p>
						{panel ? (
							<SelectionSample
								selection={selection}
								theme={previewTheme}
								position={draft.selectionPanelPositionMode}
								sample={sample}
							/>
						) : (
							<ReadingSample
								inline={inline}
								theme={previewTheme}
								sample={sample}
								editing={!onEditAppearance}
							/>
						)}
					</div>
				</article>
			)}
			{sample.lang === "en" && (
				<p className="field-note">
					Preview uses an English sample. Your target language is unchanged.
				</p>
			)}
			{onEditAppearance ? (
				<div className="preview-footer">
					<span>
						<FontFamilyIcon aria-hidden="true" />
						{READING_STYLES[presetId]?.label ?? "Custom"}
					</span>
					<Button
						id="edit-appearance"
						onClick={onEditAppearance}
						type="button"
						variant="ghost"
					>
						Edit appearance <ArrowRightIcon aria-hidden="true" />
					</Button>
				</div>
			) : (
				mode === "inline" && (
					<ContrastStatus inline={inline} theme={previewTheme} />
				)
			)}
			{!video && (
				<Button
					className="preview-back"
					onClick={(event) => jumpTo(event, ".preview-link")}
					type="button"
					variant="ghost"
				>
					<ArrowLeftIcon aria-hidden="true" />
					Back to settings
				</Button>
			)}
		</div>
	);
}
