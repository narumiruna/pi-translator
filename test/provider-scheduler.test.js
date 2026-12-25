import assert from "node:assert/strict";
import { setImmediate as flush } from "node:timers/promises";
import { test } from "vitest";
import { createProviderScheduler } from "../src/translation/provider-scheduler.js";

function fixture(limit) {
	const scheduler = createProviderScheduler();
	scheduler.setLimits({ openai: limit });
	const started = [];
	const gates = new Map();
	function run(id, options) {
		const gate = Promise.withResolvers();
		gates.set(id, gate);
		return scheduler.run({ provider: "openai", ...options }, () => {
			started.push(id);
			return gate.promise;
		});
	}
	async function finish(...ids) {
		for (const id of ids.length ? ids : gates.keys()) gates.get(id).resolve();
		await flush();
	}
	return { scheduler, started, run, finish };
}

test.each([1, 3, 5, 10])(
	"one limit of %i across sessions, independent providers",
	async (limit) => {
		const f = fixture(limit);
		const jobs = Array.from({ length: 12 }, (_, i) =>
			f.run(i, { sessionId: i % 2 }),
		);
		jobs.push(f.run("other", { provider: "anthropic" }));
		await flush();
		assert.deepEqual(f.started, [
			...Array.from({ length: limit }, (_, i) => i),
			"other",
		]);
		await f.finish(0);
		assert.equal(f.started.length, limit + 2);
		await f.finish();
		await Promise.all(jobs);
		assert.equal(new Set(f.started).size, 13);
	},
);

test("a decrease drains existing requests without cancellation, an increase fills slots immediately", async () => {
	const f = fixture(5);
	const jobs = Array.from({ length: 12 }, (_, id) => f.run(id));
	await flush();
	assert.equal(f.started.length, 5);
	f.scheduler.setLimits({ openai: 2 });
	await f.finish(0, 1, 2);
	assert.equal(f.started.length, 5);
	await f.finish(3);
	assert.equal(f.started.length, 6);
	f.scheduler.setLimits({ openai: 7 });
	await flush();
	assert.equal(f.started.length, 11);
	await f.finish();
	await Promise.all(jobs);
});

test("two priority turns are followed by a normal turn, rotating waiting sessions", async () => {
	const f = fixture(1);
	const active = f.run("busy");
	const normal = ["a1", "a2", "b1", "b2"].map((id) =>
		f.run(id, { sessionId: id[0] }),
	);
	const priority = [1, 2, 3, 4, 5].map((id) =>
		f.run(id, { sessionId: "interactive", isPriority: () => true }),
	);
	await f.finish();
	await Promise.all([active, ...normal, ...priority]);
	assert.deepEqual(f.started, ["busy", 1, 2, "a1", 3, 4, "b1", 5, "a2", "b2"]);
});

test("page turns at the subtitle ceiling cannot starve an ordinary caption", async () => {
	const f = fixture(6);
	const jobs = Array.from({ length: 5 }, (_, id) =>
		f.run(id, { sessionId: "busy", subtitle: true }),
	);
	jobs.push(f.run("page-0", { sessionId: "page" }));
	jobs.push(f.run("future", { sessionId: "video", subtitle: true }));
	for (let i = 1; i <= 3; i++) {
		jobs.push(f.run(`page-${i}`, { sessionId: "page" }));
		jobs.push(
			f.run(`current-${i}`, {
				sessionId: "video",
				subtitle: true,
				isPriority: () => true,
			}),
		);
	}
	for (let i = 0; i < 3; i++) {
		await f.finish(`page-${i}`);
		await f.finish(i);
	}
	assert.deepEqual(f.started.slice(6), [
		"page-1",
		"current-1",
		"page-2",
		"current-2",
		"page-3",
		"future",
	]);
	await f.finish();
	await Promise.all(jobs);
});

test("a saturated subtitle queue leaves slots available for pages", async () => {
	const f = fixture(10);
	const jobs = Array.from({ length: 7 }, (_, i) =>
		f.run(i, { sessionId: i % 2, subtitle: true, isPriority: () => true }),
	);
	jobs.push(f.run("page"));
	await flush();
	assert.deepEqual(f.started, [0, 1, 2, 3, 4, "page"]);
	await f.finish(3);
	assert.equal(f.started.length, 7);
	await f.finish();
	await Promise.all(jobs);
});

test("a thrown or rejected call never strands a slot", async () => {
	const { scheduler, run, finish, started } = fixture(1);
	const failed = [
		() => {
			throw new Error("thrown");
		},
		async () => {
			throw new Error("rejected");
		},
	].map((operation) => scheduler.run({ provider: "openai" }, operation));
	const next = run("next");
	await Promise.all(
		failed.map((job) => assert.rejects(job, /thrown|rejected/u)),
	);
	await flush();
	assert.deepEqual(started, ["next"]);
	await finish();
	await next;
});
