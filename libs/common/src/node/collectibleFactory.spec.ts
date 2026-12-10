import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
    evaluateLogicFactory,
    formatRuntimeSpecifier,
    parseRuntimeSpecifier,
    parseRuntimesManifest,
    readRuntimesManifest,
    resolveRuntimeExport,
    RUNTIMES_MANIFEST_FILENAME,
    RUNTIME_SUBPATHS_KEY
} from './collectibleFactory.js'

describe('collectibleFactory runtime resolution', () => {
    it('parses and formats versioned runtime specifiers', () => {
        const root = parseRuntimeSpecifier('@tabletop/runtime/common/0123456789abcdef')
        expect(root).toEqual({ name: 'common', hash: '0123456789abcdef' })
        expect(formatRuntimeSpecifier(root!)).toBe('@tabletop/runtime/common/0123456789abcdef')

        const sub = parseRuntimeSpecifier('@tabletop/runtime/typebox/fedcba9876543210/value')
        expect(sub).toEqual({ name: 'typebox', hash: 'fedcba9876543210', subpath: 'value' })
        expect(formatRuntimeSpecifier(sub!)).toBe(
            '@tabletop/runtime/typebox/fedcba9876543210/value'
        )

        expect(parseRuntimeSpecifier('typebox')).toBeUndefined()
        expect(parseRuntimeSpecifier('@tabletop/runtime/common/not-hex')).toBeUndefined()
        expect(
            parseRuntimeSpecifier('@tabletop/runtime/common/0123456789abcdef/../x')
        ).toBeUndefined()
        expect(
            parseRuntimeSpecifier('@tabletop/runtime/common/0123456789abcdef/a/b')
        ).toBeUndefined()
    })

    it('resolves root and subpath exports from a shared runtime', () => {
        const plain = { answer: 42 }
        expect(resolveRuntimeExport(plain)).toBe(plain)
        expect(() => resolveRuntimeExport(plain, 'value')).toThrow(/does not export subpath/)

        const multi = {
            [RUNTIME_SUBPATHS_KEY]: {
                '.': { Type: 'root' },
                './value': { Check: 'value' }
            }
        }
        expect(resolveRuntimeExport(multi)).toEqual({ Type: 'root' })
        expect(resolveRuntimeExport(multi, 'value')).toEqual({ Check: 'value' })
        expect(() => resolveRuntimeExport(multi, 'missing')).toThrow(/does not export subpath/)
    })

    it('delegates @tabletop/runtime imports to resolveRuntime and rejects unbundled packages', () => {
        const factory = `
            const common = require('@tabletop/runtime/common/0123456789abcdef');
            const tbValue = require('@tabletop/runtime/typebox/fedcba9876543210/value');
            exports.result = common.greet + ':' + tbValue.ok;
        `
        const loaded = evaluateLogicFactory(factory, '/virtual/index.cjs', {
            resolveRuntime: (ref) => {
                if (ref.name === 'common') return { greet: 'hi' }
                if (ref.name === 'typebox' && ref.subpath === 'value') return { ok: true }
                throw new Error('unexpected')
            }
        })
        expect(loaded).toEqual({ result: 'hi:true' })

        expect(() => evaluateLogicFactory(factory, '/virtual/index.cjs')).toThrow(
            /unbundled dependency/
        )
        expect(() =>
            evaluateLogicFactory(`require('lodash');`, '/virtual/index.cjs', {
                resolveRuntime: () => ({})
            })
        ).toThrow(/unbundled dependency: lodash/)
    })

    it('parses and reads runtimes.json strictly while allowing missing manifests', async () => {
        const hashA = '0123456789abcdef'
        const hashB = 'fedcba9876543210'
        expect(
            parseRuntimesManifest(
                {
                    runtimes: [
                        { name: 'typebox', hash: hashA },
                        { name: 'common', hash: hashB },
                        { name: 'typebox', hash: hashA }
                    ]
                },
                'test'
            )
        ).toEqual([
            { name: 'typebox', hash: hashA },
            { name: 'common', hash: hashB }
        ])
        expect(() =>
            parseRuntimesManifest({ runtimes: [{ name: 'bad/name', hash: hashA }] }, 'test')
        ).toThrow(/Invalid shared runtime entry/)
        expect(() =>
            parseRuntimesManifest({ runtimes: [{ name: 'common', hash: 'short' }] }, 'test')
        ).toThrow(/Invalid shared runtime entry/)

        const dir = await mkdtemp(path.join(tmpdir(), 'runtimes-manifest-'))
        try {
            expect(await readRuntimesManifest(dir)).toEqual([])
            await writeFile(path.join(dir, RUNTIMES_MANIFEST_FILENAME), '{bad json', 'utf8')
            await expect(readRuntimesManifest(dir)).rejects.toThrow(/Invalid JSON/)
            await writeFile(
                path.join(dir, RUNTIMES_MANIFEST_FILENAME),
                JSON.stringify({ runtimes: [{ name: 'common', hash: hashA }] }),
                'utf8'
            )
            expect(await readRuntimesManifest(dir)).toEqual([{ name: 'common', hash: hashA }])
        } finally {
            await rm(dir, { recursive: true, force: true })
        }
    })
})
