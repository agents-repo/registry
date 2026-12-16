import fs from 'node:fs';
import { ErrorCode, PackageError } from './errors';
import { readJsonFile, writeJsonFile } from './io/json';
import { getSchemaCurrentVersion } from './schema-versions';
import { ValidationUtils } from './validation-utils';
import {
  ESTIMATED_COST_MIN,
  ESTIMATED_COST_MAX,
  GITHUB_USER_OR_TEAM_SLUG_PATTERN,
  METADATA_FILENAME,
  SCHEMA_FAMILY_INDEX,
  VERSIONS_DIR,
} from './constants';
import { projectInstallTargetsForIndex, projectChatWebForIndex } from './compatibility';
import {
  buildAliasesFromPackages,
  buildPackagePath,
  listDiscoveredPackages,
  validateNamespaceEqualsOwner,
  type DiscoveredPackage,
  type PackageRef,
} from './namespace';
import { writePackageTree } from './tree-manager';
import type { ManifestArtifactEntry, ManifestVersionEntry, PackageIndex, PackageIndexEntry, PackageMetadata } from './types';
import { isStatus, isPackageCostBand, STATUS_VALUES, PACKAGE_COST_BANDS } from './types';
import path from 'node:path';

function requirePackageBand(value: unknown, packageId: string): 'minimal' | 'low' | 'moderate' | 'high' | 'critical' | 'mixed' {
  if (isPackageCostBand(value)) {
    return value;
  }
  throw new PackageError(
    ErrorCode.ERR_METADATA_INVALID,
    `metadata.json estimateOverallCost.band for package "${packageId}" must be one of "${PACKAGE_COST_BANDS.join('", "')}"`,
  );
}

function requireStatus(value: unknown, packageId: string): 'active' | 'deprecated' | 'archived' | 'yanked' {
  if (isStatus(value)) {
    return value;
  }
  throw new PackageError(
    ErrorCode.ERR_METADATA_INVALID,
    `metadata.json status for package "${packageId}" must be one of "${STATUS_VALUES.join('", "')}"`,
  );
}

function requireCategory(value: unknown, packageId: string): string {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value;
  }
  throw new PackageError(
    ErrorCode.ERR_METADATA_INVALID,
    `metadata.json category for package "${packageId}" must be a non-empty string`,
  );
}

function requireNonEmptyString(value: unknown, field: string, packageId: string): string {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value;
  }
  throw new PackageError(
    ErrorCode.ERR_METADATA_INVALID,
    `metadata.json ${field} for package "${packageId}" must be a non-empty string`,
  );
}

function requireOwner(value: unknown, packageId: string): string {
  const owner = requireNonEmptyString(value, 'owner', packageId);
  if (!GITHUB_USER_OR_TEAM_SLUG_PATTERN.test(owner)) {
    throw new PackageError(
      ErrorCode.ERR_METADATA_INVALID,
      `metadata.json owner for package "${packageId}" must be a GitHub owner or organization slug`,
    );
  }
  return owner;
}

function requireTags(value: unknown, packageId: string): string[] {
  if (!Array.isArray(value) || value.length < 1) {
    throw new PackageError(
      ErrorCode.ERR_METADATA_INVALID,
      `metadata.json tags for package "${packageId}" must be a non-empty array of strings`,
    );
  }

  const tags: string[] = [];
  for (const tag of value) {
    if (typeof tag !== 'string' || tag.trim().length === 0) {
      throw new PackageError(
        ErrorCode.ERR_METADATA_INVALID,
        `metadata.json tags for package "${packageId}" must contain only non-empty strings`,
      );
    }
    tags.push(tag);
  }

  return tags;
}

function projectQuickstart(value: unknown, packageId: string): { quickstart: string } | {} {
  if (value === undefined) {
    return {};
  }
  if (typeof value !== 'string' || value.trim().length === 0 || !ValidationUtils.isHttpsUrl(value)) {
    throw new PackageError(
      ErrorCode.ERR_METADATA_INVALID,
      `metadata.json quickstart for package "${packageId}" must be an HTTPS URL when provided`,
    );
  }
  return { quickstart: value };
}

function projectEstimatedCost(value: unknown, packageId: string): { estimatedCost: number } | {} {
  if (value === undefined) {
    return {};
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value) || value < ESTIMATED_COST_MIN || value > ESTIMATED_COST_MAX) {
    throw new PackageError(
      ErrorCode.ERR_METADATA_INVALID,
      `metadata.json estimateOverallCost.estimatedCost for package "${packageId}" must be an integer between 1 and 10 when provided`,
    );
  }
  return { estimatedCost: value };
}

function assertNoEntriesMissingOwner(index: PackageIndex): void {
  const hasEntryMissingOwner = index.packages.some(
    (entry) => typeof entry.owner !== 'string' || entry.owner.trim().length === 0,
  );

  if (hasEntryMissingOwner) {
    throw new PackageError(
      ErrorCode.ERR_METADATA_INVALID,
      'packages/index.json contains entries without required owner; run "npm run package:index:rebuild" before package updates',
    );
  }
}

function refreshAliases(
  index: PackageIndex,
  packagesDir: string,
  discovered?: DiscoveredPackage[],
): PackageRef[] {
  const packages = discovered ?? listDiscoveredPackages(packagesDir);
  index.aliases = buildAliasesFromPackages(packages);
  return packages.map((entry) => entry.ref);
}

export interface IndexVersionTimestamp {
  readonly version: string;
  readonly createdAt: string;
}

export interface IndexUpdateOptions {
  deferDerivedRefresh?: boolean;
  latestVersionEntry?: ManifestVersionEntry;
  snapshotUpdatedAt?: string;
  manifestVersions?: readonly IndexVersionTimestamp[];
}

function acceptRfc3339(value: unknown): string | undefined {
  if (typeof value === 'string' && ValidationUtils.isRfc3339(value)) {
    return value;
  }
  return undefined;
}

function newestRfc3339CreatedAt(versions: readonly IndexVersionTimestamp[]): string | undefined {
  let newest: string | undefined;
  for (const entry of versions) {
    const createdAt = acceptRfc3339(entry.createdAt);
    if (createdAt === undefined) {
      continue;
    }
    if (newest === undefined || Date.parse(createdAt) > Date.parse(newest)) {
      newest = createdAt;
    }
  }
  return newest;
}

function resolveVersionCreatedAt(
  manifestLatest: string,
  latestVersionEntry: ManifestVersionEntry | undefined,
  manifestVersions: readonly IndexVersionTimestamp[] | undefined,
): string | undefined {
  if (manifestVersions !== undefined) {
    const latestEntry = manifestVersions.find((entry) => entry.version === manifestLatest);
    if (latestEntry !== undefined) {
      const createdAt = acceptRfc3339(latestEntry.createdAt);
      if (createdAt !== undefined) {
        return createdAt;
      }
    }
    return newestRfc3339CreatedAt(manifestVersions);
  }

  if (latestVersionEntry !== undefined && latestVersionEntry.version === manifestLatest) {
    return acceptRfc3339(latestVersionEntry.createdAt);
  }

  return undefined;
}

export function deriveIndexLastUpdatedAt(input: {
  snapshotUpdatedAt: unknown;
  manifestLatest: string;
  latestVersionEntry?: ManifestVersionEntry;
  manifestVersions?: readonly IndexVersionTimestamp[];
}): string | undefined {
  const candidates: string[] = [];
  const snapshotUpdatedAt = acceptRfc3339(input.snapshotUpdatedAt);
  if (snapshotUpdatedAt !== undefined) {
    candidates.push(snapshotUpdatedAt);
  }

  const versionCreatedAt = resolveVersionCreatedAt(
    input.manifestLatest,
    input.latestVersionEntry,
    input.manifestVersions,
  );
  if (versionCreatedAt !== undefined) {
    candidates.push(versionCreatedAt);
  }

  if (candidates.length === 0) {
    return undefined;
  }

  return candidates.reduce((newest, candidate) => {
    return Date.parse(candidate) > Date.parse(newest) ? candidate : newest;
  }, candidates[0]);
}

export function readSnapshotUpdatedAt(packageDir: string, latest: string): string | undefined {
  const snapshotMetaPath = path.join(packageDir, VERSIONS_DIR, latest, METADATA_FILENAME);
  if (!fs.existsSync(snapshotMetaPath)) {
    return undefined;
  }

  const snapshotMeta = readJsonFile<{ updatedAt?: unknown }>(snapshotMetaPath);
  return typeof snapshotMeta.updatedAt === 'string' ? snapshotMeta.updatedAt : undefined;
}

export class IndexManager {
  private readonly indexPath: string;
  private readonly packagesDir: string;

  constructor(indexPath: string, packagesDir?: string) {
    this.indexPath = indexPath;
    this.packagesDir = packagesDir ?? path.dirname(indexPath);
  }

  update(
    ref: PackageRef,
    metadata: PackageMetadata,
    manifestLatest: string,
    artifacts: ManifestArtifactEntry[],
    options: IndexUpdateOptions = {},
  ): void {
    const { namespace, packageId, qualifiedId } = ref;
    const estimateOverallCost: unknown = metadata.estimateOverallCost;
    if (
      typeof estimateOverallCost !== 'object' ||
      estimateOverallCost === null ||
      Array.isArray(estimateOverallCost)
    ) {
      throw new PackageError(
        ErrorCode.ERR_METADATA_INVALID,
        `metadata.json estimateOverallCost for package "${qualifiedId}" must be an object`,
      );
    }

    const owner = requireOwner(metadata.owner, qualifiedId);
    validateNamespaceEqualsOwner(namespace, owner, qualifiedId);

    let index: PackageIndex;
    if (fs.existsSync(this.indexPath)) {
      index = readJsonFile<PackageIndex>(this.indexPath);
    } else {
      index = { schemaVersion: getSchemaCurrentVersion(SCHEMA_FAMILY_INDEX), updatedAt: '', packages: [] };
    }

    assertNoEntriesMissingOwner(index);

    index.schemaVersion = getSchemaCurrentVersion(SCHEMA_FAMILY_INDEX);

    const entry: PackageIndexEntry = {
      id: qualifiedId,
      namespace,
      package: packageId,
      path: buildPackagePath(namespace, packageId),
      name: requireNonEmptyString(metadata.name, 'name', qualifiedId),
      description: requireNonEmptyString(metadata.description, 'description', qualifiedId),
      owner,
      latest: manifestLatest,
      tags: requireTags(metadata.tags, qualifiedId),
      status: requireStatus(metadata.status, qualifiedId),
      category: requireCategory(metadata.category, qualifiedId),
      estimateOverallCost: {
        ...projectEstimatedCost(metadata.estimateOverallCost?.estimatedCost, qualifiedId),
        band: requirePackageBand(metadata.estimateOverallCost?.band, qualifiedId),
      },
      ...projectQuickstart(metadata.quickstart, qualifiedId),
      installTargets: projectInstallTargetsForIndex(metadata, artifacts),
    };

    if (
      options.latestVersionEntry !== undefined &&
      projectChatWebForIndex(metadata, options.latestVersionEntry)
    ) {
      entry.chatWeb = true;
    }

    const lastUpdatedAt = deriveIndexLastUpdatedAt({
      snapshotUpdatedAt: options.snapshotUpdatedAt,
      manifestLatest,
      latestVersionEntry: options.latestVersionEntry,
      manifestVersions: options.manifestVersions,
    });
    if (lastUpdatedAt !== undefined) {
      entry.lastUpdatedAt = lastUpdatedAt;
    }

    const existing = index.packages.findIndex((p) => p.id === qualifiedId);
    if (existing >= 0) {
      index.packages[existing] = entry;
    } else {
      index.packages.push(entry);
      index.packages.sort((a, b) => a.id.localeCompare(b.id));
    }

    index.updatedAt = new Date().toISOString();
    const packageRefs =
      options.deferDerivedRefresh !== true ? refreshAliases(index, this.packagesDir) : undefined;
    writeJsonFile(this.indexPath, index);
    if (packageRefs !== undefined) {
      writePackageTree(this.packagesDir, packageRefs);
    }
  }

  refreshDerivedState(discovered?: DiscoveredPackage[]): void {
    const index = readJsonFile<PackageIndex>(this.indexPath);
    const packageRefs = refreshAliases(index, this.packagesDir, discovered);
    writeJsonFile(this.indexPath, index);
    writePackageTree(this.packagesDir, packageRefs);
  }
}
