import fs from 'node:fs/promises'
import path from 'node:path'
import {
    RUNTIMES_DIR_NAME,
    RUNTIME_METADATA_FILENAME,
    localRuntimesDir,
    readRuntimesManifest,
    sharedRuntimePath
} from '@tabletop/common/node/collectible-factory'
import { ensureSharedRuntimes } from '../../../config/config-rolldown/shared-runtimes.js'

const pathExists = async (filePath) => {
    try {
        await fs.access(filePath)
        return true
    } catch {
        return false
    }
}

export const stageBundleRuntimes = async ({ repoRoot, bundleDir, staticRoot }) => {
    const declared = await readRuntimesManifest(bundleDir)
    if (declared.length === 0) return []

    const runtimesRoot = localRuntimesDir(repoRoot)
    const staged = []
    let attemptedRebuild = false

    for (const entry of declared) {
        const sourceDir = sharedRuntimePath(runtimesRoot, entry)
        const sourceMarker = path.join(sourceDir, RUNTIME_METADATA_FILENAME)
        if (!(await pathExists(sourceMarker))) {
            // A Turbo cache hit on bundle can leave .runtimes absent on a fresh or cleaned checkout.
            if (!attemptedRebuild) {
                attemptedRebuild = true
                try {
                    await ensureSharedRuntimes(repoRoot, {
                        include18xx: declared.some((item) => item.name === '18xx')
                    })
                } catch {
                    // Fall through to the missing-runtime error below if sources cannot be rebuilt.
                }
            }
            if (!(await pathExists(sourceMarker))) {
                throw new Error(
                    `Shared runtime ${entry.name}/${entry.hash} not found at ${sourceDir}. Re-run bundle without cache.`
                )
            }
        }

        const targetDir = sharedRuntimePath(
            path.join(staticRoot, 'games', RUNTIMES_DIR_NAME),
            entry
        )
        const targetMarker = path.join(targetDir, RUNTIME_METADATA_FILENAME)
        if (await pathExists(targetMarker)) {
            staged.push(entry)
            continue
        }

        const parentDir = path.dirname(targetDir)
        await fs.mkdir(parentDir, { recursive: true })
        const tempDir = await fs.mkdtemp(path.join(parentDir, `.tmp-${entry.hash}-`))
        try {
            await fs.cp(sourceDir, tempDir, { recursive: true })
            await fs.rename(tempDir, targetDir)
        } catch (error) {
            await fs.rm(tempDir, { recursive: true, force: true })
            // Another parallel stage-ui process may have staged the same immutable hash.
            if (!(await pathExists(targetMarker))) {
                throw error
            }
        }
        staged.push(entry)
    }

    return staged
}
