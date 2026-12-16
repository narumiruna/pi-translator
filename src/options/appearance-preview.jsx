import * as Appearance from "../shared/appearance.js";
import { selectionPanelCss } from "../shared/selection-panel-css.js";
import { SELECTION_STYLES } from "../shared/selection-style.js";

const panelCss = selectionPanelCss(
	"#selection-appearance-preview",
	".selection-preview-close",
);

function ReadingAppearancePreview({
	appearance: value,
	previewTheme,
	targetLanguage,
}) {
	const appearance = Appearance.normalizeTranslationAppearance(value);
	const inline = appearance.inline;
	const colors = inline[previewTheme];
	const hostTextColor = previewTheme === "dark" ? "#a1a1aa" : "#6c6c70";
	const translationTextColor = inline.showBackground
		? colors.textColor
		: hostTextColor;
	const translationAccentColor = inline.showBackground
		? colors.accentColor
		: hostTextColor;
	const ratio = inline.showBackground
		? Appearance.calculateContrastRatio(
				colors.textColor,
				colors.backgroundColor,
			)
		: null;
	const passes = ratio !== null && ratio >= 4.5;
	const language = targetLanguage.trim() || "Target language";
	const contrastText = inline.showBackground
		? `${previewTheme === "dark" ? "Dark" : "Light"} text contrast: ${ratio?.toFixed(2) || "unknown"}:1 · ${passes ? "WCAG AA" : "Below WCAG AA (4.5:1)"}`
		: "Text and markers inherit the host page color while the translation background is disabled.";

	return (
		<>
			<div
				className="reading-preview"
				data-preview-theme={previewTheme}
				id="reading-preview"
			>
				<div className="reading-preview-source">
					<span className="reading-preview-source-label">Original</span>
					<p>Why do I keep announcing how future programming will change?</p>
				</div>
				<div
					className={`reading-preview-translation${inline.enableFadeAnimation ? " has-fade" : ""}`}
					id="reading-preview-translation"
					style={{
						background: inline.showBackground
							? colors.backgroundColor
							: "transparent",
						borderLeft: `${inline.accentWidthPx}px solid ${translationAccentColor}`,
						borderRadius: `0 ${inline.borderRadiusPx}px ${inline.borderRadiusPx}px 0`,
						color: translationTextColor,
						fontFamily: Appearance.FONT_FAMILY_STACKS[inline.fontFamily],
						fontSize: `${inline.fontSizePx}px`,
						fontWeight: inline.fontWeight,
						lineHeight: inline.lineHeight,
						marginBottom: `${inline.marginBottomPx}px`,
						marginTop: `${inline.marginTopPx}px`,
						maxWidth: `${inline.maxWidthPx}px`,
						padding: `${inline.paddingVerticalPx}px ${inline.paddingHorizontalPx}px`,
						width: "100%",
					}}
				>
					{inline.showLabel ? (
						<span
							className="reading-preview-label"
							id="reading-preview-label"
							style={{
								color: inline.showBackground
									? colors.labelColor
									: translationTextColor,
								display: inline.showBackground ? "block" : "inline-block",
								margin: inline.showBackground ? "0 0 0.4rem" : "0 0.55em 0 0",
								opacity: inline.showBackground ? 1 : 0.72,
							}}
							title={language}
						>
							Translation
						</span>
					) : null}
					<p
						style={{
							display: inline.showBackground ? "block" : "inline",
							margin: inline.showBackground ? "6px 0 0" : 0,
						}}
					>
						The translation appears here as compact supporting text.
					</p>
				</div>
			</div>
			<p
				aria-live="polite"
				className={`contrast-status${inline.showBackground && !passes ? " is-warning" : ""}`}
				id="appearance-contrast-status"
			>
				{contrastText}
			</p>
		</>
	);
}

function SelectionAppearancePreview({ appearance: value, previewTheme }) {
	const { selection } = Appearance.normalizeTranslationAppearance(value);
	const colors = selection[previewTheme];
	const style = SELECTION_STYLES[selection.styleId];

	return (
		<>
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
				<p>A short selected-text translation preview appears here.</p>
			</div>
		</>
	);
}

export { ReadingAppearancePreview, SelectionAppearancePreview };
export default { ReadingAppearancePreview, SelectionAppearancePreview };
