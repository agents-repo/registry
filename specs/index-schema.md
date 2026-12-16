# Index Schema Specification (1.5.0)

This document defines the deterministic `index.json` format
for the registry-level package index.

## Normative Language

The key words MUST, MUST NOT, SHOULD, SHOULD NOT, and MAY
are to be interpreted as described in RFC 2119.

## Schema Version Lifecycle

`schemaVersion` identifies the index **format** version, not the package
release version and not the spec document version (`1.5.0`).

| Version | Applies To | Status | Notes |
| --- | --- | --- | --- |
| `1.5.0` | index schemaVersion | current | Adds optional `lastUpdatedAt` |
| `1.4.0` | index schemaVersion | supported | Adds optional `chatWeb` |
| `1.3.0` | index schemaVersion | supported | Adds `namespace`, `package`, `path`, `aliases`; qualified `id` |
| `1.2.0` | index schemaVersion | supported | Adds optional `installTargets` |
| `1.1.0` | index schemaVersion | supported | Adds required `owner` field |
| `1.0.0` | index schemaVersion | deprecated | Missing required `owner` field |

Tooling MUST reject index files whose `schemaVersion` is not in the table above
unless it explicitly supports a newer schema version.

Tooling MUST use `specs/schema-versions.json` as the machine-readable source of
truth for supported, deprecated, and end-of-life `schemaVersion` values.

Lifecycle enforcement:

- `schemaVersion` values marked `deprecated` SHOULD produce a warning.
- `schemaVersion` values marked `eol` MUST be rejected.
- New packages SHOULD use the current schema version.
- Existing packages MAY continue using older supported versions.

## Purpose

`packages/index.json` is the machine-readable entry point for consumers
(such as a webapp) to discover all packages in the registry without
needing to enumerate the `packages/` directory.

Latest-snapshot package detail MUST live at
`packages/<namespace>/<package-id>/detail.json`. `detail.json` MUST NOT
be copied into this index. The optional package entry field
`lastUpdatedAt` is one derived instant and is not a projection of
`detail.json`. See `specs/package-detail-schema.md`.

## File Location

- The index MUST be stored at `packages/index.json`.
- The index MUST be valid UTF-8 encoded JSON.

## Top-Level Schema

| Field | Type | Required | Constraints |
| --- | --- | --- | --- |
| `schemaVersion` | string | yes | MUST be a supported `index` schema version from `specs/schema-versions.json`; see [Schema Version Lifecycle](#schema-version-lifecycle) |
| `updatedAt` | string | yes | RFC 3339; MUST be updated when index changes |
| `aliases` | object | no (1.3.0+) | Map of leaf package-id → qualified id; see [Aliases](#aliases) |
| `packages` | array | yes | MAY be empty; one entry per package |

## Package Entry Schema

Each entry in `packages` MUST be an object with:

| Field | Type | Required | Constraints |
| --- | --- | --- | --- |
| `id` | string | yes | Qualified id: `namespace/package-id` |
| `namespace` | string | yes (1.3.0+) | Namespace directory segment |
| `package` | string | yes (1.3.0+) | Leaf package directory name |
| `path` | string | yes (1.3.0+) | Repo-relative path (e.g. `packages/agents-repo/hello-agent`) |
| `name` | string | yes | MUST match `metadata.json` `name` (leaf id) |
| `description` | string | yes | MUST match `metadata.json` `description` |
| `owner` | string | yes | MUST match `metadata.json` `owner` |
| `latest` | string | yes | MUST equal `manifest.json` `latest` |
| `tags` | array of string | yes | MUST match `metadata.json` `tags` |
| `status` | string | yes | MUST match `metadata.json` `status` enum |
| `category` | string | yes | MUST match package `metadata.json` |
| `estimateOverallCost` | object | yes | Includes required `band` |
| `quickstart` | string | no | HTTPS URL |
| `installTargets` | array | no | Projected install targets; see [Install Targets](#install-targets) |
| `chatWeb` | boolean | no | `true` when chat-web is enabled for latest; see `chat-consumption.md` |
| `lastUpdatedAt` | string | no | RFC 3339 instant; see [Last Updated](#last-updated) |

`estimateOverallCost` object schema:

| Field | Type | Required | Constraints |
| --- | --- | --- | --- |
| `band` | string | yes | MUST be `minimal`, `low`, `moderate`, `high`, `critical`, or `mixed` |
| `estimatedCost` | integer | no | Relative effort as an integer on a 1–10 scale (inclusive) |

When `band` is `mixed`, child agents or flows span multiple cost bands; see
`metadata-schema.md` `EstimateOverallCost` for alignment rules. When `band` is not
`mixed` and `estimatedCost` is present, `band` MUST match the integer per the
band ranges in `metadata-schema.md`.

## Aliases

When present (schema 1.3.0+), `aliases` MUST be an object mapping leaf package-id
to qualified id. Each key MUST be a leaf package-id; each value MUST be the
corresponding `packages[].id` qualified id. Aliases enable search and lookup by
leaf name without requiring consumers to parse qualified ids.

## Install Targets

When present, `installTargets` MUST be an array of objects:

| Field | Type | Required | Constraints |
| --- | --- | --- | --- |
| `id` | string | yes | Install target id per `install-targets.md` |
| `status` | string | yes | `supported` or `experimental` |

`installTargets` is projected at build time from `metadata.json`
`compatibility.targets` and the built manifest artifacts. `planned`
targets MUST NOT appear in the index.

## Chat Web

When present, `chatWeb` MUST be the boolean `true`. Tooling MUST omit the
field when the package does not publish chat-web instructions for
`latest` per `chat-consumption.md`.

## Last Updated

When present, `lastUpdatedAt` MUST be an RFC 3339 timestamp. It MUST equal
the newer of these two instants:

- a valid `updatedAt` from
  `packages/<namespace>/<package-id>/versions/<latest>/metadata.json`
- a valid `createdAt` of the latest published version in that package's
  `versions/manifest.json`

A timestamp is valid only when it is RFC 3339. When the latest version
entry's `createdAt` is missing or invalid, tooling MUST use the newest
valid `createdAt` among that manifest's version entries. When the two
instants are equal, tooling MUST keep the snapshot `updatedAt` string.
When neither instant can be derived, tooling MUST omit `lastUpdatedAt`.

Package-root `metadata.json` `updatedAt` MUST NOT be used for this field.
That file MAY contain unreleased edits. `lastUpdatedAt` is not a copy of
`detail.json`.

## Validation Rules

- `packages[].id` values MUST be unique within the index.
- `packages[].id` MUST satisfy
  `^[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*$` (1.3.0+).
- `packages[].namespace` and `packages[].package` MUST match the directory
  layout under `packages/<namespace>/<package>/`.
- `packages[].latest` MUST equal the `latest` field in the
  corresponding `packages/<namespace>/<package>/versions/manifest.json`.
- `packages[].name`, `packages[].description`, `packages[].owner`, and
  `packages[].tags` MUST reflect the current
  `packages/<namespace>/<package>/metadata.json` values.
- `packages[].status`, `packages[].category`, and
  `packages[].estimateOverallCost` MUST reflect the current
  `packages/<id>/metadata.json` values.
- `packages[].status` semantics MUST follow `specs/metadata-schema.md`
  Status Lifecycle Semantics.
- `packages[].status` value MUST be one of `active`, `deprecated`,
  `archived`, or `yanked`.
- `packages[].estimateOverallCost.estimatedCost`, when present, MUST be an
  integer in the range 1–10 inclusive.
- `packages[].quickstart`, when present, MUST reflect the current
  `packages/<id>/metadata.json` value.
- Package detail-only metadata (for example `customAttributes`) MUST NOT
  be copied into `packages/index.json`.
- `updatedAt` MUST be updated whenever a package entry is added,
  modified, or removed.
- The index MUST contain one entry for every package directory under
  `packages/<namespace>/<package-id>/` that contains a `metadata.json`.
- The index MUST NOT contain entries for package IDs that do not
  exist as directories under `packages/`.
- `packages` SHOULD be sorted in ascending alphabetical order by `id`.
- `packages[].lastUpdatedAt`, when present, MUST follow [Last Updated](#last-updated).
  Tooling MUST omit the field when that instant cannot be derived.

## Update Requirements

- When a new package is added to `packages/`, a corresponding entry
  MUST be added to `packages/index.json`.
- When a package publishes a new version, the corresponding entry's
  `latest` and any changed summary fields MUST be updated in
  `packages/index.json`.
- When a package is removed from `packages/`, its entry MUST be
  removed from `packages/index.json`.

## Canonical JSON Example

```json
{
    "schemaVersion": "1.5.0",
    "updatedAt": "2026-07-03T00:00:00Z",
    "aliases": {
        "hello-agent": "agents-repo/hello-agent"
    },
    "packages": [
        {
            "id": "agents-repo/hello-agent",
            "namespace": "agents-repo",
            "package": "hello-agent",
            "path": "packages/agents-repo/hello-agent",
            "name": "hello-agent",
            "description": "Multi-agent package for PR review automation.",
            "owner": "agents-repo",
            "latest": "1.1.0",
            "tags": ["productivity", "review", "automation"],
            "status": "active",
            "category": "automation",
            "estimateOverallCost": {
                "band": "mixed"
            },
            "quickstart": "https://github.com/agents-repo/hello-agent#quickstart",
            "lastUpdatedAt": "2026-07-03T12:00:00.000Z"
        }
    ]
}
```
