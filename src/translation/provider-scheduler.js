import { waitForAbortable } from "../shared/abort.js";
import {
	DEFAULT_PROVIDER_CONCURRENCY,
	normalizeProviderConcurrency,
} from "../shared/settings.js";

export const MAX_SUBTITLE_CONCURRENCY = 5;
const PRIORITY_BURST = 2;

// Re-evaluate priority at dispatch: a prefetched cue can become current while queued.
function nextJob(state) {
	let priority;
	let ordinary;
	for (const jobs of state.sessions.values()) {
		for (const job of jobs) {
			if (job.subtitle && state.subtitles >= MAX_SUBTITLE_CONCURRENCY) continue;
			if (job.isPriority?.()) {
				if (!priority || job.order < priority.order) priority = job;
			} else ordinary ??= job;
		}
	}
	// A page can run while all subtitle slots are busy. It must not consume
	// the turn owed to a waiting prefetch when a subtitle slot finally opens.
	const normalTurn =
		ordinary &&
		(state.streak >= PRIORITY_BURST || ordinary.skips >= PRIORITY_BURST);
	if (priority && !normalTurn) {
		if (ordinary) {
			state.streak += 1;
			ordinary.skips += 1;
		}
		return priority;
	}
	if (ordinary) {
		state.streak = 0;
		// Rotate ordinary sessions independently of interactive dispatches.
		const jobs = state.sessions.get(ordinary.sessionId);
		state.sessions.delete(ordinary.sessionId);
		state.sessions.set(ordinary.sessionId, jobs);
	}
	return ordinary;
}

export function createProviderScheduler() {
	const providers = new Map();
	const listeners = new Set();
	let limits = new Map();

	function getConcurrency(provider) {
		return limits.get(provider) ?? DEFAULT_PROVIDER_CONCURRENCY;
	}

	function setLimits(overrides) {
		limits = new Map(Object.entries(normalizeProviderConcurrency(overrides)));
		for (const [provider, state] of providers) drain(provider, state);
		for (const listener of listeners) listener();
	}

	function onConcurrencyChange(listener) {
		listeners.add(listener);
		return () => listeners.delete(listener);
	}

	function drain(provider, state) {
		while (state.active < getConcurrency(provider)) {
			const job = nextJob(state);
			if (!job) break;
			const jobs = state.sessions.get(job.sessionId);
			jobs.delete(job);
			if (!jobs.size) state.sessions.delete(job.sessionId);
			state.active += 1;
			if (job.subtitle) state.subtitles += 1;
			job.start();
		}
		if (!state.active && !state.sessions.size) providers.delete(provider);
	}

	async function run(
		{ provider, sessionId, subtitle, isPriority, signal },
		operation,
	) {
		signal?.throwIfAborted();
		let state = providers.get(provider);
		if (!state) {
			state = {
				active: 0,
				subtitles: 0,
				streak: 0,
				order: 0,
				sessions: new Map(),
			};
			providers.set(provider, state);
		}
		const jobs = state.sessions.get(sessionId) ?? new Set();
		state.sessions.set(sessionId, jobs);
		await new Promise((resolve, reject) => {
			const job = {
				order: state.order++,
				skips: 0,
				sessionId,
				subtitle,
				isPriority,
				start() {
					signal?.removeEventListener("abort", cancel);
					resolve();
				},
			};
			function cancel() {
				jobs.delete(job);
				if (!jobs.size) state.sessions.delete(sessionId);
				reject(signal.reason);
			}
			signal?.addEventListener("abort", cancel, { once: true });
			jobs.add(job);
			drain(provider, state);
		});
		try {
			signal?.throwIfAborted();
			return await waitForAbortable(operation(), signal);
		} finally {
			state.active -= 1;
			if (subtitle) state.subtitles -= 1;
			drain(provider, state);
		}
	}

	return { getConcurrency, onConcurrencyChange, run, setLimits };
}
