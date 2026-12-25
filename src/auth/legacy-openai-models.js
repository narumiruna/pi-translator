import { DEFAULT_OPENAI_BASE_URL } from "../shared/settings.js";

// OpenAI chat models present in pi-ai 1.7 but absent from 1.11.
// Keep the original request and usage metadata for existing selections only.
// Each entry gives the name and input, output, and cached input costs per million tokens.
const legacyModels = new Map([
	["gpt-5", ["GPT-5", 1.25, 10, 0.125]],
	["gpt-5-mini", ["GPT-5 Mini", 0.25, 2, 0.025]],
	["gpt-5-nano", ["GPT-5 Nano", 0.05, 0.4, 0.005]],
	["gpt-5-pro", ["GPT-5 Pro", 15, 120, 0]],
	["o3", ["o3", 2, 8, 0.5]],
	["o3-pro", ["o3-pro", 20, 80, 0]],
]);

export function getLegacyOpenAIModel(settings) {
	if (settings?.provider !== "openai") return;
	const id = settings.model;
	const entry = legacyModels.get(id);
	if (!entry) return;

	const [name, input, output, cacheRead] = entry;
	const isO3 = id.startsWith("o3");
	const highOnly = id === "gpt-5-pro";
	return {
		type: "chat",
		id,
		name,
		provider: "openai",
		api: "openai-responses",
		baseUrl: DEFAULT_OPENAI_BASE_URL,
		reasoning: true,
		thinkingLevelMap: {
			off: null,
			minimal: isO3 || highOnly ? null : "minimal",
			low: highOnly ? null : "low",
			medium: highOnly ? null : "medium",
			high: "high",
			xhigh: null,
			max: null,
		},
		contextWindow: isO3 ? 200000 : 400000,
		maxTokens: isO3 ? 100000 : 128000,
		cost: { input, output, cacheRead, cacheWrite: 0 },
		input: ["text", "image"],
		inputLimits: {
			maxRequestBytes: 536870912,
			images: {
				maxPerRequest: 1500,
				resize: {
					maxWidth: 2000,
					maxHeight: 2000,
					maxBytes: 4718592,
					jpegQuality: 80,
				},
			},
		},
		compat: {
			supportsStrictMode: true,
			...(!isO3 && { supportsOpenAIGrammarTools: true }),
		},
	};
}
