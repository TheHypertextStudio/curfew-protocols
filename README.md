# Curfew protocols

The data formats shared by the [Curfew](https://thecurfew.app) apps and sync service.

JSON Schemas define every format. The TypeScript, Swift and Kotlin types are generated from them, so [Curfew for Mac](https://github.com/TheHypertextStudio/curfew), [Curfew for Android](https://github.com/TheHypertextStudio/curfew-android) and the sync service all read and write the same data. Use this package if you want to build something that talks to Curfew.

| Area                            | Schemas                                                               |
| ------------------------------- | --------------------------------------------------------------------- |
| Schedules, alarms and check-ins | `schedule`, `alarm`, `callback`, `checkpoint`                         |
| Work blocks                     | `work-block`, `work-block-provider`, `commitment`                     |
| Early unlocks and their reasons | `unlock`                                                              |
| Accounts, devices and sync      | `account`, `device`, `device-session`, `device-poll`, `sync`, `oauth` |
| Encrypted records and recovery  | `e2ee`                                                                |
| Remote control and MCP tools    | `remote-command`, `mcp-tools`, `mcp-app`, `pending-request`           |

## Status

The Curfew apps use version 0.2.0, and the latest protocol contract is 0.2.1. The formats can still change between releases until version 1.0. The [changelog](CHANGELOG.md) lists what changed in each one.

## Install

The npm and Maven packages are on GitHub Packages, which needs a GitHub token with `read:packages`, even for public packages.

### TypeScript

Add this to your `.npmrc`, then install:

```ini
@thehypertextstudio:registry=https://npm.pkg.github.com
```

```sh
pnpm add @thehypertextstudio/curfew-protocols@0.2.1
```

```ts
import type { DeviceDescriptor, RemoteLockCommand } from '@thehypertextstudio/curfew-protocols';
```

If you validate data with Ajv, register Curfew's custom keyword first. It checks alarm durations, which JSON Schema can't:

```ts
import Ajv from 'ajv';
import { addCurfewProtocolKeywords } from '@thehypertextstudio/curfew-protocols/validation';

const ajv = addCurfewProtocolKeywords(new Ajv({ strict: true }));
```

### Swift

Swift Package Manager reads this repository directly and needs no token:

```swift
.package(url: "https://github.com/TheHypertextStudio/curfew-protocols", exact: "0.2.1")
```

Version 0.2.1 doesn't have a Git tag yet, so that line won't resolve. Until it does, use the commit for version 0.2.0:

```swift
.package(url: "https://github.com/TheHypertextStudio/curfew-protocols", revision: "3732ddf176ea52d95ab0039d67d90efedb9c2c72")
```

```swift
import CurfewProtocols

let command = try RemoteLockCommand(json)
```

### Kotlin

Add `https://maven.pkg.github.com/TheHypertextStudio/curfew-protocols` as a Maven repository, with your GitHub username and token, then:

```kotlin
implementation("studio.hypertext.curfew:curfew-protocols:0.2.1")
```

```kotlin
import studio.hypertext.curfew.protocols.WakeCampaign
```

## Build

You need Python 3.14.

```sh
./run setup      # install the tools and dependencies
pnpm codegen     # regenerate the TypeScript, Swift and Kotlin types
./run check      # run the same checks as CI
```

[Development](docs/DEVELOPMENT.md) covers the tests for each language.

## Code

Edit the schemas, never the files in `generated`.

| Folder      | Contents                                  |
| ----------- | ----------------------------------------- |
| `schemas`   | The JSON Schemas that define every format |
| `codegen`   | The scripts that generate the types       |
| `generated` | The TypeScript, Swift and Kotlin types    |
| `tests`     | Tests for the schemas and each language   |

## Documentation

- [The contract](docs/contract.md): the rules a schema can't express, such as when a schedule change takes effect and how signed commands are checked
- [Development](docs/DEVELOPMENT.md)
- [Changelog](CHANGELOG.md)

## Contributing

Bug reports and pull requests are welcome. Start with the [contributing guide](https://github.com/TheHypertextStudio/.github/blob/main/CONTRIBUTING.md).

Report security problems [privately on GitHub](https://github.com/TheHypertextStudio/curfew-protocols/security/advisories/new).

## License

[MIT](LICENSE)
