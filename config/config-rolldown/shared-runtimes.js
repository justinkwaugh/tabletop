import { createHash } from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { rolldown } from 'rolldown'
import brotli from 'rollup-plugin-brotli'
import {
    RUNTIMES_DIR_NAME,
    RUNTIMES_MANIFEST_FILENAME,
    RUNTIME_FACTORY_FILENAME,
    RUNTIME_METADATA_FILENAME,
    RUNTIME_SUBPATHS_KEY,
    formatRuntimeSpecifier,
    localRuntimesDir,
    parseRuntimeSpecifier,
    sharedRuntimePath
} from '@tabletop/common/node/collectible-factory'
import { asciiOutput, collectibleLogic } from './logic-factory.js'

const SHARED_RUNTIME_NAMES = ['typebox', 'common', '18xx']
const LOCK_RETRY_MS = 100
const LOCK_TIMEOUT_MS = 120_000
const STALE_LOCK_MS = 120_000
const HASH_LENGTH = 16
const RELATIVE_RUNTIME_URL_PATTERN = new RegExp(
    `/${RUNTIMES_DIR_NAME}/([a-z0-9-]+)/([0-9a-f]{16})/`
)

const thisFilePath = fileURLToPath(import.meta.url)

export function findRepoRoot(startPath) {
    let current = path.resolve(startPath)
    while (true) {
        if (fs.existsSync(path.join(current, 'turbo.json'))) return current
        const parent = path.dirname(current)
        if (parent === current) return path.resolve(startPath)
        current = parent
    }
}

function runtimeEntryFilename(subpath) {
    return subpath ? `${subpath}.js` : 'index.js'
}

export function runtimeEsmRelativePath(ref, scope) {
    const entry = runtimeEntryFilename(ref.subpath)
    if (scope === 'from-runtime') {
        return `../../${ref.name}/${ref.hash}/${entry}`
    }
    if (scope === 'from-bundle') {
        return `../../../${RUNTIMES_DIR_NAME}/${ref.name}/${ref.hash}/${entry}`
    }
    throw new Error(`Unknown runtime path scope: ${scope}`)
}

export function runtimeOutputPaths(scope) {
    return (id) => {
        const ref = parseRuntimeSpecifier(id)
        return ref ? runtimeEsmRelativePath(ref, scope) : id
    }
}

function resolveTypeboxPackage(repoRoot) {
    const req = createRequire(path.join(repoRoot, 'libs/common/package.json'))
    let current = path.dirname(req.resolve('typebox'))
    while (true) {
        const pkgPath = path.join(current, 'package.json')
        if (fs.existsSync(pkgPath)) {
            const rawPkg = fs.readFileSync(pkgPath, 'utf8')
            const pkg = JSON.parse(rawPkg)
            if (pkg.name === 'typebox') {
                const subpaths = new Map()
                for (const [exportKey, entry] of Object.entries(pkg.exports ?? {})) {
                    const target =
                        typeof entry === 'string' ? entry : (entry?.import ?? entry?.default)
                    if (!target) continue
                    if (exportKey === '.') {
                        subpaths.set('', path.resolve(current, target))
                    } else if (/^\.\/[a-z0-9-]+$/.test(exportKey)) {
                        subpaths.set(exportKey.slice(2), path.resolve(current, target))
                    }
                }
                return { dir: current, rawPkg, subpaths }
            }
        }
        const parent = path.dirname(current)
        if (parent === current) {
            throw new Error('Could not locate typebox package directory')
        }
        current = parent
    }
}

function matchExternalPackage(source, typeboxSubpaths) {
    if (source === 'typebox') return { name: 'typebox' }
    if (source.startsWith('typebox/')) {
        const subpath = source.slice('typebox/'.length)
        if (typeboxSubpaths.has(subpath)) return { name: 'typebox', subpath }
        return undefined
    }
    if (source === '@tabletop/common') return { name: 'common' }
    if (source === '@tabletop/18xx') return { name: '18xx' }
    return undefined
}

function resolveExternalRuntime(source, availableRuntimes, typeboxSubpaths) {
    if (!availableRuntimes) return null
    const match = matchExternalPackage(source, typeboxSubpaths)
    if (!match) return null
    const target = availableRuntimes[match.name]
    if (!target) return null
    return {
        id: formatRuntimeSpecifier({
            name: match.name,
            hash: target.hash,
            ...(match.subpath ? { subpath: match.subpath } : {})
        }),
        external: true
    }
}

function hashDirectoryStats(dirPath, hash) {
    if (!fs.existsSync(dirPath)) return
    const entries = fs
        .readdirSync(dirPath, { withFileTypes: true })
        .sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name)
        if (entry.isDirectory()) {
            hash.update(`D:${entry.name}\n`)
            hashDirectoryStats(fullPath, hash)
        } else if (entry.isFile()) {
            const stat = fs.statSync(fullPath)
            hash.update(`F:${entry.name}:${stat.size}:${stat.mtimeMs}\n`)
        }
    }
}

function computeBuilderStamp() {
    const stat = fs.statSync(thisFilePath)
    return `${stat.size}:${stat.mtimeMs}`
}

function computeTypeboxFingerprint(repoRoot, typeboxPkg, builderStamp) {
    const hash = createHash('sha256')
    hash.update(`builder:${builderStamp}\n`)
    hash.update(`typebox-pkg:${typeboxPkg.rawPkg}\n`)
    hashDirectoryStats(path.join(typeboxPkg.dir, 'build'), hash)
    hashDirectoryStats(path.join(repoRoot, 'patches'), hash)
    return hash.digest('hex')
}

function computeLibraryFingerprint(repoRoot, name, builderStamp, dependencies) {
    const hash = createHash('sha256')
    hash.update(`builder:${builderStamp}\n`)
    for (const dep of dependencies) {
        hash.update(`dep:${dep.name}:${dep.hash}\n`)
    }
    hashDirectoryStats(path.join(repoRoot, 'libs', name, 'esm'), hash)
    return hash.digest('hex')
}

async function readCurrentIndex(runtimesDir) {
    try {
        return JSON.parse(await fsp.readFile(path.join(runtimesDir, 'current.json'), 'utf8'))
    } catch {
        return {}
    }
}

async function isValidCachedRuntime(runtimesDir, entry, expectedFingerprint) {
    if (!entry || entry.fingerprint !== expectedFingerprint || !entry.hash || !entry.name) {
        return false
    }
    try {
        await fsp.access(sharedRuntimePath(runtimesDir, entry, RUNTIME_METADATA_FILENAME))
        await fsp.access(sharedRuntimePath(runtimesDir, entry, RUNTIME_FACTORY_FILENAME))
        await fsp.access(sharedRuntimePath(runtimesDir, entry, 'index.js'))
        return true
    } catch {
        return false
    }
}

async function acquireLock(lockPath) {
    const deadline = Date.now() + LOCK_TIMEOUT_MS
    while (true) {
        try {
            const handle = await fsp.open(lockPath, 'wx')
            await handle.writeFile(`${process.pid}\n`)
            await handle.close()
            return
        } catch (error) {
            if (error?.code !== 'EEXIST') throw error
            try {
                const stat = await fsp.stat(lockPath)
                if (Date.now() - stat.mtimeMs > STALE_LOCK_MS) {
                    await fsp.rm(lockPath, { force: true })
                    continue
                }
            } catch {
                continue
            }
            if (Date.now() >= deadline) {
                throw new Error(`Timed out waiting for shared runtime build lock at ${lockPath}`)
            }
            await new Promise((resolve) => setTimeout(resolve, LOCK_RETRY_MS))
        }
    }
}

async function hashRuntimeOutputDir(dirPath) {
    const hash = createHash('sha256')
    const entries = (await fsp.readdir(dirPath))
        .filter((name) => name.endsWith('.cjs') || name.endsWith('.js'))
        .sort()
    for (const name of entries) {
        hash.update(`${name}\0`)
        hash.update(await fsp.readFile(path.join(dirPath, name)))
        hash.update('\0')
    }
    return hash.digest('hex').slice(0, HASH_LENGTH)
}

async function finalizeRuntimeDir(runtimesDir, name, tempDir, dependencies) {
    const hash = await hashRuntimeOutputDir(tempDir)
    const metadata = { name, hash, dependencies }
    await fsp.writeFile(
        path.join(tempDir, RUNTIME_METADATA_FILENAME),
        JSON.stringify(metadata, null, 2) + '\n',
        'utf8'
    )

    const targetDir = sharedRuntimePath(runtimesDir, { name, hash })
    await fsp.mkdir(path.dirname(targetDir), { recursive: true })
    if (fs.existsSync(targetDir)) {
        await fsp.rm(tempDir, { recursive: true, force: true })
    } else {
        try {
            await fsp.rename(tempDir, targetDir)
        } catch (error) {
            if (error?.code === 'ENOTEMPTY' || error?.code === 'EEXIST') {
                await fsp.rm(tempDir, { recursive: true, force: true })
            } else {
                throw error
            }
        }
    }
    return metadata
}

async function writeRolldownBuild(inputOptions, outputOptions) {
    const build = await rolldown(inputOptions)
    try {
        await build.write(outputOptions)
    } finally {
        await build.close()
    }
}

async function buildTypeboxRuntime(typeboxPkg, runtimesDir) {
    const tempDir = await fsp.mkdtemp(path.join(runtimesDir, '.tmp-typebox-'))
    try {
        const subpaths = [...typeboxPkg.subpaths.keys()].sort()
        const entryFiles = Object.fromEntries(
            subpaths.map((subpath) => [subpath || 'index', typeboxPkg.subpaths.get(subpath)])
        )
        const virtualCjsId = '\0typebox-runtime-cjs'
        const virtualCjsCode = [
            ...subpaths.map((subpath, index) => {
                const file = entryFiles[subpath || 'index']
                return `import * as s${index} from ${JSON.stringify(file)};`
            }),
            `export const ${RUNTIME_SUBPATHS_KEY} = {`,
            ...subpaths.map((subpath, index) => {
                const key = subpath ? `./${subpath}` : '.'
                return `  ${JSON.stringify(key)}: s${index},`
            }),
            '};'
        ].join('\n')

        await writeRolldownBuild(
            {
                input: virtualCjsId,
                platform: 'node',
                tsconfig: false,
                logLevel: 'silent',
                plugins: [
                    {
                        name: 'virtual-typebox-cjs',
                        resolveId(id) {
                            return id === virtualCjsId ? id : null
                        },
                        load(id) {
                            return id === virtualCjsId ? virtualCjsCode : null
                        }
                    },
                    collectibleLogic()
                ]
            },
            {
                file: path.join(tempDir, RUNTIME_FACTORY_FILENAME),
                format: 'cjs',
                sourcemap: true,
                codeSplitting: false,
                ...asciiOutput
            }
        )

        await writeRolldownBuild(
            {
                input: entryFiles,
                platform: 'browser',
                tsconfig: false,
                logLevel: 'silent',
                transform: { define: { 'process.env.NODE_ENV': JSON.stringify('production') } },
                plugins: [brotli()]
            },
            {
                dir: tempDir,
                format: 'es',
                entryFileNames: '[name].js',
                chunkFileNames: 'chunk-[hash].js',
                sourcemap: true,
                minify: true
            }
        )

        return await finalizeRuntimeDir(runtimesDir, 'typebox', tempDir, [])
    } catch (error) {
        await fsp.rm(tempDir, { recursive: true, force: true })
        throw error
    }
}

async function buildLibraryRuntime({
    repoRoot,
    runtimesDir,
    name,
    availableRuntimes,
    dependencies,
    typeboxSubpaths
}) {
    const entryPath = path.join(repoRoot, 'libs', name, 'esm', 'index.js')
    if (!fs.existsSync(entryPath)) {
        throw new Error(
            `Cannot build shared runtime "${name}": missing ${entryPath}. Run turbo build for @tabletop/${name} first.`
        )
    }
    const tempDir = await fsp.mkdtemp(path.join(runtimesDir, `.tmp-${name}-`))
    try {
        const resolver = {
            name: 'external-shared-runtimes',
            resolveId: (source) =>
                resolveExternalRuntime(source, availableRuntimes, typeboxSubpaths)
        }

        await writeRolldownBuild(
            {
                input: entryPath,
                platform: 'node',
                tsconfig: false,
                logLevel: 'silent',
                resolve: {
                    conditionNames: ['node', 'import', 'module', 'default'],
                    mainFields: ['module', 'main'],
                    extensions: ['.js', '.mjs']
                },
                plugins: [resolver, collectibleLogic()]
            },
            {
                file: path.join(tempDir, RUNTIME_FACTORY_FILENAME),
                format: 'cjs',
                sourcemap: true,
                codeSplitting: false,
                ...asciiOutput
            }
        )

        await writeRolldownBuild(
            {
                input: entryPath,
                platform: 'browser',
                tsconfig: false,
                logLevel: 'silent',
                resolve: {
                    conditionNames: ['browser', 'import', 'module', 'default'],
                    mainFields: ['browser', 'module', 'main'],
                    extensions: ['.js', '.mjs']
                },
                transform: { define: { 'process.env.NODE_ENV': JSON.stringify('production') } },
                plugins: [resolver, brotli()]
            },
            {
                dir: tempDir,
                format: 'es',
                entryFileNames: 'index.js',
                sourcemap: true,
                minify: true,
                codeSplitting: false,
                paths: runtimeOutputPaths('from-runtime')
            }
        )

        return await finalizeRuntimeDir(runtimesDir, name, tempDir, dependencies)
    } catch (error) {
        await fsp.rm(tempDir, { recursive: true, force: true })
        throw error
    }
}

async function resolveRuntimesStep({
    repoRoot,
    runtimesDir,
    include18xx,
    typeboxPkg,
    builderStamp,
    allowBuild
}) {
    const index = await readCurrentIndex(runtimesDir)
    const nextIndex = { ...index }
    const result = {}

    const resolveOrBuild = async (name, fingerprint, build) => {
        const cached = index[name]
        if (await isValidCachedRuntime(runtimesDir, cached, fingerprint)) {
            result[name] = cached
            return cached
        }
        if (!allowBuild) return undefined
        const built = await build()
        const stamped = { ...built, fingerprint }
        nextIndex[name] = stamped
        result[name] = stamped
        return stamped
    }

    const typeboxFingerprint = computeTypeboxFingerprint(repoRoot, typeboxPkg, builderStamp)
    const typebox = await resolveOrBuild('typebox', typeboxFingerprint, () =>
        buildTypeboxRuntime(typeboxPkg, runtimesDir)
    )
    if (!typebox) return undefined

    const libraryTargets = include18xx ? ['common', '18xx'] : ['common']
    for (const name of libraryTargets) {
        const dependencies = Object.values(result).map((entry) => ({
            name: entry.name,
            hash: entry.hash
        }))
        const fingerprint = computeLibraryFingerprint(repoRoot, name, builderStamp, dependencies)
        const availableRuntimes = { ...result }
        const built = await resolveOrBuild(name, fingerprint, () =>
            buildLibraryRuntime({
                repoRoot,
                runtimesDir,
                name,
                availableRuntimes,
                dependencies,
                typeboxSubpaths: typeboxPkg.subpaths
            })
        )
        if (!built) return undefined
    }

    if (allowBuild) {
        const currentTmp = path.join(runtimesDir, `.current-${process.pid}-${Date.now()}.json`)
        await fsp.writeFile(currentTmp, JSON.stringify(nextIndex, null, 2) + '\n', 'utf8')
        await fsp.rename(currentTmp, path.join(runtimesDir, 'current.json'))
    }
    return result
}

export async function ensureSharedRuntimes(repoRoot, options = {}) {
    const runtimesDir = options.runtimesDir ?? localRuntimesDir(repoRoot)
    const include18xx =
        options.include18xx ?? fs.existsSync(path.join(repoRoot, 'libs/18xx/esm/index.js'))
    const typeboxPkg = resolveTypeboxPackage(repoRoot)
    const builderStamp = computeBuilderStamp()
    const stepOptions = { repoRoot, runtimesDir, include18xx, typeboxPkg, builderStamp }

    const cached = await resolveRuntimesStep({ ...stepOptions, allowBuild: false })
    if (cached) return cached

    await fsp.mkdir(runtimesDir, { recursive: true })
    const lockPath = path.join(runtimesDir, '.build.lock')
    await acquireLock(lockPath)
    try {
        const rechecked = await resolveRuntimesStep({ ...stepOptions, allowBuild: false })
        if (rechecked) return rechecked
        return await resolveRuntimesStep({ ...stepOptions, allowBuild: true })
    } finally {
        await fsp.rm(lockPath, { force: true })
    }
}

function expandTransitiveRuntimes(directNames, runtimes) {
    const ordered = []
    const seen = new Set()
    const visit = (name) => {
        if (seen.has(name)) return
        const entry = runtimes[name]
        if (!entry) return
        for (const dep of entry.dependencies ?? []) {
            visit(dep.name)
        }
        seen.add(name)
        ordered.push({ name: entry.name, hash: entry.hash })
    }
    for (const name of SHARED_RUNTIME_NAMES) {
        if (directNames.has(name)) visit(name)
    }
    return ordered
}

export function sharedRuntimesPlugin({
    repoRoot,
    runtimesDir,
    include18xx,
    emitManifestForFormat
}) {
    let runtimes
    let typeboxSubpaths

    return {
        name: 'shared-runtimes',
        async buildStart() {
            typeboxSubpaths = resolveTypeboxPackage(repoRoot).subpaths
            runtimes = await ensureSharedRuntimes(repoRoot, { runtimesDir, include18xx })
        },
        resolveId(source) {
            return resolveExternalRuntime(source, runtimes, typeboxSubpaths)
        },
        generateBundle(outputOptions, bundle) {
            if (!runtimes) return
            if (emitManifestForFormat && outputOptions.format !== emitManifestForFormat) return
            const directNames = new Set()
            for (const item of Object.values(bundle)) {
                if (item.type !== 'chunk') continue
                for (const imported of [...(item.imports ?? []), ...(item.dynamicImports ?? [])]) {
                    const ref = parseRuntimeSpecifier(imported)
                    if (ref) {
                        directNames.add(ref.name)
                        continue
                    }
                    const relativeMatch = RELATIVE_RUNTIME_URL_PATTERN.exec(imported)
                    if (relativeMatch) directNames.add(relativeMatch[1])
                }
            }
            const used = expandTransitiveRuntimes(directNames, runtimes)
            this.emitFile({
                type: 'asset',
                fileName: RUNTIMES_MANIFEST_FILENAME,
                source: JSON.stringify({ runtimes: used }, null, 2) + '\n'
            })
        }
    }
}
