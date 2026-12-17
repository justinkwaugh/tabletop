import { asciiOutput, collectibleLogic } from './logic-factory.js'
import { findRepoRoot, runtimeOutputPaths, sharedRuntimesPlugin } from './shared-runtimes.js'
import fs from 'node:fs'
import { moduleWorkers } from './workers.js'
import { publishCssAssets } from './css-assets.js'
import { gameUiPublicAssetsPath } from './asset-paths.js'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { svelteComponents } from './svelte.js'
import { transformSync, TsconfigCache } from 'rolldown/utils'
import url from '@rollup/plugin-url'
import brotli from 'rollup-plugin-brotli'
import postcss from 'rollup-plugin-postcss'

const modelAssetExtensions = ['**/*.gltf', '**/*.bin', '**/*.glb']

const assetExtensions = [
    '**/*.svg',
    '**/*.png',
    '**/*.gif',
    '**/*.jpg',
    '**/*.jpeg',
    '**/*.webp',
    '**/*.woff',
    '**/*.woff2',
    '**/*.ttf',
    '**/*.otf',
    '**/*.eot'
]

// Plugins turn these into JavaScript; Rolldown would otherwise type the result by extension.
const compiledToJs = Object.fromEntries(
    ['.css', ...modelAssetExtensions, ...assetExtensions].map((pattern) => [
        pattern.replace('**/*', ''),
        'js'
    ])
)

const toPath = (value) => (value instanceof URL ? fileURLToPath(value) : value)

const packageUses18xx = (packageJson) =>
    Boolean(
        packageJson.dependencies?.['@tabletop/18xx'] ||
        packageJson.dependencies?.['@tabletop/18xx-ui']
    )

const analyzeBundle = (enabled) => ({
    name: 'analyze-bundle',
    generateBundle(_options, bundle) {
        if (!enabled) return

        const stats = {}

        for (const [fileName, output] of Object.entries(bundle)) {
            if (output.type !== 'chunk' || !output.modules) continue

            const modules = Object.entries(output.modules)
                .map(([id, moduleInfo]) => ({ id, renderedLength: moduleInfo.renderedLength ?? 0 }))
                .sort((a, b) => b.renderedLength - a.renderedLength)

            stats[fileName] = {
                total: modules.reduce((sum, moduleInfo) => sum + moduleInfo.renderedLength, 0),
                topModules: modules.slice(0, 50)
            }
        }

        this.emitFile({
            type: 'asset',
            fileName: 'rolldown-stats.json',
            source: JSON.stringify(stats, null, 2)
        })
    }
})

const createResolveJsExtensions = (packageRoot) => ({
    name: 'resolve-js-extensions',
    resolveId(source, importer) {
        if (source.startsWith('\0')) return null
        // A dependency's own imports go to Rolldown's resolver, which applies its browser field.
        if (importer?.includes(`${path.sep}node_modules${path.sep}`)) return null

        const normalizedSource = source.split('?')[0]
        const isJs = normalizedSource.endsWith('.js')
        const isSvelte = normalizedSource.endsWith('.svelte')
        const hasExtension = path.extname(normalizedSource) !== ''
        const isExtensionless = !hasExtension
        const isRelativeOrLib =
            normalizedSource.startsWith('$lib/') ||
            normalizedSource === '$lib' ||
            normalizedSource.startsWith('.')

        if (!isRelativeOrLib) return null
        if (!isJs && !isSvelte && !isExtensionless) return null

        const withoutExt = isExtensionless
            ? normalizedSource
            : isJs
              ? normalizedSource.slice(0, -3)
              : normalizedSource.slice(0, -7)
        let basePath = null

        if (normalizedSource === '$lib') {
            basePath = path.join(packageRoot, 'src/lib/index')
        } else if (normalizedSource.startsWith('$lib/')) {
            basePath = path.join(packageRoot, 'src/lib', withoutExt.slice('$lib/'.length))
        } else if (normalizedSource.startsWith('.')) {
            if (!importer) return null
            basePath = path.resolve(path.dirname(importer), withoutExt)
        }

        if (!basePath) return null

        const candidates = isSvelte
            ? [`${basePath}.svelte`, `${basePath}.svelte.ts`]
            : [`${basePath}.ts`, `${basePath}.svelte.ts`, `${basePath}.js`, `${basePath}.svelte`]

        for (const candidate of candidates) {
            if (fs.existsSync(candidate)) {
                return candidate
            }
        }

        return null
    }
})

// Runs before the Svelte plugin, which compiles .svelte.ts modules and expects JavaScript.
const stripTypeScript = (packageRoot) => {
    const tsconfig = path.join(packageRoot, 'tsconfig.json')
    const tsconfigCache = new TsconfigCache(tsconfig)
    return {
        name: 'strip-typescript',
        transform: {
            filter: { id: /\.ts$/ },
            handler(code, id) {
                const result = transformSync(
                    id,
                    code,
                    { lang: 'ts', sourcemap: true, tsconfig },
                    tsconfigCache
                )
                if (result.errors.length) this.error(result.errors[0].message)
                return { code: result.code, map: result.map, moduleType: 'js' }
            }
        }
    }
}

const createLibAlias = (packageRoot) => ({
    name: 'lib-alias',
    resolveId(source) {
        const normalizedSource = source.split('?')[0]
        if (normalizedSource === '$lib') {
            return path.join(packageRoot, 'src/lib')
        }

        if (normalizedSource.startsWith('$lib/')) {
            return path.join(packageRoot, 'src/lib', normalizedSource.slice('$lib/'.length))
        }

        return null
    }
})

export const createGameUiRolldownConfig = ({ packageRootUrl }) => {
    if (!packageRootUrl) {
        throw new Error('createGameUiRolldownConfig requires packageRootUrl')
    }

    // Tailwind attributes its rules to src/app.css, which each game's CSS scoping plugin keys on,
    // only when it optimizes in production. Otherwise NODE_ENV is set only by Vite config
    // resolution inside the Svelte preprocessor, which races the app.css transform.
    process.env.NODE_ENV ??= 'production'

    const packageRoot = toPath(packageRootUrl)
    const repoRoot = findRepoRoot(packageRoot)
    const packageJson = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'))
    const packageName = packageJson.name ?? ''
    const packageNameSlug = packageName
        .replace(/^@/, '')
        .replace(/\//g, '-')
        .replace(/[^a-zA-Z0-9_-]/g, '-')
    const packageVersion = packageJson.version ?? '0.0.0'
    const gameId = packageName.replace(/^@[^/]+\//, '').replace(/-ui$/, '')
    const uiVersion = process.env.ROLLDOWN_UI_VERSION ?? packageVersion
    const publicAssetsPath = gameUiPublicAssetsPath({
        gameId,
        uiVersion,
        assetBaseUrl: process.env.ROLLDOWN_ASSET_BASE_URL
    })
    const assetsDirectory = path.join(packageRoot, 'bundle/assets')
    const analyze = process.env.ROLLDOWN_ANALYZE === '1'
    const minify = process.env.ROLLDOWN_MINIFY !== '0'

    return {
        input: path.join(packageRoot, 'src/lib/index.ts'),
        output: {
            dir: path.join(packageRoot, 'bundle'),
            format: 'es',
            sourcemap: true,
            minify,
            paths: runtimeOutputPaths('from-bundle')
        },
        platform: 'browser',
        // SvelteKit's generated tsconfig maps $app/* to its runtime, which a game UI must not bundle.
        tsconfig: false,
        resolve: {
            conditionNames: ['svelte', 'browser', 'import', 'module', 'default'],
            mainFields: ['svelte', 'browser', 'module', 'main'],
            extensions: ['.ts', '.js', '.mjs', '.svelte']
        },
        moduleTypes: compiledToJs,
        transform: { define: { 'process.env.NODE_ENV': JSON.stringify('production') } },
        // TypeBox declares no sideEffects field but registers nothing across modules, so the
        // schemas a title's info and options import don't pull the rest of TypeBox in up front.
        treeshake: {
            moduleSideEffects: [{ test: /[\\/]node_modules[\\/]typebox[\\/]/, sideEffects: false }]
        },
        // The host loads the artifact as plain ES modules, so a bare import Rolldown can't resolve
        // (such as a SvelteKit $app/* module) would stop the game UI from loading at all.
        onwarn: (warning, handler) => {
            if (warning.code === 'UNRESOLVED_IMPORT') throw new Error(warning.message)
            handler(warning)
        },
        plugins: [
            sharedRuntimesPlugin({
                repoRoot,
                include18xx: packageUses18xx(packageJson)
            }),
            createResolveJsExtensions(packageRoot),
            createLibAlias(packageRoot),
            moduleWorkers(),
            stripTypeScript(packageRoot),
            svelteComponents({
                cssHash: ({ css, hash }) => `svelte-${packageNameSlug}-${hash(css)}`
            }),
            postcss({
                inject: true,
                // Every stylesheet the title bundles, a dependency's included, goes through the
                // title's own PostCSS config, as it does under Vite, so its scoping covers them.
                config: { path: packageRoot },
                plugins: [
                    publishCssAssets({ destDir: assetsDirectory, publicPath: publicAssetsPath })
                ]
            }),
            url({
                include: modelAssetExtensions,
                destDir: assetsDirectory,
                publicPath: publicAssetsPath,
                fileName: '[name][extname]',
                limit: 0
            }),
            url({
                include: assetExtensions,
                destDir: assetsDirectory,
                publicPath: publicAssetsPath,
                fileName: '[name]-[hash][extname]',
                limit: 0
            }),
            analyzeBundle(analyze),
            brotli(),
            {
                name: 'game-catalog',
                async writeBundle(options) {
                    await promisify(execFile)(process.execPath, [
                        fileURLToPath(new URL('./write-game-catalog.mjs', import.meta.url)),
                        options.dir
                    ])
                }
            }
        ]
    }
}

export const createGameLogicRolldownConfig = ({ packageRootUrl }) => {
    if (!packageRootUrl) {
        throw new Error('createGameLogicRolldownConfig requires packageRootUrl')
    }

    const packageRoot = toPath(packageRootUrl)
    const repoRoot = findRepoRoot(packageRoot)
    const packageJson = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'))
    const outputDir = path.join(packageRoot, 'bundle')

    return {
        input: path.join(packageRoot, 'src/index.ts'),
        output: ['es', 'cjs'].map((format) => ({
            file: path.join(outputDir, format === 'es' ? 'index.js' : 'index.cjs'),
            format,
            sourcemap: true,
            codeSplitting: false,
            ...(format === 'es' ? { paths: runtimeOutputPaths('from-bundle') } : {}),
            ...asciiOutput
        })),
        platform: 'node',
        tsconfig: false,
        resolve: {
            conditionNames: ['node', 'import', 'module', 'default'],
            mainFields: ['module', 'main'],
            extensions: ['.ts', '.js', '.mjs']
        },
        plugins: [
            sharedRuntimesPlugin({
                repoRoot,
                include18xx: packageUses18xx(packageJson),
                emitManifestForFormat: 'cjs'
            }),
            createResolveJsExtensions(packageRoot),
            stripTypeScript(packageRoot),
            collectibleLogic()
        ]
    }
}
