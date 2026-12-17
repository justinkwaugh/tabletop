import { readFile } from 'node:fs/promises'
import { createRequire, isBuiltin } from 'node:module'
import path from 'node:path'
import { compileFunction } from 'node:vm'

export const RUNTIME_SPECIFIER_PREFIX = '@tabletop/runtime/'
export const RUNTIME_SUBPATHS_KEY = '__tabletopRuntimeSubpaths'
export const RUNTIMES_DIR_NAME = '_runtimes'
export const LOCAL_RUNTIMES_DIR_NAME = '.runtimes'
export const RUNTIMES_MANIFEST_FILENAME = 'runtimes.json'
export const RUNTIME_METADATA_FILENAME = 'runtime.json'
export const RUNTIME_FACTORY_FILENAME = 'index.cjs'

export const RUNTIME_NAME_PATTERN = /^[a-z0-9-]+$/
export const RUNTIME_HASH_PATTERN = /^[0-9a-f]{16}$/
const RUNTIME_SUBPATH_PATTERN = /^[a-z0-9-]+$/

export type RuntimeReference = {
    name: string
    hash: string
    subpath?: string
}

export type SharedRuntimeRef = Pick<RuntimeReference, 'name' | 'hash'>

export type LogicFactoryOptions = {
    resolveRuntime?: (ref: RuntimeReference) => unknown
}

export function sharedRuntimeKey(ref: SharedRuntimeRef): string {
    return `${ref.name}/${ref.hash}`
}

export function localRuntimesDir(repoRoot: string): string {
    return path.join(repoRoot, LOCAL_RUNTIMES_DIR_NAME)
}

export function sharedRuntimePath(
    runtimesRoot: string,
    ref: SharedRuntimeRef,
    file?: string
): string {
    return file === undefined
        ? path.join(runtimesRoot, ref.name, ref.hash)
        : path.join(runtimesRoot, ref.name, ref.hash, file)
}

export function dedupeSharedRuntimes(runtimes: readonly SharedRuntimeRef[]): SharedRuntimeRef[] {
    const seen = new Set<string>()
    const result: SharedRuntimeRef[] = []
    for (const runtime of runtimes) {
        const key = sharedRuntimeKey(runtime)
        if (seen.has(key)) continue
        seen.add(key)
        result.push(runtime)
    }
    return result
}

export function parseRuntimeSpecifier(id: string): RuntimeReference | undefined {
    if (!id.startsWith(RUNTIME_SPECIFIER_PREFIX)) return undefined
    const parts = id.slice(RUNTIME_SPECIFIER_PREFIX.length).split('/')
    if (parts.length !== 2 && parts.length !== 3) return undefined
    const [name, hash, subpath] = parts
    if (!RUNTIME_NAME_PATTERN.test(name) || !RUNTIME_HASH_PATTERN.test(hash)) return undefined
    if (subpath !== undefined && !RUNTIME_SUBPATH_PATTERN.test(subpath)) return undefined
    return subpath === undefined ? { name, hash } : { name, hash, subpath }
}

export function formatRuntimeSpecifier(ref: RuntimeReference): string {
    return ref.subpath === undefined
        ? `${RUNTIME_SPECIFIER_PREFIX}${ref.name}/${ref.hash}`
        : `${RUNTIME_SPECIFIER_PREFIX}${ref.name}/${ref.hash}/${ref.subpath}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
}

export function parseRuntimesManifest(raw: unknown, sourceLabel: string): SharedRuntimeRef[] {
    if (!isRecord(raw) || !Array.isArray(raw['runtimes'])) {
        throw new Error(`Invalid shared runtimes manifest at ${sourceLabel}`)
    }
    const entries: SharedRuntimeRef[] = []
    for (const entry of raw['runtimes']) {
        if (
            !isRecord(entry) ||
            typeof entry['name'] !== 'string' ||
            typeof entry['hash'] !== 'string' ||
            !RUNTIME_NAME_PATTERN.test(entry['name']) ||
            !RUNTIME_HASH_PATTERN.test(entry['hash'])
        ) {
            throw new Error(`Invalid shared runtime entry in ${sourceLabel}`)
        }
        entries.push({ name: entry['name'], hash: entry['hash'] })
    }
    return dedupeSharedRuntimes(entries)
}

export async function readRuntimesManifest(bundleDir: string): Promise<SharedRuntimeRef[]> {
    const manifestPath = path.join(bundleDir, RUNTIMES_MANIFEST_FILENAME)
    let rawText: string
    try {
        rawText = await readFile(manifestPath, 'utf8')
    } catch (error) {
        if (isRecord(error) && error['code'] === 'ENOENT') return []
        throw error
    }
    let parsed: unknown
    try {
        parsed = JSON.parse(rawText)
    } catch {
        throw new Error(`Invalid JSON in shared runtimes manifest at ${manifestPath}`)
    }
    return parseRuntimesManifest(parsed, manifestPath)
}

export function resolveRuntimeExport(loaded: unknown, subpath?: string): unknown {
    if (isRecord(loaded) && RUNTIME_SUBPATHS_KEY in loaded) {
        const subpaths = loaded[RUNTIME_SUBPATHS_KEY]
        if (!isRecord(subpaths)) {
            throw new Error('Shared runtime has invalid subpath table')
        }
        const key = subpath === undefined ? '.' : `./${subpath}`
        if (!(key in subpaths)) {
            throw new Error(`Shared runtime does not export subpath ${key}`)
        }
        return subpaths[key]
    }
    if (subpath !== undefined) {
        throw new Error(`Shared runtime does not export subpath ./${subpath}`)
    }
    return loaded
}

export function evaluateLogicFactory(
    source: string,
    filename: string,
    options?: LogicFactoryOptions
): unknown {
    const module = { exports: {} }
    const require = createRequire(filename)
    compileFunction(source, ['exports', 'require', 'module'], { filename })(
        module.exports,
        (id: string) => {
            if (isBuiltin(id)) return require(id)
            const runtime = parseRuntimeSpecifier(id)
            if (runtime && options?.resolveRuntime) return options.resolveRuntime(runtime)
            throw new Error(`Logic artifact has an unbundled dependency: ${id}`)
        },
        module
    )
    return module.exports
}
