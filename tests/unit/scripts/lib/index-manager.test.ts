import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INSTALL_TARGET_IDS, SCHEMA_FAMILY_INDEX } from '../../../../scripts/lib/constants';
import { getSchemaCurrentVersion } from '../../../../scripts/lib/schema-versions';
import type {
  ManifestArtifactEntry,
  ManifestVersionEntry,
  PackageIndex,
  PackageMetadata,
  PackageRef,
} from '../../../../scripts/lib/types';
import { IndexManager } from '../../../../scripts/lib/index-manager';
import * as jsonIo from '../../../../scripts/lib/io/json';
import * as treeManager from '../../../../scripts/lib/tree-manager';

const DEFAULT_ARTIFACTS: ManifestArtifactEntry[] = [
  { target: 'github-copilot', file: '1.0.0-github-copilot.zip', sha256: 'a'.repeat(64) },
  { target: 'claude-code', file: '1.0.0-claude-code.zip', sha256: 'b'.repeat(64) },
  { target: 'cursor', file: '1.0.0-cursor.zip', sha256: 'c'.repeat(64) },
  { target: 'openai-codex', file: '1.0.0-openai-codex.zip', sha256: 'd'.repeat(64) },
];

const createdDirs: string[] = [];

function makeTempDir(): string {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'registry-index-test-'));
  createdDirs.push(tempDir);
  return tempDir;
}

function makeRef(packageId: string, namespace = 'agents-repo'): PackageRef {
  return { namespace, packageId, qualifiedId: `${namespace}/${packageId}` };
}

function makeMetadata(overrides?: Partial<PackageMetadata>): PackageMetadata {
  return {
    schemaVersion: '1.0.0',
    name: 'hello-agent',
    description: 'desc',
    owner: 'agents-repo',
    license: 'MIT',
    homepage: 'https://github.com/agents-repo/registry',
    repository: 'https://github.com/agents-repo/registry',
    tags: ['agent'],
    createdAt: '2026-05-22T00:00:00.000Z',
    updatedAt: '2026-05-22T00:00:00.000Z',
    version: '1.0.0',
    status: 'active',
    category: 'assistant',
    estimateOverallCost: {
      band: 'low',
      estimatedCost: 2,
    },
    ...overrides,
  };
}

function readIndex(indexPath: string): PackageIndex {
  return JSON.parse(fs.readFileSync(indexPath, 'utf-8')) as PackageIndex;
}

function makeVersion(version: string, createdAt: string): ManifestVersionEntry {
  return {
    version,
    srcArtifact: `${version}-src.zip`,
    srcSha256: 'e'.repeat(64),
    artifacts: DEFAULT_ARTIFACTS,
    createdAt,
  };
}

function writeFreshnessEntry(
  manager: IndexManager,
  indexPath: string,
  options: {
    rootUpdatedAt: string;
    snapshotUpdatedAt?: string;
    latest?: string;
    versions: ManifestVersionEntry[];
  },
): PackageIndex['packages'][number] | undefined {
  const latest = options.latest ?? '1.0.0';
  manager.update(
    makeRef('hello-agent'),
    makeMetadata({ updatedAt: options.rootUpdatedAt }),
    latest,
    DEFAULT_ARTIFACTS,
    {
      snapshotUpdatedAt: options.snapshotUpdatedAt,
      manifestVersions: options.versions,
      latestVersionEntry: options.versions.find((entry) => entry.version === latest),
    },
  );
  return readIndex(indexPath).packages.find((pkg) => pkg.id === 'agents-repo/hello-agent');
}

afterEach((): void => {
  for (const dir of createdDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('IndexManager', (): void => {
  it('writes and sorts package entries by id', (): void => {
    const tempDir = makeTempDir();
    const indexPath = path.join(tempDir, 'index.json');
    const manager = new IndexManager(indexPath, tempDir);

    manager.update(makeRef('zeta-package'), makeMetadata({ name: 'zeta-package' }), '1.0.0', DEFAULT_ARTIFACTS);
    manager.update(makeRef('alpha-package'), makeMetadata({ name: 'alpha-package' }), '1.0.0', DEFAULT_ARTIFACTS);

    const index = readIndex(indexPath);
    expect(index.packages.map((pkg) => pkg.id)).toEqual([
      'agents-repo/alpha-package',
      'agents-repo/zeta-package',
    ]);
    expect(index.packages[0].namespace).toBe('agents-repo');
    expect(index.packages[0].owner).toBe('agents-repo');
    expect(index.schemaVersion).toBe(getSchemaCurrentVersion(SCHEMA_FAMILY_INDEX));
  });

  it('normalizes an existing index schemaVersion to current on update', (): void => {
    const tempDir = makeTempDir();
    const indexPath = path.join(tempDir, 'index.json');
    const manager = new IndexManager(indexPath, tempDir);

    fs.writeFileSync(indexPath, JSON.stringify({ schemaVersion: '1.0.0', updatedAt: '', packages: [] }), 'utf-8');

    manager.update(makeRef('hello-agent'), makeMetadata(), '1.0.0', DEFAULT_ARTIFACTS);

    const index = readIndex(indexPath);
    expect(index.schemaVersion).toBe(getSchemaCurrentVersion(SCHEMA_FAMILY_INDEX));
  });

  it('throws when existing index has entries without owner', (): void => {
    const tempDir = makeTempDir();
    const indexPath = path.join(tempDir, 'index.json');
    const manager = new IndexManager(indexPath, tempDir);

    fs.writeFileSync(
      indexPath,
      JSON.stringify({
        schemaVersion: '1.0.0',
        updatedAt: '',
        packages: [
          {
            id: 'agents-repo/legacy-package',
            namespace: 'agents-repo',
            package: 'legacy-package',
            path: 'packages/agents-repo/legacy-package',
            name: 'legacy-package',
            description: 'legacy entry without owner',
            latest: '1.0.0',
            tags: ['agent'],
            status: 'active',
            category: 'assistant',
            estimateOverallCost: {
              band: 'low',
              estimatedCost: 2,
            },
          },
        ],
      }),
      'utf-8',
    );

    expect(() => {
      manager.update(makeRef('hello-agent'), makeMetadata(), '1.0.0', DEFAULT_ARTIFACTS);
    }).toThrow('package:index:rebuild');
  });

  it('writes installTargets projected from manifest artifacts', (): void => {
    const tempDir = makeTempDir();
    const indexPath = path.join(tempDir, 'index.json');
    const manager = new IndexManager(indexPath, tempDir);

    manager.update(makeRef('hello-agent'), makeMetadata(), '1.0.0', DEFAULT_ARTIFACTS);

    const entry = readIndex(indexPath).packages.find((pkg) => pkg.id === 'agents-repo/hello-agent');
    expect(entry?.installTargets).toHaveLength(INSTALL_TARGET_IDS.length);
    expect(entry?.installTargets?.map((target) => target.id)).toEqual(
      expect.arrayContaining([...INSTALL_TARGET_IDS]),
    );
    expect(entry?.installTargets?.every((target) => target.status === 'supported')).toBe(true);
  });

  it('throws when estimateOverallCost.band is invalid', (): void => {
    const tempDir = makeTempDir();
    const indexPath = path.join(tempDir, 'index.json');
    const manager = new IndexManager(indexPath, tempDir);

    const metadata = makeMetadata({
      estimateOverallCost: {
        band: 'invalid' as unknown as PackageMetadata['estimateOverallCost']['band'],
        estimatedCost: 2,
      },
    });

    expect(() => {
      manager.update(makeRef('hello-agent'), metadata, '1.0.0', DEFAULT_ARTIFACTS);
    }).toThrow('estimateOverallCost.band');
  });

  it('refreshes aliases and tree once from a pre-discovered package list', (): void => {
    const tempDir = makeTempDir();
    const indexPath = path.join(tempDir, 'index.json');
    const manager = new IndexManager(indexPath, tempDir);
    const alphaRef = makeRef('alpha-package');
    const betaRef = makeRef('beta-package');

    manager.update(alphaRef, makeMetadata({ name: 'alpha-package' }), '1.0.0', DEFAULT_ARTIFACTS, {
      deferDerivedRefresh: true,
    });
    manager.update(betaRef, makeMetadata({ name: 'beta-package' }), '1.0.0', DEFAULT_ARTIFACTS, {
      deferDerivedRefresh: true,
    });

    const discovered = [
      { ref: alphaRef, packageDir: path.join(tempDir, 'agents-repo', 'alpha-package'), namespaceDir: path.join(tempDir, 'agents-repo') },
      { ref: betaRef, packageDir: path.join(tempDir, 'agents-repo', 'beta-package'), namespaceDir: path.join(tempDir, 'agents-repo') },
    ];

    manager.refreshDerivedState(discovered);

    const index = readIndex(indexPath);
    expect(index.aliases).toEqual({
      'alpha-package': 'agents-repo/alpha-package',
      'beta-package': 'agents-repo/beta-package',
    });
  });

  it('does not write tree.json when index.json write fails', (): void => {
    const tempDir = makeTempDir();
    const indexPath = path.join(tempDir, 'index.json');
    const treePath = path.join(tempDir, 'tree.json');
    const manager = new IndexManager(indexPath, tempDir);

    manager.update(makeRef('alpha-package'), makeMetadata({ name: 'alpha-package' }), '1.0.0', DEFAULT_ARTIFACTS);
    const originalTree = fs.readFileSync(treePath, 'utf-8');
    const originalIndex = fs.readFileSync(indexPath, 'utf-8');

    const writeTreeSpy = vi.spyOn(treeManager, 'writePackageTree');
    const originalWriteJsonFile = jsonIo.writeJsonFile;
    vi.spyOn(jsonIo, 'writeJsonFile').mockImplementation((filePath: string, value: unknown): void => {
      if (filePath === indexPath) {
        throw new Error('disk full');
      }
      originalWriteJsonFile(filePath, value);
    });

    expect(() => {
      manager.update(makeRef('beta-package'), makeMetadata({ name: 'beta-package' }), '1.0.0', DEFAULT_ARTIFACTS);
    }).toThrow('disk full');

    expect(writeTreeSpy).not.toHaveBeenCalled();
    expect(fs.readFileSync(treePath, 'utf-8')).toBe(originalTree);
    expect(fs.readFileSync(indexPath, 'utf-8')).toBe(originalIndex);

    vi.restoreAllMocks();
  });

  it('projects chatWeb when latest manifest version includes instructions.json', (): void => {
    const tempDir = makeTempDir();
    const indexPath = path.join(tempDir, 'index.json');
    const manager = new IndexManager(indexPath, tempDir);
    const metadata = makeMetadata({
      compatibility: {
        targets: INSTALL_TARGET_IDS.map((id) => ({ id, status: 'supported' as const })),
        consumption: [{ id: 'chat-web', status: 'supported' }],
      },
    });

    manager.update(makeRef('chat-package'), metadata, '1.0.0', DEFAULT_ARTIFACTS, {
      latestVersionEntry: {
        version: '1.0.0',
        srcArtifact: '1.0.0-src.zip',
        srcSha256: 'a'.repeat(64),
        artifacts: DEFAULT_ARTIFACTS,
        createdAt: '2026-05-22T00:00:00.000Z',
        instructionsArtifact: 'instructions.json',
        instructionsSha256: 'b'.repeat(64),
      },
    });

    const index = readIndex(indexPath);
    const entry = index.packages.find((pkg) => pkg.id === 'agents-repo/chat-package');
    expect(entry?.chatWeb).toBe(true);
  });

  it('uses the newer of snapshot updatedAt and latest createdAt', (): void => {
    const tempDir = makeTempDir();
    const indexPath = path.join(tempDir, 'index.json');
    const manager = new IndexManager(indexPath, tempDir);
    const versions = [makeVersion('1.0.0', '2026-03-01T00:00:00.000Z')];

    const snapshotNewer = writeFreshnessEntry(manager, indexPath, {
      rootUpdatedAt: '2020-01-01T00:00:00.000Z',
      snapshotUpdatedAt: '2026-06-01T00:00:00.000Z',
      versions,
    });
    expect(snapshotNewer?.lastUpdatedAt).toBe('2026-06-01T00:00:00.000Z');

    const createdAtNewer = writeFreshnessEntry(manager, indexPath, {
      rootUpdatedAt: '2026-12-01T00:00:00.000Z',
      snapshotUpdatedAt: '2026-02-01T00:00:00.000Z',
      versions: [makeVersion('1.0.0', '2026-08-01T00:00:00.000Z')],
    });
    expect(createdAtNewer?.lastUpdatedAt).toBe('2026-08-01T00:00:00.000Z');
  });

  it('keeps the snapshot updatedAt string when the instants are equal', (): void => {
    const tempDir = makeTempDir();
    const indexPath = path.join(tempDir, 'index.json');
    const manager = new IndexManager(indexPath, tempDir);

    const entry = writeFreshnessEntry(manager, indexPath, {
      rootUpdatedAt: '2026-01-01T00:00:00.000Z',
      snapshotUpdatedAt: '2026-06-01T00:00:00.000Z',
      versions: [makeVersion('1.0.0', '2026-06-01T00:00:00Z')],
    });

    expect(entry?.lastUpdatedAt).toBe('2026-06-01T00:00:00.000Z');
  });

  it('ignores package-root updatedAt when it is newer than the snapshot', (): void => {
    const tempDir = makeTempDir();
    const indexPath = path.join(tempDir, 'index.json');
    const manager = new IndexManager(indexPath, tempDir);

    const entry = writeFreshnessEntry(manager, indexPath, {
      rootUpdatedAt: '2026-12-01T00:00:00.000Z',
      snapshotUpdatedAt: '2026-06-01T00:00:00.000Z',
      versions: [makeVersion('1.0.0', '2026-03-01T00:00:00.000Z')],
    });

    expect(entry?.lastUpdatedAt).toBe('2026-06-01T00:00:00.000Z');
  });

  it('falls back to the newest valid version createdAt when latest createdAt is invalid', (): void => {
    const tempDir = makeTempDir();
    const indexPath = path.join(tempDir, 'index.json');
    const manager = new IndexManager(indexPath, tempDir);

    const entry = writeFreshnessEntry(manager, indexPath, {
      rootUpdatedAt: '2026-12-01T00:00:00.000Z',
      snapshotUpdatedAt: 'not-a-timestamp',
      latest: '2.0.0',
      versions: [
        makeVersion('1.0.0', '2026-01-01T00:00:00.000Z'),
        makeVersion('2.0.0', 'not-a-timestamp'),
      ],
    });

    expect(entry?.lastUpdatedAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('omits lastUpdatedAt when neither instant can be derived', (): void => {
    const tempDir = makeTempDir();
    const indexPath = path.join(tempDir, 'index.json');
    const manager = new IndexManager(indexPath, tempDir);

    const entry = writeFreshnessEntry(manager, indexPath, {
      rootUpdatedAt: 'also-not-a-timestamp',
      snapshotUpdatedAt: 'not-a-timestamp',
      versions: [makeVersion('1.0.0', 'still-not-a-timestamp')],
    });

    expect(entry?.lastUpdatedAt).toBeUndefined();
    expect(entry && 'lastUpdatedAt' in entry).toBe(false);
  });
});
