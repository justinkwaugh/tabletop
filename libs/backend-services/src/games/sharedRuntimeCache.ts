import { access, readFile } from 'node:fs/promises'
import {
    RUNTIME_FACTORY_FILENAME,
    evaluateLogicFactory,
    readRuntimesManifest,
    resolveRuntimeExport,
    sharedRuntimeKey,
    sharedRuntimePath,
    type RuntimeReference,
    type SharedRuntimeRef
} from '@tabletop/common/node/collectible-factory'

export type PreloadedRuntimeSource = {
    filename: string
    source: string
}

export type PreloadedRuntimeSources = ReadonlyMap<string, PreloadedRuntimeSource>

type LoadedRuntime = {
    exports: unknown
    dependencies: Set<string>
}

export type SharedRuntimeCacheOptions = {
    publishedRuntimesRoot: string
    localRuntimesRoot?: string
}

export class SharedRuntimeCache {
    private readonly publishedRuntimesRoot: string
    private readonly localRuntimesRoot?: string
    private readonly loaded = new Map<string, LoadedRuntime>()
    private readonly owners = new WeakMap<object, ReadonlySet<string>>()
    private readonly presentedExports = new WeakMap<object, object>()

    constructor(options: SharedRuntimeCacheOptions) {
        this.publishedRuntimesRoot = options.publishedRuntimesRoot
        this.localRuntimesRoot = options.localRuntimesRoot
    }

    async preloadForBundle(bundleDir: string): Promise<PreloadedRuntimeSources> {
        const declared = await readRuntimesManifest(bundleDir)
        const preloaded = new Map<string, PreloadedRuntimeSource>()
        for (const ref of declared) {
            const key = sharedRuntimeKey(ref)
            if (this.loaded.has(key) || preloaded.has(key)) continue
            const filename = await this.locate(ref)
            const source = await readFile(filename, 'utf8')
            preloaded.set(key, { filename, source })
        }
        return preloaded
    }

    createResolver(
        preloaded: PreloadedRuntimeSources,
        usedKeys: Set<string>
    ): (ref: RuntimeReference) => unknown {
        return (ref) => {
            usedKeys.add(sharedRuntimeKey(ref))
            const runtime = this.evaluate(ref, preloaded)
            return this.present(resolveRuntimeExport(runtime.exports, ref.subpath))
        }
    }

    recordOwnership(owner: object, keys: ReadonlySet<string>): void {
        if (keys.size > 0) this.owners.set(owner, keys)
    }

    transferOwnership(from: object, to: object): void {
        const existing = this.owners.get(from)
        if (existing) this.owners.set(to, existing)
    }

    prune(activeOwners: Iterable<object>): void {
        const active = new Set<string>()
        const mark = (key: string) => {
            if (active.has(key)) return
            active.add(key)
            const runtime = this.loaded.get(key)
            if (!runtime) return
            for (const dep of runtime.dependencies) {
                mark(dep)
            }
        }
        for (const owner of activeOwners) {
            const keys = this.owners.get(owner)
            if (!keys) continue
            for (const key of keys) {
                mark(key)
            }
        }
        for (const key of this.loaded.keys()) {
            if (!active.has(key)) this.loaded.delete(key)
        }
    }

    private evaluate(ref: SharedRuntimeRef, preloaded: PreloadedRuntimeSources): LoadedRuntime {
        const key = sharedRuntimeKey(ref)
        const existing = this.loaded.get(key)
        if (existing) return existing

        const prepared = preloaded.get(key)
        if (!prepared) {
            throw new Error(
                `Shared runtime ${key} was required without being declared in runtimes.json`
            )
        }

        const dependencies = new Set<string>()
        const exports = evaluateLogicFactory(prepared.source, prepared.filename, {
            resolveRuntime: (dep) => {
                dependencies.add(sharedRuntimeKey(dep))
                const loadedDep = this.evaluate(dep, preloaded)
                return this.present(resolveRuntimeExport(loadedDep.exports, dep.subpath))
            }
        })
        const runtime: LoadedRuntime = { exports, dependencies }
        this.loaded.set(key, runtime)
        return runtime
    }

    // Rolldown's CommonJS interop copies each own property of a required module into a bound
    // getter, which V8 does not inline, so every call into a shared runtime would pay for two getter
    // calls. Exports held as values on the prototype leave it nothing to copy and read as plain data.
    private present(exports: unknown): unknown {
        if (typeof exports !== 'object' || exports === null) return exports
        const existing = this.presentedExports.get(exports)
        if (existing) return existing
        const values = Object.fromEntries(
            Object.getOwnPropertyNames(exports).map((key) => [key, Reflect.get(exports, key)])
        )
        const presented: object = Object.create(Object.freeze(values))
        this.presentedExports.set(exports, presented)
        return presented
    }

    private async locate(ref: SharedRuntimeRef): Promise<string> {
        const published = sharedRuntimePath(
            this.publishedRuntimesRoot,
            ref,
            RUNTIME_FACTORY_FILENAME
        )
        if (await this.pathExists(published)) return published
        if (this.localRuntimesRoot) {
            const local = sharedRuntimePath(this.localRuntimesRoot, ref, RUNTIME_FACTORY_FILENAME)
            if (await this.pathExists(local)) return local
        }
        throw new Error(`Missing shared runtime artifact: ${sharedRuntimeKey(ref)}`)
    }

    private async pathExists(filePath: string): Promise<boolean> {
        try {
            await access(filePath)
            return true
        } catch {
            return false
        }
    }
}
