import { createRoot } from "react-dom/client";

import "@radix-ui/themes/tokens/colors/gray.css";
import "@radix-ui/themes/tokens/colors/slate.css";
import "@radix-ui/themes/tokens/colors/blue.css";
import "@radix-ui/themes/tokens/colors/amber.css";
import "@radix-ui/themes/tokens/colors/green.css";
import "@radix-ui/themes/tokens/colors/red.css";
import "@radix-ui/themes/tokens/base.css";
import "@radix-ui/themes/components.css";
import { OptionsApp } from "./app.jsx";
import "./styles.css";

const container = document.getElementById("options-root");

if (!container) {
	throw new Error("Options root is unavailable.");
}

createRoot(container).render(<OptionsApp />);
