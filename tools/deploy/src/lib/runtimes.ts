import {
    RUNTIMES_DIR_NAME,
    RUNTIME_METADATA_FILENAME,
    dedupeSharedRuntimes,
    localRuntimesDir,
    parseRuntimesManifest,
    sharedRuntimeKey,
    sharedRuntimePath,
    type SharedRuntimeRef
} from '@tabletop/common/node/collectible-factory'
import { assertBackendVersionAtLeast } from './publishCore.js'
import type { BackendManifestResult } from './backend.js'
import type { DeployConfig } from './types.js'

export {
    RUNTIMES_MANIFEST_FILENAME,
    RUNTIME_METADATA_FILENAME,
    dedupeSharedRuntimes,
    parseRuntimesManifest,
    readRuntimesManifest,
    sharedRuntimeKey,
    type SharedRuntimeRef
} from '@tabletop/common/node/collectible-factory'

// Backend 2.40.1+ (released as 2.41.0) is the first release whose collectible factory loader
// resolves @tabletop/runtime/* imports; older backends reject shared-runtime logic bundles.
export const MINIMUM_SHARED_RUNTIME_BACKEND_VERSION = '2.40.1'

export const localRuntimeDir = (repoRoot: string, runtime: SharedRuntimeRef): string =>
    sharedRuntimePath(localRuntimesDir(repoRoot), runtime)

export const runtimeGcsUrl = (bucket: string, runtime: SharedRuntimeRef): string =>
    `gs://${bucket}/games/${RUNTIMES_DIR_NAME}/${runtime.name}/${runtime.hash}`

export const runtimeMarkerGcsUrl = (bucket: string, runtime: SharedRuntimeRef): string =>
    `${runtimeGcsUrl(bucket, runtime)}/${RUNTIME_METADATA_FILENAME}`

export const assertBackendSupportsSharedRuntimes = (
    deployConfig: DeployConfig,
    fetchManifest?: (url: string | undefined) => Promise<BackendManifestResult>
): Promise<void> =>
    assertBackendVersionAtLeast(
        deployConfig,
        MINIMUM_SHARED_RUNTIME_BACKEND_VERSION,
        'Logic releases using shared runtimes',
        'resolves @tabletop/runtime/* imports',
        fetchManifest
    )

export type RuntimeLookup = {
    pathExists: (gcsUrl: string) => Promise<boolean>
    readText: (gcsUrl: string) => Promise<string>
}

export const assertPublishedRuntimesExist = async (
    bucket: string,
    manifestUrls: readonly string[],
    targetDescription: string,
    lookup: RuntimeLookup
): Promise<SharedRuntimeRef[]> => {
    const referenced: SharedRuntimeRef[] = []
    for (const manifestUrl of manifestUrls) {
        if (!(await lookup.pathExists(manifestUrl))) continue
        let parsed: unknown
        try {
            parsed = JSON.parse(await lookup.readText(manifestUrl))
        } catch {
            throw new Error(
                `Cannot verify shared runtimes: unable to read ${manifestUrl}; publication unchanged`
            )
        }
        referenced.push(...parseRuntimesManifest(parsed, manifestUrl))
    }
    const unique = dedupeSharedRuntimes(referenced)
    for (const runtime of unique) {
        const markerUrl = runtimeMarkerGcsUrl(bucket, runtime)
        if (!(await lookup.pathExists(markerUrl))) {
            throw new Error(
                `Shared runtime ${sharedRuntimeKey(runtime)} (${markerUrl}) is not in the bucket; cannot select ${targetDescription}`
            )
        }
    }
    return unique
}
