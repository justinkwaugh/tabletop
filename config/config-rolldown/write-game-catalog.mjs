import fs from 'node:fs'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFile } from 'node:fs/promises'
import { GameCatalogEntry } from '@tabletop/common'
import {
    RUNTIMES_DIR_NAME,
    localRuntimesDir,
    sharedRuntimePath
} from '@tabletop/common/node/collectible-factory'
import { Value } from 'typebox/value'
import { findRepoRoot } from './shared-runtimes.js'

const RUNTIME_URL_SEGMENT = new RegExp(
    `/${RUNTIMES_DIR_NAME}/([a-z0-9-]+)/([0-9a-f]{16})/([a-z0-9._-]+\\.js)$`
)

function registerRuntimeImportHook(runtimesDir) {
    return registerHooks({
        resolve(specifier, context, nextResolve) {
            const match = RUNTIME_URL_SEGMENT.exec(specifier)
            if (match) {
                const [, name, hash, file] = match
                const candidate = sharedRuntimePath(runtimesDir, { name, hash }, file)
                if (fs.existsSync(candidate)) {
                    return { url: pathToFileURL(candidate).href, shortCircuit: true }
                }
            }
            return nextResolve(specifier, context)
        }
    })
}

export async function writeGameCatalog(bundleDirectory) {
    const repoRoot = findRepoRoot(bundleDirectory)
    const runtimesDir = localRuntimesDir(repoRoot)
    const hooks = registerRuntimeImportHook(runtimesDir)
    try {
        const { UiDefinition } = await import(pathToFileURL(path.join(bundleDirectory, 'index.js')))
        const { id, metadata, thumbnailUrl, choicePictures, clientCapabilities } = UiDefinition.info
        if (!id || !metadata || !thumbnailUrl) {
            throw new Error('UI definition must provide catalog identity, metadata, and cover URL')
        }
        const entry = { id, metadata, thumbnailUrl, choicePictures, clientCapabilities }
        const error = Value.Errors(GameCatalogEntry, entry)[0]
        if (error) {
            throw new Error(
                `UI definition catalog entry is invalid at ${error.instancePath}: ${error.message}`
            )
        }
        await writeFile(path.join(bundleDirectory, 'catalog.json'), JSON.stringify(entry) + '\n')
    } finally {
        hooks.deregister()
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    await writeGameCatalog(path.resolve(process.argv[2]))
}
