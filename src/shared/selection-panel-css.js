import { SELECTION_STYLES } from "./selection-style.js";

const languageIcon = encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5h13M8.6 2v3m3.6.1C11.5 10 8 14.4 3 17m2.2-8.8c1.1 2.5 3.1 4.7 5.8 6.4M12 21l4.7-12h.7L22 21m-8.6-3.5h7.2"/></svg>',
);

// Only extension-owned selectors and constants enter this stylesheet.
export function selectionPanelCss(root, close) {
	const decoration = `${root} > [data-translate-decoration]`;
	return `
    ${root} {
      box-sizing: border-box;
      padding: 14px 13px;
      border: 1px solid color-mix(in srgb, var(--pt-panel-accent) 18%, transparent);
      box-shadow: 0 1px 3px #17243a0e, 0 6px 12px -6px #17243a18, 0 18px 36px -14px #17243a2b;
      text-align: start;
    }
    ${Object.entries(SELECTION_STYLES)
			.map(
				([id, style]) => `${root}[data-translate-style="${id}"] {
      padding-left: ${style.paddingLeftPx}px;
      font-family: ${style.fontFamily};
    }`,
			)
			.join("\n")}
    ${root}[data-translate-style="mist-blue"] {
      background-image: linear-gradient(158deg, color-mix(in srgb, var(--pt-panel-accent) 10%, transparent), transparent 70%);
    }
    ${decoration} {
      all: initial;
      position: absolute;
      pointer-events: none;
      left: 11px;
      background-color: var(--pt-panel-accent);
    }
    ${root} > [data-translate-decoration="icon"] {
      top: 16px;
      width: 18px;
      height: 18px;
      mask: url("data:image/svg+xml,${languageIcon}") center / contain no-repeat;
    }
    ${root} > [data-translate-decoration="line"] {
      top: 17px;
      bottom: 17px;
      left: 13px;
      width: 3px;
      border-radius: 3px;
    }
    ${root} > [data-translate-decoration="ribbon"] {
      top: -1px;
      width: 12px;
      height: 32px;
      background-image: linear-gradient(#0002, transparent 25%, #fff2);
      clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 84%, 0 100%);
    }
    ${root} > ${close} {
      all: initial;
      float: right;
      position: relative;
      z-index: 1;
      display: grid;
      place-items: center;
      width: 24px;
      height: 24px;
      margin: -1px -5px -1px 6px;
      border-radius: 50%;
      color: inherit;
      opacity: .7;
    }
    ${root} > ${close}::before, ${root} > ${close}::after {
      content: "";
      grid-area: 1 / 1;
      width: 13px;
      height: 1.5px;
      border-radius: 1px;
      background-color: currentColor;
      transform: rotate(45deg);
    }
    ${root} > ${close}::after {
      transform: rotate(-45deg);
    }
    @media (pointer: coarse) {
      ${root} > ${close} {
        width: 44px;
        height: 44px;
        margin: -10px -10px 0 4px;
      }
    }
    @media (forced-colors: active) {
      ${decoration}, ${root} > ${close}::before, ${root} > ${close}::after {
        background-color: CanvasText;
      }
    }
  `;
}
