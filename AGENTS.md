# AGENTS.md — curfew-protocols

This repo is the versioned wire-format contract between the Curfew macOS app and the Curfew Sync coordinator. The discipline is narrow because the scope is narrow.

## Repo topology

- **`curfew`** — Swift macOS app, license-issuer Worker, landing. Consumes this package via SPM.
- **`curfew-sync`** — Cloudflare Worker coordinator. Consumes this package via npm.
- **`curfew-protocols`** (this repo) — JSON Schemas + emitted TypeScript, Swift, and Kotlin/JVM types.

## Non-negotiable rules

1. **JSON Schemas in `schemas/` are the source of truth.** Never hand-edit anything under `generated/`. If a generated file is wrong, fix the schema or the codegen, never the output.
2. **Every schema change is a four-step changeset:**
   - Edit the schema.
   - Run `pnpm codegen` and commit the regenerated TypeScript, Swift, Kotlin, and native golden-test outputs under `generated/`.
   - Run `pnpm test` (contract tests roundtrip every schema through both codegens; failure means the codegens disagree about a field shape).
   - Bump `package.json` to the next unused `0.0.x` version and add an entry to `CHANGELOG.md`. All supported releases stay in `0.0.x`; compatibility changes still require explicit coordinated consumer migration notes. Preserve accidentally published historical tags/packages rather than rewriting them.
     All four happen in the same PR.
3. **Release through the shared Studio pipeline.** A merge to `main` builds a candidate that holds the packed npm package and the staged Kotlin Maven publication. Promoting that candidate with `./run release promote` publishes both to GitHub Packages. This repository has no release workflow or publish script of its own; see `docs/standard.md` in `TheHypertextStudio/release-engineering`.
4. **No business logic in this repo.** No tool implementations, no request handlers — only shapes. If a change feels like adding logic, it belongs in the consumer repo.
5. **Generated outputs are committed.** Consumers (the Swift app, the TS Worker) must be able to depend on this package without running `pnpm codegen` themselves. `pnpm test` verifies the committed outputs match a fresh regeneration.

## Standard commands

```sh
./run setup      # install the standard toolchain and dependencies
./run check      # the same checks CI runs for every component
pnpm codegen     # regenerate TS + Swift + Kotlin outputs and native golden tests
pnpm test        # vitest contract tests
pnpm typecheck   # tsc --noEmit, then compile the emitted .d.ts as a consumer would
pnpm test:kotlin # generated Kotlin/JVM compile and shared-vector tests
```

## Change classification

| Change                               | Version bump        | Required actions                                  |
| ------------------------------------ | ------------------- | ------------------------------------------------- |
| New tool added to `mcp-tools.json`   | Next unused `0.0.x` | Regen, test, changelog                            |
| New optional field on existing shape | Next unused `0.0.x` | Regen, test, changelog                            |
| New required field on existing shape | Next unused `0.0.x` | Regen, test, changelog + consumer migration notes |
| Field rename / type change           | Next unused `0.0.x` | Regen, test, changelog + consumer migration notes |
| Description-only edit                | Patch               | Regen, test, changelog                            |

## Commit scopes

- `protocols` — schemas, generated language bindings, release automation, and package documentation.

## Verification before completion

- `pnpm codegen` produces zero diff against committed `generated/` (i.e. you remembered to commit the regen).
- `pnpm test` green.
- `pnpm typecheck` clean. It also compiles the emitted `.d.ts` with lib checking on, which catches duplicate identifiers inside the bundle.
- `CHANGELOG.md` has an entry under the new version.
- `package.json` version bumped.
- Swift consumers (`swift build` against this package's `Package.swift`) succeed.
- Kotlin consumers (`pnpm test:kotlin`) compile and pass the shared vector corpus.

## Pull requests

A pull request exists to give other developers understanding. Write every description from
[the Studio's template](https://github.com/TheHypertextStudio/.github/blob/main/.github/pull_request_template.md),
which never appears in a clone, and match its depth to the size of the change.

## Worktree preparation

Run `./run setup` for a fresh worktree. It installs the pinned Studio toolchain and this repository's dependencies.
