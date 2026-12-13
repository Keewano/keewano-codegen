# Changelog

All notable changes to Keewano Codegen (`@keewano/codegen`). The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [1.2.0] - 2026-12-13

### Added

- `int` (signed 32-bit) and `float` (32-bit) custom event types, supported on
  every target.
- `EntityBatch` is now a reserved event name, beside `UserBatch`.
- Public documentation, published to <https://docs.keewano.com/sdks/keewano-codegen>.

### Changed

- **Node:** generated wrappers take `entityId: EntityId` instead of a user id,
  and the batch wrappers take the `EntityReporter` from `reportEntityBatch`.
  Requires a node-sdk that exports these.
- **Python:** server wrappers take `entity_id: EntityId` instead of
  `user_id: UserId`. Requires a Python SDK that exports `EntityId`.
- Releases are published as plain `X.Y.Z` versions (previously `X.Y.Z-N`).
