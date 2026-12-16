# Versioning Rules Specification (1.1.0)

This document defines semantic versioning and compatibility rules
for registry packages and registry specifications.

## Normative Language

The key words MUST, MUST NOT, SHOULD, SHOULD NOT, and MAY
are to be interpreted as described in RFC 2119.

## Schema Version Lifecycle

This specification defines versioning and compatibility rules. It does not
define a JSON `schemaVersion` field.

| Version | Applies To | Status | Notes |
| --- | --- | --- | --- |
| `1.1.0` | spec document version | current | Snapshot README and one-time backfill exception |
| `1.0.0` | spec document version | supported | Initial release |

Tooling and processes that enforce versioning behavior SHOULD use the latest
supported spec document version in this table.

## Schema Lifecycle Policy

- `schemaVersion` values are metadata/manifest/index format versions and are
  independent from package release versions.
- Tooling MUST resolve supported schema versions from
  `specs/schema-versions.json`.
- New packages SHOULD use the `current` schema version for each schema family.
- Existing packages MAY continue using older schema versions when they remain
  in the `supported` set.
- Tooling SHOULD emit warnings for schema versions marked `deprecated`.
- Tooling MUST reject schema versions marked `eol`.

## Package Versioning

- Package versions MUST use semantic versioning: `MAJOR.MINOR.PATCH`.
- A package version value MUST be the bare semantic version string (for example
  `1.2.3`), not a Git tag name.
- Git tags MAY use a leading `v` as a repository convention (for example
  `v1.2.3`) when the underlying version value remains `1.2.3`.
- Pre-release and build metadata MUST NOT be used.
- Each released version MUST have a snapshot folder at
  `versions/<version>/` containing per-target deployment artifacts
  (`<version>-<target-id>.zip`), the source archive (`<version>-src.zip`),
  a `metadata.json` snapshot, `README.md` when the package had one at
  release, and source tree snapshots (`agents/` and `flows/` if present).

## Script-Gated Publication

- `versions/` content (snapshot folders and `manifest.json`) MUST be
  produced exclusively by the `package-build` script.
- Contributors and AI agents MUST NOT manually create or modify any file
  under `versions/`.
- The mandatory release pipeline is:
  `package:build` → `package:validate-artifacts`.
- The `package-build` script MUST run preflight validation equivalent to
  `package:validate` before building artifacts.
- Pipeline orchestration MUST be explicit (for example CI jobs or AI agents).
- Scripts MUST NOT invoke other pipeline scripts implicitly.
- Internal shared validation logic within `package-build` is permitted.

## Version Overwrite Policy

- By default, the `package-build` script MUST NOT overwrite an existing
  `versions/<version>/` snapshot. Attempting to do so without the
  `--force-rebuild` flag MUST produce an `ERR_VERSION_EXISTS` error.
- The `--force-rebuild` flag allows overwriting an existing snapshot
  ONLY on non-protected branches. On protected branches the flag MUST be
  rejected with `ERR_OVERWRITE_PROTECTED_BRANCH`.
- Protected branches are: `main`, `master`, and any branch matching
  `release/*`.
- When `--force-rebuild` succeeds, the existing snapshot is atomically
  replaced; `manifest.json` and `packages/index.json` are updated
  accordingly.

  ## CI Branch Detection Strategy

  In continuous integration (CI) environments, repository checkouts may be in
  a detached HEAD state (for pull requests and tag builds), where `git rev-parse
  --abbrev-ref HEAD` returns "HEAD" instead of the branch name.
  To prevent the protected-branch guard from being silently bypassed,
  the `package-build` script uses the following branch detection strategy:

  1. **Git-based detection**: Attempt to detect the branch using
     `git rev-parse --abbrev-ref HEAD`.
  1. **Environment variable fallback**: If git returns "HEAD", empty string, or
     throws an error, fall back to GitHub Actions environment variables:
     - `GITHUB_BASE_REF` (for pull requests): The target branch being merged into
       (used when available, as it is the more restrictive check).
     - `GITHUB_REF_NAME`: The current branch or tag name (used when
       `GITHUB_BASE_REF` is not set).
  1. **Fail-safe default**: If no detection method succeeds, the branch is
     treated as "HEAD" (see below).

  ### Protected Branch Designation

  The `package-build` script treats a branch as **protected** if it matches
  any of the following:
  - Literal branch names: `main`, `master`
  - Pattern: any branch matching `release/*`
  - Special cases: `HEAD` (fail-safe for unresolved detection) and empty string

  The fail-safe treatment of `HEAD` and empty string ensures that detection
  failures in CI environments do not accidentally allow `--force-rebuild` to
  overwrite versions on protected branches.

  ### Example: Pull Request Scenario

  In a pull request checkout:
  - Git detects "HEAD" (detached state)
  - `GITHUB_BASE_REF` = "main" (the target branch)
  - `GITHUB_REF_NAME` = "feature/my-feature" (the source branch)
  - Result: Branch is detected as "main" (the base branch), treated as protected
  - Outcome: `--force-rebuild` is rejected with `ERR_OVERWRITE_PROTECTED_BRANCH`

## Manifest and Metadata Consistency

- `manifest.json.latest` MUST equal the maximum semantic version in
  `manifest.json.versions[]`.
- `manifest.json.versions[].version` MUST be unique.
- `manifest.json.versions[].artifacts[]` MUST follow `manifest-schema.md`
  (per-target `<version>-<target-id>.zip` entries; no legacy `<version>.zip`).
- `manifest.json.versions[].srcArtifact` MUST equal `<version>-src.zip`
  where `<version>` matches the entry's own `version` field.
- `manifest.json.versions[].srcSha256` MUST match the source archive
  bytes exactly.
- When present, `manifest.json.versions[].instructionsArtifact` and
  `instructionsSha256` MUST follow `manifest-schema.md` and
  `chat-consumption.md`.
- Every `.agent.md` file inside each `versions/<version>/<version>-<target-id>.zip`
  deployment artifact MUST have frontmatter `version` equal to `<version>`.
- Every `.agent.md` file inside `versions/<version>/<version>-src.zip`
  MUST have frontmatter `version` equal to `<version>`.
- Every `.agent.md` file inside `versions/<version>/agents/`
  MUST have frontmatter `version` equal to `<version>`.
- Every `.agent.md` file inside `versions/<version>/flows/`, if present,
  MUST have frontmatter `version` equal to `<version>`.

## Root Working-Copy Version Consistency

- All root `.agent.md` files across `agents/` and `flows/` within a
  package MUST share one identical frontmatter `version` value.
- The shared root frontmatter `version` MUST be greater than or equal
  to `manifest.json.latest` (semantic version precedence).
- At the package state that publishes `versions/<version>/`, the shared
  root frontmatter `version` MUST equal `<version>`, and
  `manifest.json.latest` MUST equal `<version>`.

## Registry Index Update Rules

- When a new version is published (`versions/<version>/` is created and
  `manifest.json.latest` is updated), the corresponding entry in
  `packages/index.json` MUST be updated to reflect the new `latest`
  value and any changed summary fields.
- `packages/index.json` `updatedAt` MUST be updated whenever an entry
  changes.
- An index update MUST set `packages[].lastUpdatedAt` to the derived
  instant in `specs/index-schema.md`, or omit the field when that instant
  cannot be derived.
- See `specs/index-schema.md` for the full index schema and validation
  rules.

## Compatibility Policy

- PATCH increments MUST be backward-compatible bug fixes and clarifications.
- MINOR increments SHOULD be backward-compatible feature additions.
- MAJOR increments MAY include breaking changes.

## Registry distribution tags

Package release versions in this document are independent from registry Git
distribution tags (for example `v2.0.1`) that version the catalog snapshot
consumed via refs like `v2.x`. Catalog registry tags are published daily when
`packages/` has unreleased changes; package squash-merge titles classify intent
only. See `.github/CONTRIBUTING.md` for the commit-to-version mapping.

## Immutability Rules

- Published ZIP artifacts for a specific version MUST be immutable.
- Published source archives for a specific version MUST be immutable.
- Published version snapshot folders (`versions/<version>/`) MUST be
  immutable. No file inside a released version folder MUST be modified
  or removed after publication.
- `sha256` and `srcSha256` for a published version MUST NOT change.
- If artifact content changes, a new version MUST be published.

One-time exception: tooling MAY add `versions/<version>/README.md` by
extracting `README.md` from that version's `<version>-src.zip` when the
snapshot README is missing. This exception MUST NOT modify ZIP artifacts,
checksums, or any other snapshot file. After this one-time backfill,
tooling MUST regenerate package-root `detail.json` from the latest snapshot
so `readmeMarkdown` matches the backfilled latest README. Snapshot README
files are then immutable like other snapshot files. Tooling
MUST NOT copy package-root working-state `README.md` into an older
snapshot.

## Deprecation Rules

- Lifecycle semantics for `active`, `deprecated`, `archived`, and `yanked`
  statuses are defined in `specs/metadata-schema.md`.
- Deprecated versions SHOULD remain available for reproducibility.
- Deprecation status SHOULD be described in
  release notes or package documentation.
- Removal of a published version SHOULD be avoided
  except for legal or security reasons.

## Specification Versioning

- Spec files in `specs/` MUST include explicit version markers in titles
  using the exact syntax `(<MAJOR>.<MINOR>.<PATCH>)`.
- Breaking schema or format changes to specs SHOULD increment `MAJOR`
  and reset `MINOR` and `PATCH` to `0`.
- Backward-compatible additions to specs SHOULD increment `MINOR` and
  reset `PATCH` to `0`.
- Backward-compatible clarifications or bug fixes to specs SHOULD
  increment `PATCH`.
- Tooling SHOULD validate against declared spec versions.

## Examples

Valid progression:

- `1.0.0 -> 1.0.1` for a bug fix.
- `1.0.1 -> 1.1.0` for backward-compatible features.
- `1.1.0 -> 2.0.0` for a breaking format change.
