import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { rolldown } from 'rolldown'
import {
    evaluateLogicFactory,
    resolveRuntimeExport
} from '@tabletop/common/node/collectible-factory'
import { asciiOutput, collectibleLogic } from './logic-factory.js'
import {
    ensureSharedRuntimes,
    runtimeOutputPaths,
    sharedRuntimesPlugin
} from './shared-runtimes.js'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

test('runtimeOutputPaths rewrites shared runtime specifiers to relative _runtimes paths', () => {
    const gamePaths = runtimeOutputPaths('from-bundle')
    assert.equal(
        gamePaths('@tabletop/runtime/common/0123456789abcdef'),
        '../../../_runtimes/common/0123456789abcdef/index.js'
    )
    assert.equal(
        gamePaths('@tabletop/runtime/typebox/fedcba9876543210/value'),
        '../../../_runtimes/typebox/fedcba9876543210/value.js'
    )
    assert.equal(gamePaths('./local.js'), './local.js')

    const runtimePaths = runtimeOutputPaths('from-runtime')
    assert.equal(
        runtimePaths('@tabletop/runtime/typebox/fedcba9876543210'),
        '../../typebox/fedcba9876543210/index.js'
    )
    assert.equal(
        runtimePaths('@tabletop/runtime/typebox/fedcba9876543210/compile'),
        '../../typebox/fedcba9876543210/compile.js'
    )
})

test('sharedRuntimesPlugin externalizes typebox and common, emits runtimes.json, and evaluates via runtime loader', async () => {
    const tempDir = await mkdtemp(path.join(tmpdir(), 'shared-runtimes-test-'))
    const runtimesDir = path.join(tempDir, 'runtimes')
    const bundleDir = path.join(tempDir, 'bundle')
    try {
        const runtimes = await ensureSharedRuntimes(repoRoot, {
            runtimesDir,
            include18xx: false
        })
        assert.match(runtimes.typebox.hash, /^[0-9a-f]{16}$/)
        assert.match(runtimes.common.hash, /^[0-9a-f]{16}$/)

        const entry = path.join(tempDir, 'entry.js')
        await writeFile(
            entry,
            `import { Type } from 'typebox';
             import { Check } from 'typebox/value';
             import { GameCategory } from '@tabletop/common';
             const Schema = Type.Object({ count: Type.Number() });
             export const Definition = {
                 category: GameCategory.Standard,
                 valid: Check(Schema, { count: 3 }),
                 invalid: Check(Schema, { count: 'nope' })
             };`,
            'utf8'
        )

        const cjsBuild = await rolldown({
            input: entry,
            platform: 'node',
            logLevel: 'silent',
            plugins: [
                sharedRuntimesPlugin({
                    repoRoot,
                    runtimesDir,
                    include18xx: false,
                    emitManifestForFormat: 'cjs'
                }),
                collectibleLogic()
            ]
        })
        try {
            await cjsBuild.write({
                dir: bundleDir,
                entryFileNames: 'index.cjs',
                format: 'cjs',
                codeSplitting: false,
                ...asciiOutput
            })
        } finally {
            await cjsBuild.close()
        }

        const esmBuild = await rolldown({
            input: entry,
            platform: 'browser',
            logLevel: 'silent',
            plugins: [
                sharedRuntimesPlugin({
                    repoRoot,
                    runtimesDir,
                    include18xx: false
                })
            ]
        })
        try {
            await esmBuild.write({
                dir: bundleDir,
                entryFileNames: 'index.js',
                format: 'es',
                codeSplitting: false,
                paths: runtimeOutputPaths('from-bundle')
            })
        } finally {
            await esmBuild.close()
        }

        const manifest = JSON.parse(await readFile(path.join(bundleDir, 'runtimes.json'), 'utf8'))
        assert.deepEqual(manifest, {
            runtimes: [
                { name: 'typebox', hash: runtimes.typebox.hash },
                { name: 'common', hash: runtimes.common.hash }
            ]
        })

        const esmSource = await readFile(path.join(bundleDir, 'index.js'), 'utf8')
        assert.match(
            esmSource,
            new RegExp(`\\.\\./\\.\\./\\.\\./_runtimes/typebox/${runtimes.typebox.hash}/index\\.js`)
        )
        assert.match(
            esmSource,
            new RegExp(`\\.\\./\\.\\./\\.\\./_runtimes/typebox/${runtimes.typebox.hash}/value\\.js`)
        )
        assert.match(
            esmSource,
            new RegExp(`\\.\\./\\.\\./\\.\\./_runtimes/common/${runtimes.common.hash}/index\\.js`)
        )

        const loadedRuntimes = new Map()
        const loadRuntime = (ref) => {
            const key = `${ref.name}/${ref.hash}`
            let exports = loadedRuntimes.get(key)
            if (!exports) {
                const file = path.join(runtimesDir, ref.name, ref.hash, 'index.cjs')
                const source = readFileSync(file, 'utf8')
                exports = evaluateLogicFactory(source, file, { resolveRuntime: loadRuntime })
                loadedRuntimes.set(key, exports)
            }
            return resolveRuntimeExport(exports, ref.subpath)
        }

        const cjsFile = path.join(bundleDir, 'index.cjs')
        const cjsSource = await readFile(cjsFile, 'utf8')
        const evaluated = evaluateLogicFactory(cjsSource, cjsFile, { resolveRuntime: loadRuntime })
        assert.equal(evaluated.Definition.valid, true)
        assert.equal(evaluated.Definition.invalid, false)
        assert.equal(typeof evaluated.Definition.category, 'string')
        assert.deepEqual([...loadedRuntimes.keys()].sort(), [
            `common/${runtimes.common.hash}`,
            `typebox/${runtimes.typebox.hash}`
        ])
    } finally {
        await rm(tempDir, { recursive: true, force: true })
    }
})
