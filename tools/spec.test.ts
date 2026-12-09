import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { test } from "node:test";

const CLI = fileURLToPath(new URL("./spec.ts", import.meta.url));

interface RunResult {
	status: number;
	stdout: string;
	stderr: string;
}

function run(root: string, ...args: string[]): RunResult {
	const result = spawnSync(process.execPath, [CLI, "--root", root, ...args], {
		encoding: "utf8",
	});
	return {
		status: result.status ?? 1,
		stdout: result.stdout,
		stderr: result.stderr,
	};
}

function write(root: string, rel: string, content: string): void {
	const abs = join(root, rel);
	mkdirSync(join(abs, ".."), { recursive: true });
	writeFileSync(abs, content);
}

const AUTH = `---
# keep me
id: auth
type: module-design
status: active
title: Authentication
parent: goal
depends-on: [session]
tags: [security]
---
## Responsibility
Authentication checks passwords carefully.
`;

const SESSION = `---
id: session
type: module-design
status: draft
title: Session
parent: goal
---
## Boundary
Sessions expire after inactivity.
`;

const GOAL = `---
id: goal
type: goal-and-requirements
status: active
title: Goals
tags: [root]
---
# Goals
## Goal
The product serves its users.
`;

const DONE_TASK = `---
id: old-task
type: task-spec
status: done
title: Old task
parent: goal
---
## Purpose
Carefully wrap up the old work.
`;

function specRoot(): string {
	const root = mkdtempSync(join(tmpdir(), "spec-cli-test-"));
	write(root, "goal/SPEC.md", GOAL);
	write(root, "modules/auth/SPEC.md", AUTH);
	write(root, "modules/session/SPEC.md", SESSION);
	write(root, "tasks/TASK-old.md", DONE_TASK);
	return root;
}

test("grep matches substrings case-insensitively by default", () => {
	const root = specRoot();
	try {
		const result = run(root, "grep", "CAREFULLY");
		assert.equal(result.status, 0);
		assert.match(result.stdout, /modules\/auth\/SPEC\.md:\d+: Authentication checks passwords carefully\./);
		assert.doesNotMatch(result.stdout, /TASK-old/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("grep honors --case-sensitive and --regex", () => {
	const root = specRoot();
	try {
		assert.doesNotMatch(run(root, "grep", "CAREFULLY", "--case-sensitive").stdout, /auth/);
		const re = run(root, "grep", "pass(word)?", "--regex");
		assert.match(re.stdout, /modules\/auth\/SPEC\.md:\d+: Authentication checks passwords carefully\./);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("grep filters by tag and admits retired task-specs only when filtered for them", () => {
	const root = specRoot();
	try {
		const tagged = run(root, "grep", "carefully", "--tag", "security");
		assert.match(tagged.stdout, /modules\/auth\/SPEC\.md/);
		const rootOnly = run(root, "grep", "carefully", "--tag", "root");
		assert.match(rootOnly.stdout, /No matches\./);
		const tasks = run(root, "grep", "carefully", "--type", "task-spec");
		assert.match(tasks.stdout, /tasks\/TASK-old\.md/);
		assert.doesNotMatch(tasks.stdout, /modules\/auth/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("grep pages by offset and tells the caller where to continue", () => {
	const root = specRoot();
	try {
		const first = run(root, "grep", "the", "--limit", 1);
		assert.match(first.stdout, /1 match\(es\)/);
		assert.match(first.stdout, /--offset 1/);
		const second = run(root, "grep", "the", "--limit", 1, "--offset", 1);
		assert.ok(second.stdout.trim().length > 0);
		assert.notEqual(first.stdout, second.stdout);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("search ranks the section that answers the question", () => {
	const root = specRoot();
	try {
		const result = run(root, "search", "how does authentication check passwords");
		assert.equal(result.status, 0);
		assert.match(result.stdout, /modules\/auth\/SPEC\.md:\d+ {2}Authentication › Responsibility/);
		assert.match(result.stdout, /carefully/);
		const narrowed = run(root, "search", "how does authentication check passwords", "--type", "goal-and-requirements");
		assert.doesNotMatch(narrowed.stdout, /modules\/auth/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("search skips finished task-specs unless filtered for task-spec", () => {
	const root = specRoot();
	try {
		assert.doesNotMatch(run(root, "search", "old work").stdout, /TASK-old/);
		const tasks = run(root, "search", "old work", "--type", "task-spec");
		assert.match(tasks.stdout, /tasks\/TASK-old\.md/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("get returns frontmatter-derived links and reverse edges", () => {
	const root = specRoot();
	try {
		const result = run(root, "get", "auth");
		assert.equal(result.status, 0);
		assert.match(result.stdout, /auth \[module-design\] — Authentication/);
		assert.match(result.stdout, /path: modules\/auth\/SPEC\.md/);
		assert.match(result.stdout, /parent -> goal \(goal\/SPEC\.md\)/);
		assert.match(result.stdout, /depends-on -> session \(modules\/session\/SPEC\.md\)/);
		const reverse = run(root, "get", "session");
		assert.match(reverse.stdout, /referenced by:\n {2}depends-on -> auth \(modules\/auth\/SPEC\.md\)/);
		const missing = run(root, "get", "no-such-id");
		assert.equal(missing.status, 1);
		assert.match(missing.stderr, /Error: No spec with id "no-such-id"\./);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("graph walks subtree, ancestors, and neighbors", () => {
	const root = specRoot();
	try {
		const subtree = run(root, "graph", "goal", "--direction", "subtree", "--depth", 2);
		assert.match(subtree.stdout, /nodes \(3\):/);
		assert.match(subtree.stdout, /edges \(2\):/);
		const ancestors = run(root, "graph", "auth", "--direction", "ancestors");
		assert.match(ancestors.stdout, /auth --parent--> goal/);
		const neighbors = run(root, "graph", "session", "--direction", "neighbors", "--edge", "depends-on");
		assert.match(neighbors.stdout, /auth --depends-on--> session/);
		assert.equal(run(root, "graph", "goal", "--direction", "sideways").status, 1);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("graph reports missing targets", () => {
	const root = specRoot();
	try {
		const result = run(root, "graph", "auth", "--direction", "neighbors", "--edge", "parent");
		assert.match(result.stdout, /auth --parent--> goal/);
		write(root, "modules/auth/SPEC.md", AUTH.replace("parent: goal", "parent: ghost"));
		const dangling = run(root, "graph", "auth", "--direction", "ancestors");
		assert.match(dangling.stdout, /missing targets: ghost/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("create scaffolds a new spec and refuses bad ones", () => {
	const root = specRoot();
	try {
		const created = run(
			root,
			"create",
			"src/cache/SPEC.md",
			"--id",
			"cache",
			"--type",
			"module-design",
			"--title",
			"Cache",
			"--status",
			"draft",
			"--parent",
			"goal",
			"--tags",
			"perf, io",
		);
		assert.equal(created.status, 0);
		assert.match(created.stdout, /Created src\/cache\/SPEC\.md \(id: cache\)\./);
		const content = readFileSync(join(root, "src/cache/SPEC.md"), "utf8");
		assert.match(content, /id: cache/);
		assert.match(content, /tags: \[perf, io\]/);
		assert.match(content, /## Responsibility/);
		assert.match(content, /## Boundary/);
		assert.equal(run(root, "get", "cache").status, 0);

		const existing = run(root, "create", "src/cache/SPEC.md", "--id", "other", "--type", "module-design", "--title", "Other");
		assert.match(existing.stderr, /File already exists: src\/cache\/SPEC\.md/);
		const duplicate = run(root, "create", "src/other/SPEC.md", "--id", "auth", "--type", "module-design", "--title", "Other");
		assert.match(duplicate.stderr, /Spec id "auth" is already in use\./);
		const ignored = run(root, "create", "node_modules/x/SPEC.md", "--id", "nm", "--type", "module-design", "--title", "Nope");
		assert.match(ignored.stderr, /ignored directory/);
		const badType = run(root, "create", "src/bad/SPEC.md", "--id", "bad", "--type", "bogus", "--title", "Bad");
		assert.match(badType.stderr, /--type must be one of/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("update edits frontmatter only, preserving comments and prose", () => {
	const root = specRoot();
	try {
		const updated = run(root, "update", "auth", "--set", "status=stale", "--add-list", "depends-on=cache");
		assert.equal(updated.status, 0);
		assert.match(updated.stdout, /Updated frontmatter of modules\/auth\/SPEC\.md \(id: auth\)\./);
		const content = readFileSync(join(root, "modules/auth/SPEC.md"), "utf8");
		assert.match(content, /# keep me/);
		assert.match(content, /status: stale/);
		assert.match(content, /depends-on: \[session, cache\]/);
		assert.match(content, /Authentication checks passwords carefully\./);
		assert.ok(run(root, "get", "auth").stdout.includes("depends-on -> cache (missing)"));

		const rename = run(root, "update", "auth", "--set", "id=new-auth");
		assert.match(rename.stderr, /Cannot rename a spec's id via set\./);
		const listSet = run(root, "update", "auth", "--set", "depends-on=x");
		assert.match(listSet.stderr, /Use addList\/removeList to edit the list field/);
		const unknownField = run(root, "update", "auth", "--add-list", "bogus=x");
		assert.match(unknownField.stderr, /Unknown list field "bogus"/);

		const removed = run(root, "update", "auth", "--remove-list", "depends-on=cache");
		assert.equal(removed.status, 0);
		assert.match(readFileSync(join(root, "modules/auth/SPEC.md"), "utf8"), /depends-on: \[session\]/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("delete removes the spec file by id", () => {
	const root = specRoot();
	try {
		const removed = run(root, "delete", "session");
		assert.equal(removed.status, 0);
		assert.match(removed.stdout, /Deleted modules\/session\/SPEC\.md \(id: session\)\./);
		assert.equal(run(root, "get", "session").status, 1);
		assert.equal(run(root, "delete", "session").status, 1);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("validate reports dangling links, duplicate ids, and parent cycles", () => {
	const root = specRoot();
	try {
		assert.match(run(root, "validate").stdout, /Spec-graph is valid: no issues found\./);
		write(root, "modules/auth/SPEC.md", AUTH.replace("parent: goal", "parent: ghost"));
		const dangling = run(root, "validate");
		assert.match(dangling.stdout, /Dangling links \(1\):/);
		assert.match(dangling.stdout, /auth \(modules\/auth\/SPEC\.md\) --parent--> ghost \[missing\]/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}

	const dup = specRoot();
	try {
		write(dup, "mirror/SPEC.md", AUTH);
		const result = run(dup, "validate");
		assert.match(result.stdout, /Duplicate ids \(1\):/);
		assert.match(result.stdout, /auth: (mirror\/SPEC\.md, modules\/auth\/SPEC\.md|modules\/auth\/SPEC\.md, mirror\/SPEC\.md)/);
	} finally {
		rmSync(dup, { recursive: true, force: true });
	}

	const cycle = mkdtempSync(join(tmpdir(), "spec-cli-test-"));
	try {
		write(cycle, "a/SPEC.md", "---\nid: a\ntype: module-design\ntitle: A\nparent: b\n---\n");
		write(cycle, "b/SPEC.md", "---\nid: b\ntype: module-design\ntitle: B\nparent: a\n---\n");
		assert.match(run(cycle, "validate").stdout, /Parent cycles \(1\):/);
	} finally {
		rmSync(cycle, { recursive: true, force: true });
	}
});

test("usage prints help when called without a command", () => {
	const result = run(process.cwd(), "help");
	assert.equal(result.status, 0);
	assert.match(result.stdout, /Usage: node tools\/spec\.ts/);
	assert.equal(run(process.cwd(), "bogus").status, 1);
});
