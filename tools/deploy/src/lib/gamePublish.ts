import fs from 'node:fs/promises'
import path from 'node:path'
import {
    buildGameLogicCommand,
    buildGameLogicPackageCommand,
    buildGameUiCommand,
    buildGameUiPackageCommand,
    publicBucketUrl,
    deployGameLogicCommand,
    deployGameUiBrotliScriptCommands,
    deployGameUiCommand,
    deployRuntimeBrotliScriptCommands,
    deployRuntimeCommand,
    deployRuntimeMarkerCommand,
    gameVersionFile,
    writeGameVersionCommand,
    type CommandSpec
} from './commands.js'
import { gcsPathExists } from './gcs.js'
import {
    assertArtifactBucket,
    assertCleanWorkingTree,
    assertDeployConfig,
    checkArtifactsPublishable,
    commitTagAndPush,
    fetchServing,
    gcsArtifact,
    prepareRelease,
    publishManifest,
    runDeploysWithDirectoryPlaceholders,
    runReportedDeploy,
    runSpec,
    type PublishContext,
    type PublishedArtifact,
    type ServingLookup
} from './publishCore.js'
import { headCommitSha } from './git.js'
import { withGameVersions } from './remoteManifest.js'
import {
    RUNTIME_METADATA_FILENAME,
    assertBackendSupportsSharedRuntimes,
    dedupeSharedRuntimes,
    localRuntimeDir,
    readRuntimesManifest,
    runtimeMarkerGcsUrl,
    sharedRuntimeKey,
    type SharedRuntimeRef
} from './runtimes.js'
import type { DeployConfig, GameCatalogueEntry } from './types.js'
import {
    getGamePackagePaths,
    logicReleaseTag,
    planGameVersionBump,
    readGamePackageVersions,
    uiReleaseTag,
    writeGameVersionBump,
    type BumpType,
    type GamePackageVersions,
    type GameVersionBump
} from './versions.js'

export type GameArtifactSelection = {
    game: string
    includeLogic: boolean
}

export type GameReleaseOptions = GameArtifactSelection & {
    bump: BumpType
    deploy: boolean
}

export type ArtifactKind = 'logic' | 'ui'

export const findGameEntry = (
    catalogue: GameCatalogueEntry[],
    game: string
): GameCatalogueEntry => {
    const entry = catalogue.find(
        (candidate) => candidate.gameId === game || candidate.packageId === game
    )
    if (!entry) {
        const known = catalogue.map((candidate) => candidate.gameId).join(', ')
        throw new Error(`Unknown game "${game}". Known games: ${known}`)
    }
    return entry
}

export const gameReleaseTag = (packageId: string, kind: ArtifactKind, version: string) =>
    kind === 'logic' ? logicReleaseTag(packageId, version) : uiReleaseTag(packageId, version)

const gameArtifact = (
    bucket: string,
    packageId: string,
    kind: ArtifactKind,
    version: string
): PublishedArtifact =>
    gcsArtifact(
        kind,
        version,
        gameReleaseTag(packageId, kind, version),
        `gs://${bucket}/games/${packageId}/${kind}/${version}`
    )

export const fetchServingVersions = (
    context: PublishContext,
    packageId: string
): Promise<ServingLookup> =>
    fetchServing(context.deployConfig, (manifest) => {
        const entry = manifest.games.find((game) => game.packageId === packageId)
        return entry ? { logic: entry.logicVersion, ui: entry.uiVersion } : null
    })

export type PublishableGame = {
    entry: GameCatalogueEntry
    versions: GamePackageVersions
    artifacts: PublishedArtifact[]
    pending: PublishedArtifact[]
}

export const assertGamePublishable = async (
    context: PublishContext,
    game: string,
    kinds: ArtifactKind[]
): Promise<PublishableGame> => {
    const bucket = assertDeployConfig(context.deployConfig)
    const entry = findGameEntry(context.catalogue, game)
    await assertCleanWorkingTree(context.repoRoot)
    const versions = await readGamePackageVersions(context.repoRoot, entry.packageId)
    const artifacts = kinds.map((kind) =>
        gameArtifact(bucket, entry.packageId, kind, versions[kind])
    )
    const { pending } = await checkArtifactsPublishable(context, artifacts, 'release-game')
    return { entry, versions, artifacts, pending }
}

export const planRuntimeDeployCommands = async (
    repoRoot: string,
    bundleDirs: readonly string[],
    deployConfig: DeployConfig,
    options: {
        log?: (message: string) => void
        pathExists?: (gcsUrl: string) => Promise<boolean>
    } = {}
): Promise<CommandSpec[]> => {
    const bucket = assertArtifactBucket(deployConfig)
    const referenced: SharedRuntimeRef[] = []
    for (const bundleDir of bundleDirs) {
        referenced.push(...(await readRuntimesManifest(bundleDir)))
    }
    const unique = dedupeSharedRuntimes(referenced)
    const pathExists = options.pathExists ?? gcsPathExists
    const specs: CommandSpec[] = []
    for (const runtime of unique) {
        const markerUrl = runtimeMarkerGcsUrl(bucket, runtime)
        if (await pathExists(markerUrl)) {
            options.log?.(
                `Shared runtime ${sharedRuntimeKey(runtime)} already exists in bucket; reusing`
            )
            continue
        }
        const sourceDir = localRuntimeDir(repoRoot, runtime)
        try {
            await fs.access(path.join(sourceDir, RUNTIME_METADATA_FILENAME))
        } catch {
            throw new Error(
                `Shared runtime ${sharedRuntimeKey(runtime)} not found locally at ${sourceDir}; rebuild bundles before deploying`
            )
        }
        specs.push(
            deployRuntimeCommand(repoRoot, runtime, deployConfig),
            ...deployRuntimeBrotliScriptCommands(repoRoot, runtime, deployConfig),
            deployRuntimeMarkerCommand(repoRoot, runtime, deployConfig)
        )
    }
    return specs
}

const buildAndUpload = async (
    context: PublishContext,
    entry: GameCatalogueEntry,
    versions: GamePackageVersions,
    artifacts: PublishedArtifact[],
    pending: PublishedArtifact[]
) => {
    const packageId = entry.packageId
    const pendingKinds = pending.map((artifact) => artifact.kind)
    if (pendingKinds.includes('logic')) {
        await runSpec(context, buildGameLogicPackageCommand(context.repoRoot, packageId))
        await runSpec(context, buildGameLogicCommand(context.repoRoot, packageId))
    }
    if (pendingKinds.includes('ui')) {
        await runSpec(context, buildGameUiPackageCommand(context.repoRoot, packageId))
        await runSpec(
            context,
            buildGameUiCommand(
                context.repoRoot,
                packageId,
                publicBucketUrl(assertArtifactBucket(context.deployConfig))
            )
        )
    }

    const logicBundleDir = path.join(context.repoRoot, 'games', packageId, 'bundle')
    if (pendingKinds.includes('logic')) {
        const logicRuntimes = await readRuntimesManifest(logicBundleDir)
        if (logicRuntimes.length > 0) {
            await assertBackendSupportsSharedRuntimes(context.deployConfig)
        }
    }

    const builtBundleDirs = [
        ...(pendingKinds.includes('logic') ? [logicBundleDir] : []),
        ...(pendingKinds.includes('ui')
            ? [path.join(context.repoRoot, 'games', `${packageId}-ui`, 'bundle')]
            : [])
    ]
    const runtimeSpecs = await planRuntimeDeployCommands(
        context.repoRoot,
        builtBundleDirs,
        context.deployConfig,
        { log: context.log }
    )

    const deploySpecs = [
        ...runtimeSpecs,
        ...(pendingKinds.includes('logic')
            ? [
                  deployGameLogicCommand(
                      context.repoRoot,
                      packageId,
                      versions.logic,
                      context.deployConfig
                  )
              ]
            : []),
        ...(pendingKinds.includes('ui')
            ? [
                  deployGameUiCommand(
                      context.repoRoot,
                      packageId,
                      versions.ui,
                      context.deployConfig
                  ),
                  ...deployGameUiBrotliScriptCommands(
                      context.repoRoot,
                      packageId,
                      versions.ui,
                      context.deployConfig
                  )
              ]
            : [])
    ]
    await runDeploysWithDirectoryPlaceholders(context, deploySpecs)

    const deployedKinds = artifacts.map((artifact) => artifact.kind)
    const operation = `${entry.gameId}-${artifacts.map((a) => `${a.kind}-${a.version}`).join('-')}`
    const metadata = {
        deployedAt: new Date().toISOString(),
        commitSha: await headCommitSha(context.repoRoot),
        tags: artifacts.map((artifact) => artifact.tag)
    }
    await publishManifest(context, operation, (manifest) =>
        withGameVersions(
            manifest,
            entry,
            {
                logicVersion: deployedKinds.includes('logic') ? versions.logic : undefined,
                uiVersion: deployedKinds.includes('ui') ? versions.ui : undefined
            },
            metadata
        )
    )
}

export const deployGameArtifacts = async (
    context: PublishContext,
    game: string,
    kinds: ArtifactKind[]
) => {
    const { entry, versions, artifacts, pending } = await assertGamePublishable(
        context,
        game,
        kinds
    )
    await runReportedDeploy(
        context,
        entry.gameId,
        artifacts,
        () => fetchServingVersions(context, entry.packageId),
        () => buildAndUpload(context, entry, versions, artifacts, pending)
    )
}

export const deployGame = (context: PublishContext, options: GameArtifactSelection) =>
    deployGameArtifacts(context, options.game, options.includeLogic ? ['logic', 'ui'] : ['ui'])

const releaseCommitMessage = (gameId: string, planned: GameVersionBump) =>
    planned.logic
        ? `Release ${gameId} logic ${planned.logic.next} and ui ${planned.ui.next}`
        : `Release ${gameId} ui ${planned.ui.next}`

const plannedTags = (packageId: string, planned: GameVersionBump): string[] => [
    ...(planned.logic ? [logicReleaseTag(packageId, planned.logic.next)] : []),
    uiReleaseTag(packageId, planned.ui.next)
]

export const releaseGame = async (context: PublishContext, options: GameReleaseOptions) => {
    if (options.deploy) {
        assertDeployConfig(context.deployConfig)
    }
    const entry = findGameEntry(context.catalogue, options.game)
    const packageId = entry.packageId

    const planned = await planGameVersionBump(context.repoRoot, packageId, options.bump, {
        includeLogic: options.includeLogic
    })
    const tags = plannedTags(packageId, planned)
    const branch = await prepareRelease(context, tags)

    await writeGameVersionBump(context.repoRoot, packageId, planned)
    if (planned.logic) {
        context.log(`${entry.gameId} logic: ${planned.logic.previous} -> ${planned.logic.next}`)
    }
    context.log(`${entry.gameId} ui: ${planned.ui.previous} -> ${planned.ui.next}`)

    if (planned.logic) {
        await runSpec(context, writeGameVersionCommand(context.repoRoot, packageId))
    }

    const packagePaths = getGamePackagePaths(context.repoRoot, packageId)
    const files = [
        ...(planned.logic
            ? [path.relative(context.repoRoot, packagePaths.logic), gameVersionFile(packageId)]
            : []),
        path.relative(context.repoRoot, packagePaths.ui)
    ]
    await commitTagAndPush(context, branch, {
        files,
        message: releaseCommitMessage(entry.gameId, planned),
        tags
    })

    if (options.deploy) {
        await deployGame(context, { game: options.game, includeLogic: options.includeLogic })
    }
}
