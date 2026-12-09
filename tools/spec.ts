import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import {
	FIELDS,
	type Frontmatter,
	type FrontmatterEdit,
	updateFrontmatterText,
	isSpec,
	isValid,
	LINK_KINDS,
	linkTargets,
	parseFile,
	resolveSpecPath,
	serializeFrontmatter,
	SLICE_DIRECTIONS,
	SPEC_STATUSES,
	SPEC_TYPES,
	validateGraph,
} from "./core/index.ts";
import {
	DEFAULT_GREP_LIMIT,
	DEFAULT_SPEC_SEARCH_LIMIT,
	type GraphSlice,
	formatGrepMatch,
	graphSlice,
	grepSpecs,
	indexSections,
	searchSpecs,
} from "./core/index.ts";
import { SpecIndex } from "./core/index.ts";

const MAX_SEARCH_LIMIT = 25;
const GREP_MAX_BYTES = 48 * 1024;

class CliError extends Error {}

const specTypes = [...SPEC_TYPES];
const specStatuses = [...SPEC_STATUSES];
const sliceDirections = [...SLICE_DIRECTIONS];
const linkKinds = [...LINK_KINDS];
const listFields = [
	FIELDS.dependsOn,
	FIELDS.references,
	FIELDS.implements,
	FIELDS.covers,
	FIELDS.tags,
] as const;

const SCAFFOLD_HEADINGS: Record<string, string[]> = {
	"module-design": ["Responsibility", "Boundary"],
	"submodule-design": ["Responsibility", "Boundary"],
	"architecture-design": ["Drivers", "Decisions", "Invariants", "Out of scope"],
	"goal-and-requirements": ["Goal", "Scope"],
	"task-spec": ["Purpose", "Open items"],
};

function scaffoldBody(type: string): string {
	const headings = SCAFFOLD_HEADINGS[type];
	if (!headings || headings.length === 0) return "";
	return `${headings.map((h) => `## ${h}\n`).join("\n")}`;
}

function csv(value: string): string[] {
	return value
		.split(",")
		.map((entry) => entry.trim())
		.filter((entry) => entry !== "");
}

function listValue(value: string | string[] | undefined, field: string): string[] {
	if (value === undefined) return [];
	const raw = Array.isArray(value) ? value : [value];
	const entries = raw.flatMap(csv);
	if (entries.length === 0) throw new CliError(`--${field} needs at least one id.`);
	return entries;
}

function filters(values: {
	type?: string;
	tag?: string;
	parent?: string;
	dependsOn?: string;
}) {
	return {
		...(values.type !== undefined ? { type: values.type } : {}),
		...(values.tag !== undefined ? { tag: values.tag } : {}),
		...(values.parent !== undefined ? { parent: values.parent } : {}),
		...(values.dependsOn !== undefined ? { dependsOn: values.dependsOn } : {}),
	};
}

function commandSearch(root: string, args: string[]): string {
	const { values, positionals } = parseArgs({
		args,
		options: {
			type: { type: "string" },
			tag: { type: "string" },
			parent: { type: "string" },
			limit: { type: "string" },
		},
		allowPositionals: true,
	});
	if (positionals.length === 0)
		throw new CliError("spec search needs at least one query phrasing.");
	const queries = positionals.map((q) => q.trim()).filter((q) => q !== "");
	if (queries.length === 0) throw new CliError("spec search needs a non-empty query.");
	let limit: number | undefined;
	if (values.limit !== undefined) {
		const parsed = Number(values.limit);
		if (!Number.isInteger(parsed) || parsed <= 0)
			throw new CliError("--limit must be a positive integer.");
		limit = parsed;
	}
	const index = new SpecIndex(root);
	const { hits, total } = searchSpecs(indexSections(index.contentEntries()), queries, {
		limit: Math.min(limit ?? DEFAULT_SPEC_SEARCH_LIMIT, MAX_SEARCH_LIMIT),
		...filters(values),
	});
	if (hits.length === 0)
		return "No matching sections. spec search matches words, not meaning: retry with the words a spec would use, or use spec grep for an exact pattern.";
	const hitLine = (hit: (typeof hits)[number]): string => {
		const where = hit.heading ? `${hit.title} › ${hit.heading}` : hit.title;
		const snippet = hit.snippet ? ` — ${hit.snippet}` : "";
		const words = hit.matched < hit.terms ? ` (${hit.matched}/${hit.terms} words)` : "";
		return `${hit.path}:${hit.line}  ${where}${snippet}${words}`;
	};
	return `${hits.length} of ${total} matching section(s), best first:\n${hits
		.map(hitLine)
		.join("\n")}`;
}

function commandGrep(root: string, args: string[]): string {
	const { values, positionals } = parseArgs({
		args,
		options: {
			regex: { type: "boolean" },
			"case-sensitive": { type: "boolean" },
			type: { type: "string" },
			tag: { type: "string" },
			parent: { type: "string" },
			"depends-on": { type: "string" },
			limit: { type: "string" },
			offset: { type: "string" },
		},
		allowPositionals: true,
	});
	if (positionals.length === 0) throw new CliError("spec grep needs a pattern.");
	if (positionals.length > 1) throw new CliError("spec grep takes one pattern.");
	let limit: number | undefined;
	if (values.limit !== undefined) {
		limit = Number(values.limit);
		if (!Number.isInteger(limit) || limit <= 0)
			throw new CliError("--limit must be a positive integer.");
	}
	let offset = 0;
	if (values.offset !== undefined) {
		const parsed = Number(values.offset);
		if (!Number.isInteger(parsed) || parsed < 0)
			throw new CliError("--offset must be a nonnegative integer.");
		offset = parsed;
	}
	const index = new SpecIndex(root);
	let result;
	try {
		result = grepSpecs(index.contentEntries(), {
			pattern: positionals[0] ?? "",
			regex: values.regex,
			ignoreCase: values["case-sensitive"] ? false : undefined,
			limit: Math.min(limit ?? DEFAULT_GREP_LIMIT, DEFAULT_GREP_LIMIT),
			offset,
			maxBytes: GREP_MAX_BYTES,
			...filters(values),
		});
	} catch (err) {
		throw new CliError(`Invalid search pattern: ${(err as Error).message}`);
	}
	const header =
		result.matches.length === 0
			? "No matches."
			: `${result.matches.length} match(es)${result.truncated ? " (truncated)" : ""}:`;
	const body = result.matches.map(formatGrepMatch).join("\n");
	const continuation =
		result.nextOffset === undefined
			? ""
			: `More matches: repeat spec grep with the same filters and --offset ${result.nextOffset}, or narrow the search.`;
	return [`${header}\n${body}`.trimEnd(), continuation].filter(Boolean).join("\n");
}

function commandGet(root: string, args: string[]): string {
	const { positionals } = parseArgs({ args, options: {}, allowPositionals: true });
	if (positionals.length !== 1) throw new CliError("spec get needs exactly one spec id.");
	const id = positionals[0] ?? "";
	const graph = new SpecIndex(root).graph();
	const node = graph.nodes.get(id);
	if (!node) throw new CliError(`No spec with id "${id}".`);

	const links: { kind: string; target: string; path: string | null }[] = [];
	for (const kind of LINK_KINDS) {
		for (const target of linkTargets(node.frontmatter, kind)) {
			links.push({ kind, target, path: graph.nodes.get(target)?.path ?? null });
		}
	}
	const reverseLinks: { kind: string; target: string; path: string | null }[] = [];
	for (const kind of LINK_KINDS) {
		for (const source of graph.reverse[kind].get(id) ?? []) {
			reverseLinks.push({ kind, target: source, path: graph.nodes.get(source)?.path ?? null });
		}
	}
	const fmtLink = (l: { kind: string; target: string; path: string | null }) =>
		`  ${l.kind} -> ${l.target}${l.path ? ` (${l.path})` : " (missing)"}`;
	return [
		`${node.id} [${node.type}]${node.title ? ` — ${node.title}` : ""}`,
		`path: ${node.path}`,
		links.length ? `links:\n${links.map(fmtLink).join("\n")}` : "links: (none)",
		reverseLinks.length
			? `referenced by:\n${reverseLinks.map(fmtLink).join("\n")}`
			: "referenced by: (none)",
	].join("\n");
}

function commandGraph(root: string, args: string[]): string {
	const { values, positionals } = parseArgs({
		args,
		options: {
			direction: { type: "string" },
			depth: { type: "string" },
			edge: { type: "string" },
		},
		allowPositionals: true,
	});
	if (positionals.length !== 1) throw new CliError("spec graph needs exactly one root id.");
	const rootId = positionals[0] ?? "";
	if (values.direction === undefined || !sliceDirections.includes(values.direction))
		throw new CliError(`--direction must be one of: ${sliceDirections.join(", ")}.`);
	if (values.edge !== undefined && !linkKinds.includes(values.edge))
		throw new CliError(`--edge must be one of: ${linkKinds.join(", ")}.`);
	let depth: number | undefined;
	if (values.depth !== undefined) {
		depth = Number(values.depth);
		if (!Number.isInteger(depth) || depth <= 0)
			throw new CliError("--depth must be a positive integer.");
	}
	const graph = new SpecIndex(root).graph();
	if (!graph.nodes.has(rootId)) throw new CliError(`No spec with id "${rootId}".`);
	const slice: GraphSlice = graphSlice(graph, {
		root: rootId,
		direction: values.direction as (typeof SLICE_DIRECTIONS)[number],
		...(depth !== undefined ? { depth } : {}),
		...(values.edge !== undefined ? { edge: values.edge as (typeof linkKinds)[number] } : {}),
	});
	const nodeLines = slice.nodes.map(
		(n) => `  ${n.id} [${n.type}]${n.title ? ` — ${n.title}` : ""} (${n.path})`,
	);
	const edgeLines = slice.edges.map((e) => `  ${e.from} --${e.kind}--> ${e.to}`);
	return [
		`Slice of "${rootId}" (${values.direction}, depth ${depth ?? 1}):`,
		`nodes (${slice.nodes.length}):`,
		...nodeLines,
		`edges (${slice.edges.length}):`,
		...edgeLines,
		slice.missing.length ? `missing targets: ${slice.missing.join(", ")}` : "",
	]
		.filter(Boolean)
		.join("\n");
}

function commandCreate(root: string, args: string[]): string {
	const { values, positionals } = parseArgs({
		args,
		options: {
			id: { type: "string" },
			type: { type: "string" },
			title: { type: "string" },
			status: { type: "string" },
			parent: { type: "string" },
			"depends-on": { type: "string", multiple: true },
			references: { type: "string", multiple: true },
			implements: { type: "string", multiple: true },
			covers: { type: "string", multiple: true },
			tags: { type: "string", multiple: true },
		},
		allowPositionals: true,
	});
	if (positionals.length !== 1) throw new CliError("spec create needs exactly one path.");
	const path = positionals[0] ?? "";
	if (values.id === undefined) throw new CliError("spec create needs --id.");
	if (values.type === undefined || !specTypes.includes(values.type))
		throw new CliError(`--type must be one of: ${specTypes.join(", ")}.`);
	if (values.title === undefined) throw new CliError("spec create needs --title.");
	if (values.status !== undefined && !specStatuses.includes(values.status))
		throw new CliError(`--status must be one of: ${specStatuses.join(", ")}.`);

	const resolved = resolveSpecPath(root, path);
	if ("error" in resolved) throw new CliError(resolved.error);
	const { rel, abs } = resolved;
	const index = new SpecIndex(root);
	if (existsSync(abs)) throw new CliError(`File already exists: ${rel}`);
	if (index.graph().nodes.has(values.id))
		throw new CliError(`Spec id "${values.id}" is already in use.`);

	const fm: Frontmatter = { [FIELDS.id]: values.id, [FIELDS.type]: values.type };
	if (values.status !== undefined) fm[FIELDS.status] = values.status;
	fm[FIELDS.title] = values.title;
	if (values.parent !== undefined) fm[FIELDS.parent] = values.parent;
	const dependsOn = listValue(values["depends-on"], "depends-on");
	if (dependsOn.length) fm[FIELDS.dependsOn] = dependsOn;
	const references = listValue(values.references, "references");
	if (references.length) fm[FIELDS.references] = references;
	const implementsList = listValue(values.implements, "implements");
	if (implementsList.length) fm[FIELDS.implements] = implementsList;
	const covers = listValue(values.covers, "covers");
	if (covers.length) fm[FIELDS.covers] = covers;
	const tags = listValue(values.tags, "tags");
	if (tags.length) fm[FIELDS.tags] = tags;

	const content = `${serializeFrontmatter(fm)}\n${scaffoldBody(values.type)}`;
	if (!isSpec(parseFile(content).frontmatter))
		throw new CliError(
			`Refusing to write ${rel}: the frontmatter would not be a spec (id and type must be non-empty).`,
		);
	try {
		mkdirSync(dirname(abs), { recursive: true });
		writeFileSync(abs, content, { encoding: "utf8", flag: "wx" });
	} catch (err) {
		throw new CliError(`Failed to write ${rel}: ${(err as Error).message}`);
	}
	return `Created ${rel} (id: ${values.id}).`;
}

function commandUpdate(root: string, args: string[]): string {
	const { values, positionals } = parseArgs({
		args,
		options: {
			set: { type: "string", multiple: true },
			remove: { type: "string", multiple: true },
			"add-list": { type: "string", multiple: true },
			"remove-list": { type: "string", multiple: true },
		},
		allowPositionals: true,
	});
	if (positionals.length !== 1) throw new CliError("spec update needs exactly one spec id.");
	const id = positionals[0] ?? "";
	const index = new SpecIndex(root);
	const record = index.recordForId(id);
	if (!record) throw new CliError(`No spec with id "${id}".`);

	const set: Record<string, string> = {};
	for (const entry of values.set ?? []) {
		const at = entry.indexOf("=");
		if (at <= 0) throw new CliError(`--set needs KEY=VALUE, got: ${entry}`);
		const key = entry.slice(0, at);
		set[key] = entry.slice(at + 1);
	}
	const pairsOf = (entries: string[] | undefined): Record<string, string[]> => {
		const pairs: Record<string, string[]> = {};
		for (const entry of entries ?? []) {
			const at = entry.indexOf("=");
			if (at <= 0) throw new CliError(`Needs FIELD=VALUE, got: ${entry}`);
			const field = entry.slice(0, at);
			if (!(listFields as readonly string[]).includes(field))
				throw new CliError(`Unknown list field "${field}" (expected one of: ${listFields.join(", ")}).`);
			pairs[field] = [...(pairs[field] ?? []), ...csv(entry.slice(at + 1))];
		}
		return pairs;
	};
	const edit: FrontmatterEdit = {
		set,
		remove: values.remove,
		addList: pairsOf(values["add-list"]),
		removeList: pairsOf(values["remove-list"]),
	};
	const result = updateFrontmatterText(record.content, edit);
	if ("error" in result) throw new CliError(result.error);
	try {
		writeFileSync(record.abs, result.content, "utf8");
	} catch (err) {
		throw new CliError(`Failed to write ${record.rel}: ${(err as Error).message}`);
	}
	return `Updated frontmatter of ${record.rel} (id: ${id}).`;
}

function commandDelete(root: string, args: string[]): string {
	const { positionals } = parseArgs({ args, options: {}, allowPositionals: true });
	if (positionals.length !== 1) throw new CliError("spec delete needs exactly one spec id.");
	const id = positionals[0] ?? "";
	const index = new SpecIndex(root);
	const path = index.pathForId(id);
	if (!path) throw new CliError(`No spec with id "${id}".`);
	try {
		rmSync(index.absPath(path));
	} catch (err) {
		throw new CliError(`Failed to delete ${path}: ${(err as Error).message}`);
	}
	return `Deleted ${path} (id: ${id}).`;
}

function commandValidate(root: string): string {
	const report = validateGraph(new SpecIndex(root).graph());
	if (isValid(report)) return "Spec-graph is valid: no issues found.";
	const sections: string[] = [];
	if (report.duplicateIds.length)
		sections.push(
			`Duplicate ids (${report.duplicateIds.length}):\n${report.duplicateIds
				.map((d) => `  ${d.id}: ${d.paths.join(", ")}`)
				.join("\n")}`,
		);
	if (report.danglingLinks.length)
		sections.push(
			`Dangling links (${report.danglingLinks.length}):\n${report.danglingLinks
				.map((d) => `  ${d.from} (${d.fromPath}) --${d.kind}--> ${d.target} [missing]`)
				.join("\n")}`,
		);
	if (report.parentCycles.length)
		sections.push(
			`Parent cycles (${report.parentCycles.length}):\n${report.parentCycles
				.map((c) => `  ${c.ids.join(" -> ")} -> ${c.ids[0]}`)
				.join("\n")}`,
		);
	return sections.join("\n\n");
}

const USAGE = `Usage: node tools/spec.ts [--root DIR] <command> [options]

Commands:
  search <query>...          [--type T] [--tag T] [--parent ID] [--limit N]
  grep <pattern>             [--regex] [--case-sensitive] [--type T] [--tag T]
                             [--parent ID] [--depends-on ID] [--limit N] [--offset N]
  get <id>
  graph <root> --direction D [--depth N] [--edge E]   D: subtree|ancestors|neighbors
  create <path> --id ID --type T --title TITLE [--status S] [--parent ID]
         [--depends-on CSV] [--references CSV] [--implements CSV] [--covers CSV] [--tags CSV]
  update <id> [--set KEY=VALUE]... [--remove KEY]... [--add-list FIELD=CSV]... [--remove-list FIELD=CSV]...
  delete <id>
  validate

--root defaults to the current directory. Finished task-specs (status: done) are
skipped by search and grep unless filtered for type task-spec.`;

function main(argv: string[]): number {
	let root = process.cwd();
	if (argv[0] === "--root") {
		if (argv[1] === undefined || argv[1] === "") throw new CliError("--root needs a directory.");
		root = argv[1];
		argv = argv.slice(2);
	}
	const command = argv[0];
	const args = argv.slice(1);
	let output: string;
	switch (command) {
		case "search":
			output = commandSearch(root, args);
			break;
		case "grep":
			output = commandGrep(root, args);
			break;
		case "get":
			output = commandGet(root, args);
			break;
		case "graph":
			output = commandGraph(root, args);
			break;
		case "create":
			output = commandCreate(root, args);
			break;
		case "update":
			output = commandUpdate(root, args);
			break;
		case "delete":
			output = commandDelete(root, args);
			break;
		case "validate":
			if (args.length > 0) throw new CliError("spec validate takes no arguments.");
			output = commandValidate(root);
			break;
		case undefined:
		case "help":
			console.log(USAGE);
			return 0;
		default:
			throw new CliError(`Unknown command "${command}". Run without arguments for usage.`);
	}
	console.log(output);
	return 0;
}

try {
	process.exitCode = main(process.argv.slice(2));
} catch (err) {
	if (err instanceof CliError || (err instanceof Error && err.code === "ERR_PARSE_ARGS")) {
		console.error(`Error: ${err.message}`);
		process.exitCode = 1;
	} else {
		throw err;
	}
}
