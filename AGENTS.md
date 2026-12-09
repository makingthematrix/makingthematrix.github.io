# makingthematrix.github.io

A personal webpage on [GitHub Pages](https://docs.github.com/en/pages), built with [Nuxt 4]https://nuxt.com/docs/4.x/getting-started/introduction and managed using [Mistral AI](https://mistral.ai/), [ThinkRail](https://thinkrail.ai/), and [Spec-Driven Development](https://arxiv.org/html/2602.00180v1). It contains a blog, a documentation site for [signals3](https://github.com/makingthematrix/signals3), and a couple other sub-pages.

## Read context proportionally

- Use `goal-and-requirements.md` for the product's goal, principles, capabilities, and non-goals.
- Use `architecture.md` for system topology, cross-module decisions, and repo-wide invariants.
- Read the owning `SPEC.md` when work is governed by or may alter a module boundary, contract,
  invariant, documented behavior, or architecture decision.
- Localized work does not require unrelated specs or a full repository map.

## Spec-graph CLI

The `spec_*` tools the spec-graph workflow names are local CLI subcommands here, not session tools.
From the repo root run `node tools/spec.ts <search|grep|get|graph|create|update|delete|validate> [...]`
(`--root DIR` to point elsewhere; `npm run test:spec-graph` tests it). Parameters and behavior:
[tools/SPEC.md](tools/SPEC.md).

## Module structure and boundaries

Clear, fractal module boundaries are a top-priority requirement:

- Every package and meaningful directory-level sub-module has a `SPEC.md` stating its responsibility,
  public surface, allowed dependencies, and forbidden reaches.
- Dependencies between sub-modules are described in the parent module's `SPEC.md`, not in sub-modules.
- A change that moves or blurs a boundary must be followed by an update to the right SPEC.md.

## Specs and comments

Specs are the durable home for intent, decisions, invariants, trade-offs, and post-mortems. Keep them
concise and avoid restating code or another spec. Comments are near-zero: lint/type directives and a
rare one-line hazard note are acceptable; rationale and narrative belong in the owning spec.

## Verification

Local tests use disposable fixtures and have no production access. Run affected tests, fix failures
caused by the requested change, and rerun them without asking for approval at each step.

## Stack

Nuxt 4


