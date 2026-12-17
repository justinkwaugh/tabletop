import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
    deployRuntimeBrotliScriptCommands,
    deployRuntimeCommand,
    deployRuntimeMarkerCommand,
    directoryPlaceholderSpecs
} from '../esm/lib/commands.js'
import { planRuntimeDeployCommands } from '../esm/lib/gamePublish.js'
import {
    MINIMUM_SHARED_RUNTIME_BACKEND_VERSION,
    assertBackendSupportsSharedRuntimes,
    assertPublishedRuntimesExist,
    parseRuntimesManifest,
    readRuntimesManifest
} from '../esm/lib/runtimes.js'
import { stageBundleRuntimes } from './stage-runtimes.mjs'

const HASH_A = '0123456789abcdef'
const HASH_B = 'fedcba9876543210'

const writeRuntimeDir = async (repoRoot, name, hash, files) => {
    const dir = path.join(repoRoot, '.runtimes', name, hash)
    await mkdir(dir, { recursive: true })
    await writeFile(
        path.join(dir, 'runtime.json'),
        JSON.stringify({ name, hash, dependencies: [] })
    )
    for (const file of files) {
        await writeFile(path.join(dir, file), file)
    }
    return dir
}

test('parseRuntimesManifest validates and deduplicates entries, and missing runtimes.json returns []', async () => {
    assert.deepEqual(
        parseRuntimesManifest(
            {
                runtimes: [
                    { name: 'typebox', hash: HASH_A },
                    { name: 'common', hash: HASH_B },
                    { name: 'typebox', hash: HASH_A }
                ]
            },
            'test'
        ),
        [
            { name: 'typebox', hash: HASH_A },
            { name: 'common', hash: HASH_B }
        ]
    )
    assert.throws(() =>
        parseRuntimesManifest({ runtimes: [{ name: 'bad/name', hash: HASH_A }] }, 'test')
    )
    assert.throws(() =>
        parseRuntimesManifest({ runtimes: [{ name: 'common', hash: 'short' }] }, 'test')
    )

    const dir = await mkdtemp(path.join(os.tmpdir(), 'deploy-runtimes-read-'))
    try {
        assert.deepEqual(await readRuntimesManifest(dir), [])
    } finally {
        await rm(dir, { recursive: true, force: true })
    }
})

test('runtime upload excludes runtime.json from rsync, Brotli-replaces only .js scripts, and writes runtime.json last', async () => {
    const repoRoot = await mkdtemp(path.join(os.tmpdir(), 'deploy-runtime-cmd-'))
    try {
        const runtime = { name: 'typebox', hash: HASH_A }
        const dir = await writeRuntimeDir(repoRoot, runtime.name, runtime.hash, [
            'index.cjs',
            'index.cjs.map',
            'index.js',
            'index.js.br',
            'index.js.map',
            'value.js',
            'value.js.br'
        ])
        const config = { gcsBucket: 'b' }

        const sync = deployRuntimeCommand(repoRoot, runtime, config)
        assert.deepEqual(sync.args, [
            'storage',
            'rsync',
            '--recursive',
            '--exclude=^runtime\\.json$',
            '--cache-control=public, max-age=31536000, immutable',
            dir,
            `gs://b/games/_runtimes/typebox/${HASH_A}`
        ])
        assert.deepEqual(
            directoryPlaceholderSpecs(repoRoot, sync).map((spec) => spec.args.at(-1)),
            [
                'gs://b/games/',
                'gs://b/games/_runtimes/',
                'gs://b/games/_runtimes/typebox/',
                `gs://b/games/_runtimes/typebox/${HASH_A}/`
            ]
        )

        const brotli = deployRuntimeBrotliScriptCommands(repoRoot, runtime, config)
        const flags = [
            'storage',
            'cp',
            '--content-encoding=br',
            '--content-type=text/javascript',
            '--cache-control=public, max-age=31536000, immutable'
        ]
        assert.deepEqual(
            brotli.map((spec) => spec.args),
            [
                [
                    ...flags,
                    path.join(dir, 'index.js.br'),
                    `gs://b/games/_runtimes/typebox/${HASH_A}/index.js`
                ],
                [
                    ...flags,
                    path.join(dir, 'value.js.br'),
                    `gs://b/games/_runtimes/typebox/${HASH_A}/value.js`
                ]
            ]
        )

        const marker = deployRuntimeMarkerCommand(repoRoot, runtime, config)
        assert.deepEqual(marker.args, [
            'storage',
            'cp',
            '--cache-control=public, max-age=31536000, immutable',
            path.join(dir, 'runtime.json'),
            `gs://b/games/_runtimes/typebox/${HASH_A}/runtime.json`
        ])
    } finally {
        await rm(repoRoot, { recursive: true, force: true })
    }
})

test('planRuntimeDeployCommands deduplicates across logic and UI, skips uploaded hashes, and orders marker last', async () => {
    const repoRoot = await mkdtemp(path.join(os.tmpdir(), 'deploy-runtime-plan-'))
    try {
        await writeRuntimeDir(repoRoot, 'typebox', HASH_A, ['index.cjs', 'index.js', 'index.js.br'])
        await writeRuntimeDir(repoRoot, 'common', HASH_B, ['index.cjs', 'index.js', 'index.js.br'])
        const logicBundle = path.join(repoRoot, 'games', 'a', 'bundle')
        const uiBundle = path.join(repoRoot, 'games', 'a-ui', 'bundle')
        await mkdir(logicBundle, { recursive: true })
        await mkdir(uiBundle, { recursive: true })
        const manifest = JSON.stringify({
            runtimes: [
                { name: 'typebox', hash: HASH_A },
                { name: 'common', hash: HASH_B }
            ]
        })
        await writeFile(path.join(logicBundle, 'runtimes.json'), manifest)
        await writeFile(path.join(uiBundle, 'runtimes.json'), manifest)

        const logs = []
        const specs = await planRuntimeDeployCommands(
            repoRoot,
            [logicBundle, uiBundle],
            { gcsBucket: 'b' },
            {
                log: (msg) => logs.push(msg),
                pathExists: async (url) =>
                    url === `gs://b/games/_runtimes/typebox/${HASH_A}/runtime.json`
            }
        )

        assert.deepEqual(
            specs.map((spec) => spec.label),
            [
                `deploy-runtime:common:${HASH_B}`,
                `deploy-runtime-brotli:common:${HASH_B}:index.js`,
                `deploy-runtime-marker:common:${HASH_B}`
            ]
        )
        assert.ok(logs.some((line) => line.includes(`typebox/${HASH_A}`)))
    } finally {
        await rm(repoRoot, { recursive: true, force: true })
    }
})

test('assertBackendSupportsSharedRuntimes rejects backends older than the minimum version', async () => {
    const config = { backendManifestUrl: 'https://example.test/manifest' }
    await assert.rejects(
        () =>
            assertBackendSupportsSharedRuntimes(config, async () => ({
                manifest: {
                    backend: { version: '2.40.0' },
                    frontend: { version: '1.0.0' },
                    games: []
                }
            })),
        new RegExp(MINIMUM_SHARED_RUNTIME_BACKEND_VERSION.replaceAll('.', '\\.'))
    )
    await assert.doesNotReject(() =>
        assertBackendSupportsSharedRuntimes(config, async () => ({
            manifest: {
                backend: { version: MINIMUM_SHARED_RUNTIME_BACKEND_VERSION },
                frontend: { version: '1.0.0' },
                games: []
            }
        }))
    )
})

test('assertPublishedRuntimesExist allows legacy bundles without runtimes.json and fails when a runtime is missing', async () => {
    const legacy = await assertPublishedRuntimesExist(
        'b',
        ['gs://b/games/a/logic/1.0.0/runtimes.json', 'gs://b/games/a/ui/1.0.0/runtimes.json'],
        'a logic 1.0.0 / ui 1.0.0',
        {
            pathExists: async () => false,
            readText: async () => {
                throw new Error('should not read missing manifest')
            }
        }
    )
    assert.deepEqual(legacy, [])

    const existing = new Set([
        'gs://b/games/a/logic/2.0.0/runtimes.json',
        `gs://b/games/_runtimes/typebox/${HASH_A}/runtime.json`,
        `gs://b/games/_runtimes/common/${HASH_B}/runtime.json`
    ])
    const manifestJson = JSON.stringify({
        runtimes: [
            { name: 'typebox', hash: HASH_A },
            { name: 'common', hash: HASH_B }
        ]
    })
    const verified = await assertPublishedRuntimesExist(
        'b',
        ['gs://b/games/a/logic/2.0.0/runtimes.json', 'gs://b/games/a/ui/2.0.0/runtimes.json'],
        'a logic 2.0.0 / ui 2.0.0',
        {
            pathExists: async (url) => existing.has(url),
            readText: async () => manifestJson
        }
    )
    assert.equal(verified.length, 2)

    existing.delete(`gs://b/games/_runtimes/common/${HASH_B}/runtime.json`)
    await assert.rejects(
        () =>
            assertPublishedRuntimesExist(
                'b',
                ['gs://b/games/a/logic/2.0.0/runtimes.json'],
                'a logic 2.0.0 / ui 2.0.0',
                {
                    pathExists: async (url) => existing.has(url),
                    readText: async () => manifestJson
                }
            ),
        new RegExp(`common/${HASH_B}.*not in the bucket`)
    )
})

test('stageBundleRuntimes copies referenced runtimes into staticRoot and is idempotent', async () => {
    const repoRoot = await mkdtemp(path.join(os.tmpdir(), 'stage-runtimes-'))
    try {
        await writeRuntimeDir(repoRoot, 'common', HASH_A, ['index.cjs', 'index.js'])
        const bundleDir = path.join(repoRoot, 'games', 'a-ui', 'bundle')
        const staticRoot = path.join(repoRoot, '.local-static')
        await mkdir(bundleDir, { recursive: true })
        await writeFile(
            path.join(bundleDir, 'runtimes.json'),
            JSON.stringify({ runtimes: [{ name: 'common', hash: HASH_A }] })
        )

        const first = await stageBundleRuntimes({ repoRoot, bundleDir, staticRoot })
        assert.equal(first.length, 1)
        const stagedFile = path.join(staticRoot, 'games', '_runtimes', 'common', HASH_A, 'index.js')
        assert.equal(await readFile(stagedFile, 'utf8'), 'index.js')

        const second = await stageBundleRuntimes({ repoRoot, bundleDir, staticRoot })
        assert.equal(second.length, 1)

        await writeFile(
            path.join(bundleDir, 'runtimes.json'),
            JSON.stringify({ runtimes: [{ name: 'common', hash: HASH_B }] })
        )
        await assert.rejects(
            () => stageBundleRuntimes({ repoRoot, bundleDir, staticRoot }),
            new RegExp(`common/${HASH_B}.*not found`)
        )
    } finally {
        await rm(repoRoot, { recursive: true, force: true })
    }
})
