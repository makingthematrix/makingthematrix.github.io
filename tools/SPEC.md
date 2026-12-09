---
id: spec-graph-tools
type: module-design
title: Spec-graph tools (CLI)
status: active
parent: site-architecture
tags: [spec-graph]
---

## Responsibility

The agent-facing command line over the project's spec graph: `node tools/spec.ts <command>`
replaces the Pi extension tools the spec-graph workflow expects (`spec_search`, `spec_grep`,
`spec_get`, `spec_graph`, `spec_create`, `spec_update`, `spec_delete`, `spec_validate`). Each
subcommand keeps the original tool's parameters, output text, and error behavior so the
`.vibe/spec-graph` skill's instructions transfer as-is; prose is never edited.

## Boundary

- **Owns:** argument parsing, vocabulary checks, and result formatting for the eight subcommands.
- **Public surface:** `tools/spec.ts` (run with `node tools/spec.ts` from the repo root; `--root`
  overrides the project root). `npm run test:spec-graph` runs its tests.
- **Allowed deps:** `tools/core/` (via its barrel) and Node built-ins.
- **Forbidden:** editing spec prose; reaching into `tools/core/` leaf files from `spec.ts`.

## Provenance

`tools/core/` is a verbatim port of `~/thinkrail/packages/spec-graph/core` (pi-free: `yaml` +
Node built-ins; upstream invariants live in that package's `core/SPEC.md`). One local deviation:
the walker also ignores directories named `_work` — ThinkRail's `.thinkrail/context/_work/rev-*`
session copies otherwise shadow real specs as duplicate ids. Sync from upstream by copying the
`core/` files and re-applying that one line in `store.ts` (`IGNORED_DIRS`). The old Pi wrapper
files (`tools/{index,shared,grep,search,get,graph,create,update,delete,validate}.ts`,
`tools/tools.test.ts`) were removed when this CLI replaced them.

## Invariants

- Errors print `Error: <reason>` to stderr and exit 1; success prints the tool's text and exits 0.
- The repo's spec root is the cwd (`--root` for tests); the `yaml` dependency is the project's own.
- Tests (`tools/spec.test.ts`, `node --test`) run the CLI end-to-end against disposable
  temporary fixtures and never touch this repo's real specs.
- `spec grep` keeps the upstream paging contract: `--offset` is a zero-based match offset, and
  the result names the next offset only when more matches exist.
