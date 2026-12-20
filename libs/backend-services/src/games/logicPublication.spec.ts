import { afterEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { copyFile, mkdir, readFile, utimes, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { LibraryService } from './libraryService.js'
import { RedisCacheService } from '../cache/cacheService.js'
import { logicPublicationFixture } from './tests/logicPublicationFixture.js'

const cleanups: (() => Promise<unknown>)[] = []
afterEach(async () => {
    vi.restoreAllMocks()
    for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

async function fixture() {
    const fixture = await logicPublicationFixture()
    cleanups.push(fixture.close)
    await fixture.artifact('1.0.0')
    await fixture.artifact('1.1.0')
    await fixture.publish(fixture.manifest('1.0.0'))
    const options = {
        logicRoot: fixture.directory,
        manifestPath: fixture.manifestPath,
        useCache: false
    }
    return { ...fixture, options }
}

// A library whose activation of logic 1.1.0 waits until the gate opens.
async function gatedLibrary(f: Awaited<ReturnType<typeof fixture>>) {
    const gate = Promise.withResolvers<void>()
    const library = new LibraryService(RedisCacheService.prototype, {
        ...f.options,
        prepare: async (generation) => {
            if (generation.publication.logicVersion === '1.1.0') await gate.promise
        }
    })
    await library.getTitlesMap()
    return { library, gate }
}

const titleLoads = (log: MockInstance<typeof console.log>) =>
    log.mock.calls
        .map(([line]) =>
            typeof line === 'string' && line.startsWith('{') ? JSON.parse(line) : undefined
        )
        .filter((entry) => entry?.event === 'title_logic_load')

const version = (library: LibraryService, titleId: string) =>
    library.getGeneration(titleId)?.definition.info.metadata.version

describe('Collectible title generations', () => {
    it('pins in-flight work while new work sees the replacement, and releases retired references', async () => {
        const f = await fixture()
        const library = new LibraryService(RedisCacheService.prototype, f.options)
        await library.getTitlesMap()
        const scope = library.createScope()
        const original = library.runInScope(scope, () => library.getGeneration(f.titleId))
        await f.publish(f.manifest('1.1.0'))
        await library.refreshAndActivate()
        expect(version(library, f.titleId)).toBe('1.1.0')
        expect(library.runInScope(scope, () => library.getGeneration(f.titleId))).toBe(original)
        library.releaseScope(scope)
        expect(scope.generations.size).toBe(0)
        // Work that outlives its request sees the current generation and pins nothing.
        const late = library.runInScope(scope, () => library.getGeneration(f.titleId))
        expect(late?.definition.info.metadata.version).toBe('1.1.0')
        expect(scope.generations.size).toBe(0)
    })

    it('keeps serving the loaded titles until a queued activation completes', async () => {
        const f = await fixture()
        const { library, gate } = await gatedLibrary(f)
        await f.publish(f.manifest('1.1.0'))
        const manifest = await library.refreshManifest()
        expect(manifest.games[0].logicVersion).toBe('1.1.0')
        expect(version(library, f.titleId)).toBe('1.0.0')
        expect((await library.getServedManifest()).games[0].logicVersion).toBe('1.0.0')
        // Further refreshes neither block on nor repeat the pending activation.
        expect((await library.refreshManifest()).games[0].logicVersion).toBe('1.1.0')
        gate.resolve()
        await library.activation()
        expect(version(library, f.titleId)).toBe('1.1.0')
        expect((await library.getServedManifest()).games[0].logicVersion).toBe('1.1.0')
    })

    it('serves a new frontend version at once, while the titles trail an activation', async () => {
        const f = await fixture()
        const { library, gate } = await gatedLibrary(f)
        const frontendOnly = f.manifest('1.0.0')
        frontendOnly.frontend.version = '2.0.0'
        await f.publish(frontendOnly)
        await library.refreshManifest()
        expect((await library.getServedManifest()).frontend.version).toBe('2.0.0')
        const both = f.manifest('1.1.0')
        both.frontend.version = '3.0.0'
        await f.publish(both)
        await library.refreshManifest()
        const served = await library.getServedManifest()
        expect(served.frontend.version).toBe('3.0.0')
        expect(served.games[0].logicVersion).toBe('1.0.0')
        gate.resolve()
        await library.activation()
        expect((await library.getServedManifest()).games[0].logicVersion).toBe('1.1.0')
    })

    it('leaves the serving generation intact when preparation fails, and retries after a pause', async () => {
        const f = await fixture()
        let attempts = 0
        const library = new LibraryService(RedisCacheService.prototype, {
            ...f.options,
            prepare: async (generation) => {
                if (generation.publication.logicVersion !== '1.1.0') return
                attempts += 1
                throw new Error('Invalid validator')
            }
        })
        await library.getTitlesMap()
        const original = library.getGeneration(f.titleId)
        await f.publish(f.manifest('1.1.0'))
        await expect(library.refreshAndActivate()).rejects.toThrow('Invalid validator')
        expect(library.getGeneration(f.titleId)).toBe(original)
        expect((await library.getServedManifest()).games[0].logicVersion).toBe('1.0.0')
        await expect(library.refreshAndActivate()).rejects.toThrow('Invalid validator')
        expect(attempts).toBe(1)
        vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000)
        await expect(library.refreshAndActivate()).rejects.toThrow('Invalid validator')
        expect(attempts).toBe(2)
    })

    it('loads legacy ESM artifacts that have no factory', async () => {
        const f = await fixture()
        await f.artifact('0.9.0', 'esm')
        await f.publish(f.manifest('0.9.0'))
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const library = new LibraryService(RedisCacheService.prototype, f.options)
        expect((await library.getTitle(f.titleId))?.info.metadata.version).toBe('0.9.0')
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('no collectible factory'))
    })

    it('prefers a workspace bundle that is as fresh as the compiled sources, in local runs', async () => {
        const f = await fixture()
        const workspace = path.join(f.directory, 'synthetic')
        const bundle = path.join(workspace, 'bundle', 'index.cjs')
        const compiled = path.join(workspace, 'esm', 'index.js')
        await mkdir(path.dirname(bundle), { recursive: true })
        await mkdir(path.dirname(compiled), { recursive: true })
        await copyFile(path.join(await f.artifact('2.0.0'), 'index.cjs'), bundle)
        await copyFile(path.join(await f.artifact('2.0.1', 'esm'), 'index.js'), compiled)
        const local = { ...f.options, fallbackManifest: async () => f.manifest('2.0.0') }
        await f.publish(f.manifest('2.0.0'))
        const stamp = (file: string, seconds: number) =>
            utimes(file, new Date(seconds * 1000), new Date(seconds * 1000))
        await stamp(compiled, 1_000)
        await stamp(bundle, 2_000)
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const fromBundle = new LibraryService(RedisCacheService.prototype, local)
        expect((await fromBundle.getTitle(f.titleId))?.info.metadata.version).toBe('2.0.0')
        expect(warn).not.toHaveBeenCalled()
        await stamp(compiled, 3_000)
        await f.publish(f.manifest('2.0.1'))
        const fromSources = new LibraryService(RedisCacheService.prototype, local)
        expect((await fromSources.getTitle(f.titleId))?.info.metadata.version).toBe('2.0.1')
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('no collectible factory'))
        expect(await readFile(bundle, 'utf8')).toContain('2.0.0')
    })

    it('wraps the load of each changed title while the previous generation serves', async () => {
        const f = await fixture()
        const log = vi.spyOn(console, 'log').mockImplementation(() => {})
        const servingDuringLoads: (string | undefined)[] = []
        const library = new LibraryService(RedisCacheService.prototype, {
            ...f.options,
            whileLoadingTitle: (load) => {
                servingDuringLoads.push(version(library, f.titleId))
                return load()
            }
        })
        await library.getTitlesMap()
        await f.publish(f.manifest('1.1.0'))
        await library.refreshAndActivate()
        const uiOnly = f.manifest('1.1.0')
        uiOnly.games[0].uiVersion = '1.2.0'
        await f.publish(uiOnly)
        await library.refreshAndActivate()
        expect((await library.getServedManifest()).games[0].uiVersion).toBe('1.2.0')
        expect(servingDuringLoads).toEqual([undefined, '1.0.0'])
        expect(titleLoads(log).at(-1)).toEqual({
            severity: 'INFO',
            event: 'title_logic_load',
            message: `Title logic loaded: ${f.titleId} 1.1.0`,
            outcome: 'loaded',
            titleId: f.titleId,
            logicVersion: '1.1.0',
            locateMs: expect.any(Number),
            readMs: expect.any(Number),
            bytes: (
                await readFile(path.join(f.directory, 'synthetic', 'logic', '1.1.0', 'index.cjs'))
            ).byteLength,
            evaluateMs: expect.any(Number)
        })
    })

    it('logs the timings of a load that fails', async () => {
        const f = await fixture()
        const log = vi.spyOn(console, 'log').mockImplementation(() => {})
        vi.spyOn(console, 'error').mockImplementation(() => {})
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        const library = new LibraryService(RedisCacheService.prototype, f.options)
        await library.getTitlesMap()
        await f.publish(f.manifest('9.9.9'))
        await expect(library.refreshAndActivate()).rejects.toThrow()
        expect(titleLoads(log).at(-1)).toEqual({
            severity: 'WARNING',
            event: 'title_logic_load',
            message: `Title logic failed: ${f.titleId} 9.9.9`,
            outcome: 'failed',
            titleId: f.titleId,
            logicVersion: '9.9.9',
            locateMs: expect.any(Number),
            importMs: expect.any(Number)
        })
    })

    it('finishes the after-load hook, with the titles installed, before an activation that loaded one completes', async () => {
        const f = await fixture()
        const events: string[] = []
        const library = new LibraryService(RedisCacheService.prototype, {
            ...f.options,
            afterTitleLoads: async () => {
                await setImmediate()
                events.push(`hook ran serving ${version(library, f.titleId)}`)
            }
        })
        await library.getTitlesMap()
        events.push('started')
        await f.publish(f.manifest('1.1.0'))
        await library.refreshAndActivate()
        events.push('activated logic')
        const uiOnly = f.manifest('1.1.0')
        uiOnly.games[0].uiVersion = '1.2.0'
        await f.publish(uiOnly)
        await library.refreshAndActivate()
        events.push('activated UI only')
        expect(events).toEqual([
            'hook ran serving 1.0.0',
            'started',
            'hook ran serving 1.1.0',
            'activated logic',
            'activated UI only'
        ])
    })

    it('does not reconstruct unchanged title code for UI-only publications', async () => {
        const f = await fixture()
        const library = new LibraryService(RedisCacheService.prototype, f.options)
        const first = await library.getTitle(f.titleId)
        const next = f.manifest('1.0.0')
        next.games[0].uiVersion = '1.1.0'
        await f.publish(next)
        await library.refreshAndActivate()
        expect(await library.getTitle(f.titleId)).toBe(first)
        expect((await library.getServedManifest()).games[0].uiVersion).toBe('1.1.0')
    })
})

describe('Shared runtime caching and retirement', () => {
    const TB_V1 = '1111111111111111'
    const COMMON_V1 = '2222222222222222'
    const COMMON_V2 = '3333333333333333'

    async function writeSharedRuntime(root: string, name: string, hash: string, source: string) {
        const dir = path.join(root, '_runtimes', name, hash)
        await mkdir(dir, { recursive: true })
        await writeFile(path.join(dir, 'index.cjs'), source, 'utf8')
        await writeFile(path.join(dir, 'runtime.json'), JSON.stringify({ name, hash }), 'utf8')
    }

    async function writeRuntimeBackedTitle(
        root: string,
        packageId: string,
        gameId: string,
        versionStr: string,
        commonHash: string,
        typeboxHash: string
    ) {
        const dir = path.join(root, packageId, 'logic', versionStr)
        await mkdir(dir, { recursive: true })
        await writeFile(
            path.join(dir, 'runtimes.json'),
            JSON.stringify({
                runtimes: [
                    { name: 'typebox', hash: typeboxHash },
                    { name: 'common', hash: commonHash }
                ]
            }),
            'utf8'
        )
        const source = `
            const common = require('@tabletop/runtime/common/${commonHash}');
            exports.Definition = {
                info: {
                    id: ${JSON.stringify(gameId)},
                    metadata: {
                        name: ${JSON.stringify(gameId)},
                        designer: 'Test',
                        description: common.evalToken + '|' + common.tbTag,
                        year: '2026',
                        minPlayers: 2,
                        maxPlayers: 2,
                        defaultPlayerCount: 2,
                        version: ${JSON.stringify(versionStr)},
                        beta: false
                    }
                },
                runtime: { apiActions: {} }
            };
        `
        await writeFile(path.join(dir, 'index.cjs'), source, 'utf8')
    }

    it('shares evaluated runtimes across titles, resolves transitive subpaths, and prunes retired runtimes', async () => {
        const f = await fixture()
        await writeSharedRuntime(
            f.directory,
            'typebox',
            TB_V1,
            `
            const evalToken = 'tb-' + Math.random().toString(36).slice(2);
            exports.__tabletopRuntimeSubpaths = {
                '.': { evalToken },
                './value': { tag: () => evalToken + '/value' }
            };
            `
        )
        const commonSource = (label: string) => `
            const tb = require('@tabletop/runtime/typebox/${TB_V1}');
            const tbValue = require('@tabletop/runtime/typebox/${TB_V1}/value');
            exports.evalToken = '${label}-' + Math.random().toString(36).slice(2);
            exports.tbTag = tbValue.tag() + ':' + tb.evalToken;
        `
        await writeSharedRuntime(f.directory, 'common', COMMON_V1, commonSource('c1'))
        await writeSharedRuntime(f.directory, 'common', COMMON_V2, commonSource('c2'))

        await writeRuntimeBackedTitle(f.directory, 'alpha', 'alpha', '1.0.0', COMMON_V1, TB_V1)
        await writeRuntimeBackedTitle(f.directory, 'beta', 'beta', '1.0.0', COMMON_V1, TB_V1)
        await writeRuntimeBackedTitle(f.directory, 'gamma', 'gamma', '1.0.0', COMMON_V1, TB_V1)
        await writeRuntimeBackedTitle(f.directory, 'alpha', 'alpha', '2.0.0', COMMON_V2, TB_V1)
        await writeRuntimeBackedTitle(f.directory, 'beta', 'beta', '2.0.0', COMMON_V2, TB_V1)

        await f.publish({
            frontend: { version: '1.0.0' },
            games: [
                { gameId: 'alpha', packageId: 'alpha', logicVersion: '1.0.0', uiVersion: '1.0.0' },
                { gameId: 'beta', packageId: 'beta', logicVersion: '1.0.0', uiVersion: '1.0.0' }
            ]
        })

        const library = new LibraryService(RedisCacheService.prototype, f.options)
        const alpha1 = (await library.getTitle('alpha'))?.info.metadata.description ?? ''
        const beta1 = (await library.getTitle('beta'))?.info.metadata.description ?? ''
        const [commonV1Token, tbV1Tag] = alpha1.split('|')
        expect(alpha1).toBe(beta1)
        expect(tbV1Tag).toContain('/value:')

        await f.publish({
            frontend: { version: '1.0.0' },
            games: [
                { gameId: 'alpha', packageId: 'alpha', logicVersion: '2.0.0', uiVersion: '2.0.0' },
                { gameId: 'beta', packageId: 'beta', logicVersion: '1.0.0', uiVersion: '1.0.0' },
                { gameId: 'gamma', packageId: 'gamma', logicVersion: '1.0.0', uiVersion: '1.0.0' }
            ]
        })
        await library.refreshAndActivate()
        const gamma1 = (await library.getTitle('gamma'))?.info.metadata.description ?? ''
        expect(gamma1).toBe(alpha1)

        await f.publish({
            frontend: { version: '1.0.0' },
            games: [
                { gameId: 'alpha', packageId: 'alpha', logicVersion: '2.0.0', uiVersion: '2.0.0' },
                { gameId: 'beta', packageId: 'beta', logicVersion: '2.0.0', uiVersion: '2.0.0' }
            ]
        })
        await library.refreshAndActivate()

        await f.publish({
            frontend: { version: '1.0.0' },
            games: [
                { gameId: 'alpha', packageId: 'alpha', logicVersion: '1.0.0', uiVersion: '1.0.0' },
                { gameId: 'beta', packageId: 'beta', logicVersion: '2.0.0', uiVersion: '2.0.0' }
            ]
        })
        await library.refreshAndActivate()
        const [reloadedCommonToken, retainedTbTag] = (
            (await library.getTitle('alpha'))?.info.metadata.description ?? ''
        ).split('|')
        expect(reloadedCommonToken).not.toBe(commonV1Token)
        expect(retainedTbTag).toBe(tbV1Tag)
    })

    it('hands a title the exports of a shared runtime as plain values its interop does not wrap in getters', async () => {
        const f = await fixture()
        await writeSharedRuntime(
            f.directory,
            'typebox',
            TB_V1,
            `
            const IsObject = (value) => typeof value === 'object' && value !== null;
            Object.defineProperty(exports, 'IsObject', { get: () => IsObject, enumerable: true });
            `
        )
        const dir = path.join(f.directory, 'alpha', 'logic', '1.0.0')
        await mkdir(dir, { recursive: true })
        await writeFile(
            path.join(dir, 'runtimes.json'),
            JSON.stringify({ runtimes: [{ name: 'typebox', hash: TB_V1 }] }),
            'utf8'
        )
        await writeFile(
            path.join(dir, 'index.cjs'),
            `
            var __copyProps = (to, from, except, desc) => {
                for (const key of Object.getOwnPropertyNames(from)) {
                    if (!Object.prototype.hasOwnProperty.call(to, key) && key !== except)
                        Object.defineProperty(to, key, {
                            get: ((k) => from[k]).bind(null, key),
                            enumerable: !(desc = Object.getOwnPropertyDescriptor(from, key)) || desc.enumerable
                        });
                }
                return to;
            };
            var __toESM = (mod, isNodeMode, target) => (target = mod != null ? Object.create(Object.getPrototypeOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !Object.prototype.hasOwnProperty.call(mod, 'default') ? Object.defineProperty(target, 'default', { value: mod, enumerable: true }) : target, mod));
            const Type = __toESM(require('@tabletop/runtime/typebox/${TB_V1}'), 1);
            const accessors = Object.getOwnPropertyNames(Type).filter((key) => Object.getOwnPropertyDescriptor(Type, key).get);
            exports.Definition = {
                info: {
                    id: 'alpha',
                    metadata: {
                        name: 'alpha',
                        designer: 'Test',
                        description: JSON.stringify({ accessors, isObject: Type.IsObject({}) }),
                        year: '2026',
                        minPlayers: 2,
                        maxPlayers: 2,
                        defaultPlayerCount: 2,
                        version: '1.0.0',
                        beta: false
                    }
                },
                runtime: { apiActions: {} }
            };
            `,
            'utf8'
        )
        await f.publish({
            frontend: { version: '1.0.0' },
            games: [
                { gameId: 'alpha', packageId: 'alpha', logicVersion: '1.0.0', uiVersion: '1.0.0' }
            ]
        })

        const library = new LibraryService(RedisCacheService.prototype, f.options)
        const description = (await library.getTitle('alpha'))?.info.metadata.description ?? ''

        expect(JSON.parse(description)).toEqual({ accessors: [], isObject: true })
    })

    it('prunes newly loaded runtimes when a pending activation fails and rejects malformed manifests', async () => {
        const f = await fixture()
        await writeSharedRuntime(
            f.directory,
            'typebox',
            TB_V1,
            `exports.__tabletopRuntimeSubpaths = { '.': { evalToken: 'tb1' }, './value': { tag: () => 'v1' } };`
        )
        await writeSharedRuntime(
            f.directory,
            'common',
            COMMON_V1,
            `exports.evalToken = 'c1-' + Math.random().toString(36).slice(2); exports.tbTag = require('@tabletop/runtime/typebox/${TB_V1}/value').tag();`
        )
        await writeSharedRuntime(
            f.directory,
            'common',
            COMMON_V2,
            `exports.evalToken = 'c2-' + Math.random().toString(36).slice(2); exports.tbTag = require('@tabletop/runtime/typebox/${TB_V1}/value').tag();`
        )
        await writeRuntimeBackedTitle(f.directory, 'alpha', 'alpha', '1.0.0', COMMON_V1, TB_V1)
        await writeRuntimeBackedTitle(f.directory, 'alpha', 'alpha', '2.0.0', COMMON_V2, TB_V1)

        await f.publish({
            frontend: { version: '1.0.0' },
            games: [
                { gameId: 'alpha', packageId: 'alpha', logicVersion: '1.0.0', uiVersion: '1.0.0' }
            ]
        })

        let shouldFail = true
        let failedToken = ''
        const library = new LibraryService(RedisCacheService.prototype, {
            ...f.options,
            prepare: async (generation) => {
                if (generation.publication.logicVersion === '2.0.0' && shouldFail) {
                    failedToken = generation.definition.info.metadata.description
                    throw new Error('reject 2.0.0')
                }
            }
        })
        await library.getTitlesMap()

        await f.publish({
            frontend: { version: '1.0.0' },
            games: [
                { gameId: 'alpha', packageId: 'alpha', logicVersion: '2.0.0', uiVersion: '2.0.0' }
            ]
        })
        await expect(library.refreshAndActivate()).rejects.toThrow('reject 2.0.0')
        expect(failedToken).toMatch(/^c2-/)

        shouldFail = false
        vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000)
        await library.refreshAndActivate()
        const succeededToken = (await library.getTitle('alpha'))?.info.metadata.description ?? ''
        expect(succeededToken).toMatch(/^c2-/)
        expect(succeededToken).not.toBe(failedToken)

        await writeFile(
            path.join(f.directory, 'alpha', 'logic', '1.0.0', 'runtimes.json'),
            '{invalid json',
            'utf8'
        )
        await f.publish({
            frontend: { version: '1.0.0' },
            games: [
                { gameId: 'alpha', packageId: 'alpha', logicVersion: '1.0.0', uiVersion: '1.0.0' }
            ]
        })
        await expect(library.refreshAndActivate()).rejects.toThrow(/Invalid JSON/)
    })
})
