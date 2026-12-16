export const DEFAULT_SELECTION_STYLE_ID = "mist-blue";

const sans =
	'"Segoe UI", Arial, "PingFang TC", "Microsoft JhengHei", "Noto Sans CJK TC", sans-serif';
const serif =
	'Georgia, "Times New Roman", "Songti TC", "PMingLiU", "Noto Serif CJK TC", serif';

function palette(surfaceColor, textColor, accentColor) {
	return Object.freeze({ surfaceColor, textColor, accentColor });
}

export const SELECTION_STYLES = Object.freeze({
	"mist-blue": Object.freeze({
		label: "Mist Blue",
		decoration: "icon",
		fontFamily: sans,
		paddingLeftPx: 38,
		borderRadiusPx: 16,
		light: palette("#ffffff", "#17223a", "#445ed4"),
		dark: palette("#212631", "#f2f5ff", "#a5baff"),
	}),
	"jade-note": Object.freeze({
		label: "Jade Note",
		decoration: "line",
		fontFamily: sans,
		paddingLeftPx: 26,
		borderRadiusPx: 11,
		light: palette("#fcfffe", "#182c28", "#28866c"),
		dark: palette("#1d2b29", "#edf9f4", "#65c6a6"),
	}),
	"warm-paper": Object.freeze({
		label: "Warm Paper",
		decoration: "ribbon",
		fontFamily: serif,
		paddingLeftPx: 33,
		borderRadiusPx: 12,
		light: palette("#fffaf0", "#402f23", "#be5427"),
		dark: palette("#302822", "#fff4df", "#f5a26f"),
	}),
});
