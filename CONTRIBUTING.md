# Contributing to @keewano/codegen

How the generator is extended and how it is checked. None of this ships in
the published package - it is here for anyone working on the tool itself.

## Adding a language

Two halves, and only the first lives in this repository.

**The emitter (here).** One file (or folder) under `src/emitters/`, implementing
both members of `Emitter` - `emit({ events, built })`, which renders the file,
and `reporterNameFor(name)`, which says what identifier this target declares for
an event of that name. The second is what the collision guards compare, so a
target whose spelling is many-to-one is caught rather than silently merging two
events. Plus one entry in `src/emitters/registry.ts` and the new name in the
`EmitTarget` union. An emitter
receives the parsed events and the already-built set; it renders text and never
touches bytes or hashes. Record the expected file per target under
`conformance/*/expected/` and both the test suite and the determinism check
pick it up from the registry. Budget: about a day.

**The seam (in the SDK).** The SDK needs a way to receive the set and a bridge
the generated wrappers call:

- a `CustomEventSet` type with `version`, `eventCount` and `gzipData`,
  which are already identical across TypeScript, Kotlin and Python, plus
  the `events` list the TypeScript emitter writes beside them so a
  by-name bridge can resolve a name without decoding the map;
- a public `reportCustomEvent` bridge the wrappers forward to - by name in the
  TypeScript SDKs (`reportCustomEvent({ name, value })`), by wire id in the
  native Kotlin and Swift SDKs (`reportCustomEvent(id, value)`) - validating
  ranges the way the built-in reports do (uint32, ushort bounds, string
  truncation) so wrappers stay dumb;
- a way to hand the set to the SDK: an optional parameter on the SDK's init call
  (`Keewano.init({ apiKey, customEventSet })` in TypeScript), so the generated
  file lives in the customer's project and the SDK can ship as a package.

## Building & testing

```bash
npm ci
npm run lint && npm run format && npm run typecheck && npm run build && npm run test:cov
```

`src/` is arranged by feature, and the features form layers that only point
down; lint enforces the arrows, so a seam leak fails the build:

```
shared/     pure utilities (errors, errno, JSON reading)
events/     the event model and the definitions file on disk
set/        the frozen contract: map bytes -> gzip -> normalize -> FNV-1a
emitters/   one template per language, the registry, the manifest
watch/      the --watch loop, without knowing what a run is
cli/        argv, settings, usage, exit codes, run
```

Each feature keeps its own `types/` (the Args and result interfaces) and its
tests in `__tests__/` next to the units, with the fixtures the tests need under
`__tests__/helpers/`. Import order is also a lint rule (`npm run lint:fix`
applies it). Coverage thresholds are 95 / 90 / 95 / 95 (statements / branches /
functions / lines). CI runs format, lint, build and coverage through the shared
Node builder, and `npm run check:determinism` generates every recorded vector
twice and diffs the runs against each other and against the recorded bytes.

A few suites need a capability the platform may not have - creating a symbolic
link, two file names differing only in case, and permission bits that survive a
write - and they report as skipped where it is missing. The runner has all
three, and the probe fails the build under CI if it ever does not, so a skip is
a local convenience and never a way for a case to go unrun.

### The four checks CI cannot run

`check:surfaces` and `check:reserved` compare this package against the SDK
repositories; `check:native` compiles the recorded vectors in Docker, and
`check:wrappers` drives the Gradle and SPM wrappers there. The pipeline has
neither the checkouts nor a daemon, so none of the four runs there, and nothing
makes them run anywhere on its own:

```bash
npm run check:surfaces   # the SDK surfaces this package writes against
npm run check:reserved   # RESERVED_EVENT_NAMES against every public report* API
npm run check:native     # every recorded vector, compiled or executed
npm run check:wrappers   # the Gradle and SPM wrappers against a recorded vector
```

Run them when an emitter changes, when a surface file under
`conformance/__sdk-surfaces/` is edited, and before a release. The dates in
those files record when each was last compared by hand; a check whose checkout
is missing exits non-zero unless `KEEWANO_ALLOW_SKIP=1` says an unverified run
is wanted, and the verdict now names the checkout and revision it read, so a
clone that is simply behind cannot read as an upstream removal.

Moving them into a scheduled pipeline with the SDK repositories cloned is the
obvious next step and is not done here.

## Unpublished installation channels

The generator is published on npm only. These channels are built from this
repository but published nowhere.

### From pip - not published

**The PyPI package is not published.** `keewano-codegen` is not on PyPI, so
`pip install keewano-codegen` finds nothing; a Python project runs the tool with
`npx` like every other project.

The wheels are built here all the same: one per platform, each carrying the
[standalone executable](#without-node), so a project could install the tool with
no Node at all. Nothing is fetched afterwards and nothing is compiled,
and every command and flag is the same as the npm CLI.
[Python - the wheels](#python---the-wheels) builds them and installs one from a
checkout.

### From Gradle - not published

**The Gradle plugin is not published.** It is
not on the Gradle Plugin Portal, and the `com.keewano:keewano-codegen-binary`
artifact it resolves the executable from is not on Maven Central or any other
public Maven repository. An Android project installs the tool from npm
like every other project, and runs it as an ordinary build step.

The plugin source lives under `wrappers/gradle/` for anyone who wants to wire it
up from a checkout. Applied, it registers the generated directory as a Kotlin
source directory, so generation joins the build and nothing is committed;
`./gradlew keewanoGenerate` runs it explicitly (it also writes the asset the SDK
reads at launch), and `keewanoAdd`, `keewanoEdit` and `keewanoRemove` run the
commands:

```bash
./gradlew keewanoAdd --args="SearchPerformed --type string"
```

Wiring it up means an included build plus a local Maven repository holding the
executable, because neither half is published.
[`scripts/check-wrappers.sh`](https://github.com/Keewano/keewano-codegen/blob/main/scripts/check-wrappers.sh) does exactly that and is
the working example.

### From Swift Package Manager - not published

**The SPM package is not published.** There
is no `.package(url:)` to add: the manifest lives at `wrappers/spm/Package.swift`
rather than at the repository root, and its `binaryTarget` names a local
`artifacts/keewano-codegen.artifactbundle` rather than a URL and checksum, which
is what a remote SPM package would need. An iOS project installs the tool from
npm and runs it as a build phase.

From a checkout the package resolves by path, once the bundle it points at has
been built (`npm run build:binaries && npm run build:bundle` writes
`wrappers/spm/artifacts/`):

```swift
.package(path: "../keewano-codegen/wrappers/spm")

.target(name: "App", plugins: [.plugin(name: "KeewanoCodegen", package: "keewano-codegen")])
```

There is then no generate command at all - the build-tool plugin runs on every
`swift build` and writes into the build directory, so the generated Swift is not
something anybody commits. The commands stay explicit, because they write into
the package:

```bash
swift package --allow-writing-to-package-directory keewano-codegen add SearchPerformed --type string
```

### Without Node

There is an option to build a standalone executable for Linux (x64 and arm64), macOS
(Intel and Apple silicon) and Windows (x64).

**These are not attached to the GitHub releases.** They are kept as job artifacts. From a
checkout, `npm run build:binaries` writes them all into `binaries/`, and each
[wheel](#from-pip---not-published) carries exactly the executable for its platform.

However it was obtained, one runs exactly like the npm CLI - it needs no Node and
no `npm install`:

```
./keewano-codegen-macos-arm64 --input keewano.events.json --target swift --code Sources/App
```

This is what an SPM build-tool plugin or a CocoaPods script phase invokes, for
projects that would rather generate during the build than commit the generated
file. Every recorded vector goes through the executable for the platform the
pipeline builds on and is compared byte for byte; the cross-compiled builds for
the other platforms are not executed there, so treat that comparison as covering
the generator, not each individual executable.

## Programmatic use

```ts
import { emitGeneratedSource, parseEventDefinitions } from '@keewano/codegen';

const { events } = parseEventDefinitions({ inputFile: '/abs/keewano.events.json' });
const source = emitGeneratedSource({ events, target: 'web' });
```

`buildCustomEventSet(events)` is exported too, for a script that wants the
version and the compressed map on their own, and `run(argv)` is the CLI itself
and resolves to an exit code.

`parseEventDefinitions` returns the events in declaration order, each with the
id its position gives it, and that is what `buildCustomEventSet` is written for:
the order decides the bytes, so a reordered list would hash to a version the
backend reads as a different schema. Before hashing anything it checks that it
was handed an array of objects, that every name matches the schema and appears
once, that every type is one of the nine tags, and that the ids are inside the
range and ascend - and refuses the list otherwise.

`parseEventDefinitions` throws `ParseError` for rejected input and `IoError` for
a file it cannot read. `emitGeneratedSource` throws `EmitError` for a list it
would not render - one it was handed rather than parsed - and `ParseError` for
two names that reach one identifier on the target being emitted, which is the
caller's own naming to fix. `buildCustomEventSet` throws `ParseError` for
everything it refuses, including a value that is not a list of events at all.
All three classes are exported, along with `CustomEventType`,
`FIRST_CUSTOM_EVENT_ID`, and the argument and result types.

## The frozen contract

The event set's identity is a hash over bytes. Every SDK on every platform must
arrive at the same hash for the same events, or the backend sees two schemas
where there is one - so the pipeline below is implemented once, here, and never
reimplemented per language. Do not change any step without a backend-side
migration.

1. **Parse.** One file, validated against `schemas/keewano-events.schema.json`.
2. **Number the events.** The first entry is 2500, the next 2501, and so on;
   the file carries no id and the generator refuses one written into it. The
   last usable id is 65535, so a file holds at most 63036 events.
3. **Keep the declaration order.** It is the numbering, so the same file
   always yields the same bytes.
4. **Write the map**, one record per event, no header, no count prefix:

   ```
   [uint16 LE id][varint UTF-8 byte length][UTF-8 name][uint16 LE type]
   ```

   The varint is unsigned LEB128: seven bits per byte, low group first, high bit
   set on every byte but the last.

5. **Gzip** the map with pako at level 9 (the dependency is pinned).
6. **Normalize the gzip header**: bytes 4-7 (MTIME) and 8 (XFL) become `0`, byte
   9 (OS) becomes `0xFF`. Without this the same events would hash differently on
   a Windows laptop and a Linux CI box.
7. **Hash** the normalized bytes with FNV-1a 32-bit (offset basis `0x811C9DC5`,
   prime `0x01000193`). The result is the set's `version`, sent as
   `K-CustomEventHash` on the binary route and `customEventsHash` on the JSON
   route, and stamped on every batch.

**A file declaring no events is accepted, and it stamps `0`.** Zero entries
parse to zero events, which a project has whenever it wires the generator into
its build before declaring its first event. The seven steps above are skipped
for that case and the version is `0`, the value the wire protocol reserves for
"no custom-event schema": every SDK reads it and short-circuits the whole
custom-event path. Hashing the gzip of an empty map would give a confident
non-zero stamp instead, and an SDK receiving it would persist a blob describing
nothing, tag every batch with it, and hold each upload until the backend
registered it - so a project that had not declared an event yet would stop
reporting anything at all. A missing definitions file is a different case and
fails with an I/O error.

The result every emitter receives is `{ version, eventCount, gzipData }` plus the
event list. Binary SDKs upload `gzipData` and stamp `version`; JSON SDKs build
their registration body from the event list and carry each event's `dataType`
on the wire. Same run, same hash, both protocols.

`conformance/` holds recorded vectors - definitions files with the exact
expected output for every target and the expected version. The version stamps
are the cross-check against the SDKs: they were captured before this repository
existed, from the generator that ran inside the SDK and used its own encoder and
hash, so a stamp that still reproduces is proof this reimplementation agrees
with the original. The expected files are this package's own output, recorded
so a rendering change has to be deliberate.

They are frozen where it counts. `versions.json` is each set's identity for the
input it was recorded from: while that input stays as it is, the stamp is never
re-recorded, and a failing version means the code changed the contract, so the
code is what gets fixed. Editing a corpus is the other case - a different set of
events is a different identity by definition - and then the stamp is re-recorded
deliberately and cross-checked against a generator that already implements the
contract. The expected `.generated.ts` files are rendering snapshots: a
deliberate template change re-records them in the same commit, and the untouched
version stamps are the proof that only the rendering moved.

## Building the release artifacts

For working on the generator, not for using it - nothing here is needed to
install the tool or to generate a file. Every command is an npm script, so the
same line runs locally and in the pipeline.

Start from a checkout with the Node in [`.nvmrc`](https://github.com/Keewano/keewano-codegen/blob/main/.nvmrc) and a clean install:

```bash
npm ci
```

That is the whole toolchain for the npm package and the executables - the
compiler that produces them ships as a dev dependency. The other three artifacts
need a toolchain this repository cannot install for you, and each takes it from
the PATH or from a container, whichever is there:

| Artifact            | Command                  | Output                    | Also needs           |
| ------------------- | ------------------------ | ------------------------- | -------------------- |
| npm package         | `npm run build:prod`     | `dist/`, then `npm pack`  | nothing              |
| Standalone binaries | `npm run build:binaries` | `binaries/`               | network on first run |
| Python wheels       | `npm run build:wheels`   | `wheels/`                 | Python 3, or Docker  |
| SPM artifact bundle | `npm run build:bundle`   | `wrappers/spm/artifacts/` | nothing              |
| Gradle plugin       | `npm run check:plugin`   | `wrappers/gradle/build/`  | Gradle, or Docker    |

The npm package, the wheels and the artifact bundle all read their version from
`package.json`, the one place it is written down, so a release is that field plus
a build. The executables carry none: the compiler bakes in a path to a
`package.json` the downloader does not have, so a standalone build answers
`unknown` to `--version`.

### Node - the npm package

```bash
npm run clean
npm run build:prod
npm pack
```

`build:prod` is the release build ([`tsconfig.prod.json`](https://github.com/Keewano/keewano-codegen/blob/main/tsconfig.prod.json)):
source maps with inlined sources for debugging, no declaration maps. `npm run
build` is the development build and keeps both. Either writes `dist/`.

Clean first. `files` ships `dist/` wholesale, so a compiled file whose source has
since been deleted stays there and packs, and nothing about `npm pack` notices.

`npm pack` writes `keewano-codegen-<version>.tgz`. To install that tarball into
another project on this machine rather than reading the working tree:

```bash
npm run pack:local -- ../some-project
```

### Standalone binaries

```bash
npm run build
npm run build:binaries
```

Compiles [`bin/keewano-codegen.cjs`](https://github.com/Keewano/keewano-codegen/blob/main/bin/keewano-codegen.cjs) - the same entry
npm installs - into a dependency-free executable per platform, written to
`binaries/`:

| File                              | Platform             |
| --------------------------------- | -------------------- |
| `keewano-codegen-linux-x64`       | Linux, x64           |
| `keewano-codegen-linux-arm64`     | Linux, arm64         |
| `keewano-codegen-macos-arm64`     | macOS, Apple silicon |
| `keewano-codegen-macos-x64`       | macOS, Intel         |
| `keewano-codegen-windows-x64.exe` | Windows, x64         |

`dist/` has to exist first, which is what the `npm run build` above is for. All
five are produced from whichever machine runs the script, so one build covers
every platform - but the compiler fetches the runtimes for the other four from
the registry the first time, around 200 MB. A name fragment builds only the
targets that match, which is what a local run usually wants:

```bash
npm run build:binaries -- linux-x64
```

Build them on glibc, not musl: a musl host packs its own runtime into the
`linux-x64` executable, which then asks for a loader an ordinary distro does not
have and dies as "file not found" on a file that exists. The pipeline uses a
`bookworm` image for this reason.

### Python - the wheels

```bash
npm run build:binaries
npm run build:wheels
```

One wheel per platform in `wheels/`, each carrying that platform's executable and
nothing else. There is no source distribution on purpose: an sdist would promise
a build from source, and the generator is not Python.

| Executable packed                 | Wheel platform tag      |
| --------------------------------- | ----------------------- |
| `keewano-codegen-linux-x64`       | `manylinux2014_x86_64`  |
| `keewano-codegen-linux-arm64`     | `manylinux2014_aarch64` |
| `keewano-codegen-macos-arm64`     | `macosx_11_0_arm64`     |
| `keewano-codegen-macos-x64`       | `macosx_10_9_x86_64`    |
| `keewano-codegen-windows-x64.exe` | `win_amd64`             |

The script uses the `python` on the PATH if there is one and reaches for
`python:3.12-slim` in Docker if there is not, so the same line works on a laptop
without Python and inside a Python image. It also needs `node`, to read the
version out of `package.json`.

A wheel that packs cleanly can still carry a stale or wrong-platform binary and
install without complaint, so prove the one for this machine runs. Resolve it by
name rather than by glob - both manylinux wheels match one, and pip refuses the
whole command over the one that is not for this runner:

```bash
pip install --no-index --find-links wheels keewano-codegen
npm run check:wheel      # the installed command against the recorded vectors
npm run check:launcher   # the wrapper's own tests, including the recovery path
```

### SPM - the artifact bundle

```bash
npm run build:binaries
npm run build:bundle
```

Assembles `wrappers/spm/artifacts/keewano-codegen.artifactbundle`, which is what
the `binaryTarget` in [`wrappers/spm/Package.swift`](https://github.com/Keewano/keewano-codegen/blob/main/wrappers/spm/Package.swift)
resolves. Four variants, because SPM does not run on Windows:

| Executable packed             | SPM triple                  |
| ----------------------------- | --------------------------- |
| `keewano-codegen-macos-arm64` | `arm64-apple-macosx`        |
| `keewano-codegen-macos-x64`   | `x86_64-apple-macosx`       |
| `keewano-codegen-linux-x64`   | `x86_64-unknown-linux-gnu`  |
| `keewano-codegen-linux-arm64` | `aarch64-unknown-linux-gnu` |

No Swift toolchain is involved: a bundle is the executables plus a JSON manifest,
so this assembles on any machine. The bundle lands inside the package rather than
beside the repository because SPM refuses a binary target path that leaves the
package root. It is not published - see
[From Swift Package Manager](#from-swift-package-manager---not-published).

### Gradle - the plugin

```bash
npm run check:plugin
```

Builds the plugin under `wrappers/gradle/` and runs its unit tests, using the
`gradle` on the PATH or `gradle:8.10-jdk17` in Docker. A run that selects no
tests fails rather than reporting success.

To drive it the way a consumer would - applied to a project, generating against a
recorded vector - use the end-to-end check, which needs Docker:

```bash
npm run check:wrappers   # the Gradle and SPM wrappers, both
```

The plugin takes its version from `-PkeewanoVersion`, defaulting to the value in
[`wrappers/gradle/build.gradle.kts`](https://github.com/Keewano/keewano-codegen/blob/main/wrappers/gradle/build.gradle.kts). There is
no publish task wired, because it is not published - see
[From Gradle](#from-gradle---not-published).

### Everything the pipeline builds

```bash
npm run build:ci
```

`build:prod`, then `build:binaries`, then the four checks that guard what they
produced:

- `check:determinism` generates every recorded vector twice and diffs the runs
  against each other and against the recording.
- `check:classifiers` compares the Maven classifiers the Gradle plugin resolves
  against the targets `build-binaries.cjs` declares - nothing else connects the
  two, and a name that drifts is a 404 in a consumer's build.
- `check:tables` requires every declared platform to have its wheel row and its
  host row, and Windows to be absent from the artifact bundle.
- `check:glibc` compares the glibc each Linux executable actually needs against
  what its `manylinux` tag promises.

The determinism check drives the executable for this host as well as the CLI, so
it fails if `binaries/` is missing; `KEEWANO_ALLOW_SKIP=1` accepts an unverified
run when that is what you meant.
