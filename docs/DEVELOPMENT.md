# Development

## Quickstart

Build and test a fresh clone with public tools only. The committed `.npmrc` routes only the `@thehypertextstudio` scope to GitHub Packages, and nothing this repository installs comes from that scope, so `pnpm install` reads only the public npm registry.

Install Python 3.11 or newer and, on macOS, Xcode. Then run, from the repository root:

```sh
./run setup
./run check
```

`./run setup` installs the pinned Studio toolchain (Node, pnpm, the JDK and the lint tools) and this repository's dependencies. `./run check` runs the same checks as CI for the TypeScript, Swift and Kotlin components. To run one language at a time, use `pnpm typecheck`, `pnpm test`, `swift test` or `pnpm test:kotlin`.

`pnpm test` checks the schemas and that the generated code is deterministic. `swift test` and `pnpm test:kotlin` run the generated Swift and Kotlin decoder tests against the shared golden vectors in `tests/vectors/`.

After changing a schema, run `pnpm codegen` and commit the regenerated files under `generated/`. Every schema change also needs a version bump and a changelog entry, as described in [`AGENTS.md`](../AGENTS.md).
