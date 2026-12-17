import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { DeployConfig } from './types.js'
import { ensureCloudSdkPython, isCloudSdkCommand, withCloudSdkPythonEnv } from './cloudSdkPython.js'
import {
    RUNTIME_METADATA_FILENAME,
    localRuntimeDir,
    runtimeGcsUrl,
    type SharedRuntimeRef
} from './runtimes.js'

export type CommandSpec = {
    label: string
    command: string
    args: string[]
    cwd: string
    logPath: string
    requiresDeploy?: boolean
    env?: Record<string, string>
}

type RunCommandOptions = {
    onOutput?: (chunk: string) => void
    onStdout?: (chunk: string) => void
    onSpawn?: (child: ChildProcess) => void
}

type GcsDirectoryPlaceholderOptions = {
    treatDestinationAsObject?: boolean
    labelPrefix?: string
    logPrefix?: string
}

const ensureDir = (dirPath: string) => {
    fs.mkdirSync(dirPath, { recursive: true })
}

export const runCommand = (spec: CommandSpec, options?: RunCommandOptions): Promise<void> => {
    ensureDir(path.dirname(spec.logPath))
    const logStream = fs.createWriteStream(spec.logPath, { flags: 'w' })
    const baseEnv = isCloudSdkCommand(spec.command)
        ? withCloudSdkPythonEnv(process.env)
        : process.env
    const env = { ...baseEnv, ...spec.env }

    return new Promise((resolve, reject) => {
        const child = spawn(spec.command, spec.args, {
            cwd: spec.cwd,
            env,
            stdio: ['ignore', 'pipe', 'pipe']
        })
        options?.onSpawn?.(child)

        child.stdout.on('data', (chunk: Buffer) => {
            logStream.write(chunk)
            options?.onOutput?.(chunk.toString())
            options?.onStdout?.(chunk.toString())
        })
        child.stderr.on('data', (chunk: Buffer) => {
            logStream.write(chunk)
            options?.onOutput?.(chunk.toString())
        })

        child.on('error', (error: Error) => {
            logStream.end()
            reject(error)
        })

        child.on('close', (code: number | null) => {
            logStream.end()
            if (code === 0) {
                resolve()
            } else {
                reject(new Error(`${spec.label} exited with code ${code}`))
            }
        })
    })
}

export const buildGameUiCommand = (
    repoRoot: string,
    packageId: string,
    assetBaseUrl?: string
): CommandSpec => ({
    label: `bundle-ui:${packageId}`,
    command: 'pnpm',
    args: ['-w', '--filter', `@tabletop/${packageId}-ui`, 'run', 'bundle'],
    cwd: repoRoot,
    logPath: `/tmp/${packageId}-ui-bundle.log`,
    ...(assetBaseUrl ? { env: { ROLLDOWN_ASSET_BASE_URL: assetBaseUrl } } : {})
})

export const publicBucketUrl = (bucket: string) => `https://storage.googleapis.com/${bucket}`

export const buildGameUiPackageCommand = (repoRoot: string, packageId: string): CommandSpec => ({
    label: `build-ui:${packageId}`,
    command: 'turbo',
    args: ['build', `--filter=@tabletop/${packageId}-ui`],
    cwd: repoRoot,
    logPath: `/tmp/${packageId}-ui-build.log`
})

export const FRONTEND_VERSION_FILE = 'apps/frontend/src/lib/version.ts'

export const gameVersionFile = (packageId: string) =>
    path.join('games', packageId, 'src', 'definition', 'version.ts')

export const writeGameVersionCommand = (repoRoot: string, packageId: string): CommandSpec => ({
    label: `write-game-version:${packageId}`,
    command: 'node',
    args: ['../../tools/scripts/write-game-version.cjs'],
    cwd: path.join(repoRoot, 'games', packageId),
    logPath: `/tmp/${packageId}-version.log`
})

export const writeFrontendVersionCommand = (repoRoot: string): CommandSpec => ({
    label: 'write-frontend-version',
    command: 'node',
    args: ['../../tools/scripts/write-frontend-version.cjs'],
    cwd: path.join(repoRoot, 'apps', 'frontend'),
    logPath: '/tmp/frontend-version.log'
})

export const buildFrontendCommand = (repoRoot: string): CommandSpec => ({
    label: 'build-frontend',
    command: 'turbo',
    args: ['build', '--filter=@tabletop/frontend'],
    cwd: repoRoot,
    logPath: '/tmp/frontend-build.log'
})

export const buildBackendCommand = (
    repoRoot: string,
    options?: { force?: boolean }
): CommandSpec => ({
    label: 'build-backend',
    command: 'turbo',
    args: ['build', '--filter=@tabletop/backend', ...(options?.force ? ['--force'] : [])],
    cwd: repoRoot,
    logPath: options?.force ? '/tmp/backend-build-force.log' : '/tmp/backend-build.log'
})

export const BACKEND_IMAGE_CONTEXT_DIR = '/tmp/tabletop-backend-prune'

export const buildBackendImageContextCommand = (repoRoot: string): CommandSpec => ({
    label: 'backend-image-context',
    command: 'pnpm',
    args: ['-w', '--filter', '@tabletop/backend', 'run', 'docker-context'],
    cwd: repoRoot,
    logPath: '/tmp/backend-image-context.log'
})

export const submitBackendImageCommand = (
    repoRoot: string,
    image: string,
    project: string
): CommandSpec => ({
    label: 'cloud-build-backend-image',
    command: 'gcloud',
    args: [
        'builds',
        'submit',
        BACKEND_IMAGE_CONTEXT_DIR,
        '--tag',
        image,
        '--project',
        project,
        // Naming the staging and log locations keeps the deploy account off project-wide
        // permissions: the default staging lookup lists every bucket in the project, and the
        // default logs bucket can only be streamed by a project viewer.
        '--gcs-source-staging-dir',
        `gs://${project}_cloudbuild/source`,
        '--gcs-log-dir',
        `gs://${project}_cloudbuild/logs`,
        '--quiet'
    ],
    cwd: repoRoot,
    logPath: '/tmp/backend-image-cloud-build.log',
    requiresDeploy: true
})

export const routeTrafficToRevisionCommand = (
    repoRoot: string,
    service: string,
    revision: string,
    config: DeployConfig
): CommandSpec => {
    const backend = config.backend
    if (!backend?.region || !backend.project) {
        throw new Error('Missing backend config for traffic routing (region/project)')
    }
    return {
        label: `route-traffic:${service}`,
        command: 'gcloud',
        args: [
            'run',
            'services',
            'update-traffic',
            service,
            '--region',
            backend.region,
            '--project',
            backend.project,
            '--to-revisions',
            `${revision}=100`,
            '--quiet'
        ],
        cwd: repoRoot,
        logPath: `/tmp/${service}-route-traffic.log`,
        requiresDeploy: true
    }
}

export const promoteBackendCommand = (
    repoRoot: string,
    service: string,
    config: DeployConfig
): CommandSpec => {
    const backend = config.backend
    if (!backend?.region || !backend.project) {
        throw new Error('Missing backend config for promote (region/project)')
    }
    return {
        label: `promote-backend:${service}`,
        command: 'gcloud',
        args: [
            'run',
            'services',
            'update-traffic',
            service,
            '--region',
            backend.region,
            '--project',
            backend.project,
            '--to-latest',
            '--quiet'
        ],
        cwd: repoRoot,
        logPath: `/tmp/${service}-promote.log`,
        requiresDeploy: true
    }
}

export const buildBackendImageCommand = (repoRoot: string): CommandSpec => ({
    label: 'build-backend-image',
    command: 'pnpm',
    args: ['-w', '--filter', '@tabletop/backend', 'run', 'docker-build'],
    cwd: repoRoot,
    logPath: '/tmp/backend-image-build.log'
})

export const tagBackendImageCommand = (repoRoot: string, image: string): CommandSpec => ({
    label: 'tag-backend-image',
    command: 'docker',
    args: ['tag', 'backend', image],
    cwd: repoRoot,
    logPath: '/tmp/backend-image-tag.log'
})

export const pushBackendImageCommand = (repoRoot: string, image: string): CommandSpec => ({
    label: 'push-backend-image',
    command: 'docker',
    args: ['push', image],
    cwd: repoRoot,
    logPath: '/tmp/backend-image-push.log'
})

const gcsUrlPattern = /^gs:\/\/([^/]+)(?:\/(.*))?$/

const parseGcsUrl = (url: string) => {
    const match = gcsUrlPattern.exec(url.trim())
    if (!match) {
        throw new Error(`Expected gs:// URL, received "${url}"`)
    }
    const bucket = match[1]
    const rawPath = match[2] ?? ''
    return {
        bucket,
        pathSegments: rawPath.split('/').filter((segment) => segment.length > 0)
    }
}

const gcsDirectoryUrlsForDestination = (
    destination: string,
    options?: { treatAsObject?: boolean }
): string[] => {
    const { bucket, pathSegments } = parseGcsUrl(destination)
    const directorySegments = options?.treatAsObject ? pathSegments.slice(0, -1) : pathSegments
    const directories: string[] = []
    for (let depth = 1; depth <= directorySegments.length; depth += 1) {
        const directoryPath = directorySegments.slice(0, depth).join('/')
        directories.push(`gs://${bucket}/${directoryPath}/`)
    }
    return directories
}

const uniqueValues = (values: string[]): string[] => {
    const seen = new Set<string>()
    const result: string[] = []
    for (const value of values) {
        if (seen.has(value)) continue
        seen.add(value)
        result.push(value)
    }
    return result
}

const listLocalDirectories = (sourceDir: string): string[] => {
    try {
        const stat = fs.statSync(sourceDir)
        if (!stat.isDirectory()) return []
    } catch {
        return []
    }

    const directories = ['']
    const queue = ['']

    while (queue.length > 0) {
        const relativeDir = queue.shift() as string
        const absoluteDir = relativeDir.length > 0 ? path.join(sourceDir, relativeDir) : sourceDir
        let entries: fs.Dirent[]
        try {
            entries = fs.readdirSync(absoluteDir, { withFileTypes: true })
        } catch {
            continue
        }
        for (const entry of entries) {
            if (!entry.isDirectory()) continue
            const childRelative =
                relativeDir.length > 0 ? path.join(relativeDir, entry.name) : entry.name
            directories.push(childRelative)
            queue.push(childRelative)
        }
    }

    return directories
}

const splitPathSegments = (value: string): string[] =>
    value.split(path.sep).filter((segment) => segment.length > 0)

const gcsDirectoryUrlsForRsyncDestination = (sourceDir: string, destination: string): string[] => {
    const { bucket, pathSegments } = parseGcsUrl(destination)
    const destinationDirectories = gcsDirectoryUrlsForDestination(destination)
    const sourceDirectories = listLocalDirectories(sourceDir)
    const mappedDirectories = sourceDirectories.map((relativeDir) => {
        const relativeSegments = splitPathSegments(relativeDir)
        const destinationPath = [...pathSegments, ...relativeSegments].join('/')
        return `gs://${bucket}/${destinationPath}/`
    })
    return uniqueValues([...destinationDirectories, ...mappedDirectories])
}

const normalizeLogPrefix = (value: string): string =>
    value.endsWith('.log') ? value.slice(0, -'.log'.length) : value

export const gcsDirectoryPlaceholderCommands = (
    repoRoot: string,
    destination: string,
    options?: GcsDirectoryPlaceholderOptions
): CommandSpec[] => {
    const directories = gcsDirectoryUrlsForDestination(destination, {
        treatAsObject: options?.treatDestinationAsObject
    })
    const logPrefix = normalizeLogPrefix(options?.logPrefix ?? '/tmp/gcs-placeholder')
    const labelPrefix = options?.labelPrefix ?? 'deploy'

    ensureCloudSdkPython()

    return directories.map((directoryUrl, index) => ({
        label: `${labelPrefix}:placeholder:${index + 1}`,
        command: 'node',
        args: ['tools/deploy/scripts/create-gcs-placeholder.mjs', directoryUrl],
        cwd: repoRoot,
        logPath: `${logPrefix}.placeholder-${index + 1}.log`,
        requiresDeploy: true
    }))
}

export const gcsRsyncDirectoryPlaceholderCommands = (
    repoRoot: string,
    sourceDir: string,
    destination: string,
    options?: GcsDirectoryPlaceholderOptions
): CommandSpec[] => {
    const directories = gcsDirectoryUrlsForRsyncDestination(sourceDir, destination)
    const logPrefix = normalizeLogPrefix(options?.logPrefix ?? '/tmp/gcs-placeholder')
    const labelPrefix = options?.labelPrefix ?? 'deploy'

    ensureCloudSdkPython()

    return directories.map((directoryUrl, index) => ({
        label: `${labelPrefix}:placeholder:${index + 1}`,
        command: 'node',
        args: ['tools/deploy/scripts/create-gcs-placeholder.mjs', directoryUrl],
        cwd: repoRoot,
        logPath: `${logPrefix}.placeholder-${index + 1}.log`,
        requiresDeploy: true
    }))
}

export const directoryPlaceholderSpecs = (repoRoot: string, spec: CommandSpec): CommandSpec[] => {
    if (spec.command !== 'gcloud') return []
    if (spec.args[0] !== 'storage') return []
    if (spec.args.length < 2) return []
    const operation = spec.args[1]
    if (operation !== 'rsync' && operation !== 'cp') return []
    const source = spec.args[spec.args.length - 2]
    const destination = spec.args[spec.args.length - 1]
    if (!destination.startsWith('gs://')) return []
    if (operation === 'rsync' && !source.startsWith('gs://')) {
        return gcsRsyncDirectoryPlaceholderCommands(repoRoot, source, destination, {
            labelPrefix: spec.label,
            logPrefix: spec.logPath
        })
    }
    return gcsDirectoryPlaceholderCommands(repoRoot, destination, {
        treatDestinationAsObject: operation === 'cp',
        labelPrefix: spec.label,
        logPrefix: spec.logPath
    })
}

export const dedupeCommandSpecs = (specs: CommandSpec[]): CommandSpec[] => {
    const seen = new Set<string>()
    return specs.filter((spec) => {
        const key = `${spec.command}\u0000${spec.args.join('\u0000')}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
    })
}

// The public bucket serves this object metadata to browsers the backend redirects to it.
const GAME_UI_CACHE_CONTROL = 'public, max-age=31536000, immutable'

const gameUiUpload = (
    repoRoot: string,
    packageId: string,
    version: string,
    config: DeployConfig
) => {
    if (!config.gcsBucket) {
        throw new Error('Missing gcsBucket (set TABLETOP_GCS_BUCKET or deploy config)')
    }
    return {
        sourceDir: path.join(repoRoot, 'games', `${packageId}-ui`, 'bundle'),
        destination: `gs://${config.gcsBucket}/games/${packageId}/ui/${version}`
    }
}

const runtimeUpload = (repoRoot: string, runtime: SharedRuntimeRef, config: DeployConfig) => {
    if (!config.gcsBucket) {
        throw new Error('Missing gcsBucket (set TABLETOP_GCS_BUCKET or deploy config)')
    }
    return {
        sourceDir: localRuntimeDir(repoRoot, runtime),
        destination: runtimeGcsUrl(config.gcsBucket, runtime)
    }
}

export const deployGameUiCommand = (
    repoRoot: string,
    packageId: string,
    version: string,
    config: DeployConfig
): CommandSpec => {
    const { sourceDir, destination } = gameUiUpload(repoRoot, packageId, version, config)

    return {
        label: `deploy-ui:${packageId}`,
        command: 'gcloud',
        args: [
            'storage',
            'rsync',
            '--recursive',
            `--cache-control=${GAME_UI_CACHE_CONTROL}`,
            sourceDir,
            destination
        ],
        cwd: repoRoot,
        logPath: `/tmp/${packageId}-ui-deploy.log`,
        requiresDeploy: true
    }
}

const BROTLI_SCRIPT_SUFFIX = '.js.br'

// The bucket serves an object's bytes as stored and cannot pick a compressed file per request, so
// each script object is replaced by its Brotli file, labelled as such. The .br files stay for the
// backend, which chooses them itself.
type BrotliScriptUpload = {
    repoRoot: string
    sourceDir: string
    destination: string
    labelPrefix: string
    logPrefix: string
}

const deployBrotliScriptCommands = ({
    repoRoot,
    sourceDir,
    destination,
    labelPrefix,
    logPrefix
}: BrotliScriptUpload): CommandSpec[] =>
    fs
        .readdirSync(sourceDir, { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith(BROTLI_SCRIPT_SUFFIX))
        .sort()
        .map((brotliFile, index) => {
            const script = brotliFile.slice(0, -'.br'.length).split(path.sep).join('/')
            return {
                label: `${labelPrefix}:${script}`,
                command: 'gcloud',
                args: [
                    'storage',
                    'cp',
                    '--content-encoding=br',
                    '--content-type=text/javascript',
                    `--cache-control=${GAME_UI_CACHE_CONTROL}`,
                    path.join(sourceDir, brotliFile),
                    `${destination}/${script}`
                ],
                cwd: repoRoot,
                logPath: `${logPrefix}-${index + 1}.log`,
                requiresDeploy: true
            }
        })

export const deployGameUiBrotliScriptCommands = (
    repoRoot: string,
    packageId: string,
    version: string,
    config: DeployConfig
): CommandSpec[] => {
    const { sourceDir, destination } = gameUiUpload(repoRoot, packageId, version, config)
    return deployBrotliScriptCommands({
        repoRoot,
        sourceDir,
        destination,
        labelPrefix: `deploy-ui-brotli:${packageId}`,
        logPrefix: `/tmp/${packageId}-ui-brotli`
    })
}

const RUNTIME_MARKER_EXCLUDE = `^${RUNTIME_METADATA_FILENAME.replace(/\./g, '\\.')}$`

// Exclude the commit marker from rsync so runtime.json is written only after every file and
// Brotli replacement finishes, preventing an interrupted upload from poisoning a hash.
export const deployRuntimeCommand = (
    repoRoot: string,
    runtime: SharedRuntimeRef,
    config: DeployConfig
): CommandSpec => {
    const { sourceDir, destination } = runtimeUpload(repoRoot, runtime, config)

    return {
        label: `deploy-runtime:${runtime.name}:${runtime.hash}`,
        command: 'gcloud',
        args: [
            'storage',
            'rsync',
            '--recursive',
            `--exclude=${RUNTIME_MARKER_EXCLUDE}`,
            `--cache-control=${GAME_UI_CACHE_CONTROL}`,
            sourceDir,
            destination
        ],
        cwd: repoRoot,
        logPath: `/tmp/runtime-${runtime.name}-${runtime.hash}-deploy.log`,
        requiresDeploy: true
    }
}

export const deployRuntimeBrotliScriptCommands = (
    repoRoot: string,
    runtime: SharedRuntimeRef,
    config: DeployConfig
): CommandSpec[] => {
    const { sourceDir, destination } = runtimeUpload(repoRoot, runtime, config)
    return deployBrotliScriptCommands({
        repoRoot,
        sourceDir,
        destination,
        labelPrefix: `deploy-runtime-brotli:${runtime.name}:${runtime.hash}`,
        logPrefix: `/tmp/runtime-${runtime.name}-${runtime.hash}-brotli`
    })
}

export const deployRuntimeMarkerCommand = (
    repoRoot: string,
    runtime: SharedRuntimeRef,
    config: DeployConfig
): CommandSpec => {
    const { sourceDir, destination } = runtimeUpload(repoRoot, runtime, config)

    return {
        label: `deploy-runtime-marker:${runtime.name}:${runtime.hash}`,
        command: 'gcloud',
        args: [
            'storage',
            'cp',
            `--cache-control=${GAME_UI_CACHE_CONTROL}`,
            path.join(sourceDir, RUNTIME_METADATA_FILENAME),
            `${destination}/${RUNTIME_METADATA_FILENAME}`
        ],
        cwd: repoRoot,
        logPath: `/tmp/runtime-${runtime.name}-${runtime.hash}-marker.log`,
        requiresDeploy: true
    }
}

export const buildGameLogicPackageCommand = (repoRoot: string, packageId: string): CommandSpec => ({
    label: `build-logic:${packageId}`,
    command: 'turbo',
    args: ['build', `--filter=@tabletop/${packageId}`],
    cwd: repoRoot,
    logPath: `/tmp/${packageId}-logic-build.log`
})

export const buildGameLogicCommand = (repoRoot: string, packageId: string): CommandSpec => ({
    label: `bundle-logic:${packageId}`,
    command: 'pnpm',
    args: ['-w', '--filter', `@tabletop/${packageId}`, 'run', 'bundle'],
    cwd: repoRoot,
    logPath: `/tmp/${packageId}-logic-bundle.log`
})

export const deployGameLogicCommand = (
    repoRoot: string,
    packageId: string,
    version: string,
    config: DeployConfig
): CommandSpec => {
    if (!config.gcsBucket) {
        throw new Error('Missing gcsBucket (set TABLETOP_GCS_BUCKET or deploy config)')
    }
    const sourceDir = path.join(repoRoot, 'games', packageId, 'bundle')
    const destination = `gs://${config.gcsBucket}/games/${packageId}/logic/${version}`

    return {
        label: `deploy-logic:${packageId}`,
        command: 'gcloud',
        args: ['storage', 'rsync', '--recursive', sourceDir, destination],
        cwd: repoRoot,
        logPath: `/tmp/${packageId}-logic-deploy.log`,
        requiresDeploy: true
    }
}

export const frontendArtifactUrl = (config: DeployConfig, version: string) => {
    if (!config.gcsBucket) {
        throw new Error('Missing gcsBucket (set TABLETOP_GCS_BUCKET or deploy config)')
    }
    return `gs://${config.gcsBucket}/frontend/${version}`
}

export const deployFrontendCommand = (
    repoRoot: string,
    version: string,
    config: DeployConfig
): CommandSpec => ({
    label: 'deploy-frontend',
    command: 'gcloud',
    args: [
        'storage',
        'rsync',
        '--recursive',
        path.join(repoRoot, 'apps', 'frontend', 'build'),
        frontendArtifactUrl(config, version)
    ],
    cwd: repoRoot,
    logPath: '/tmp/frontend-deploy.log',
    requiresDeploy: true
})

export const downloadFrontendCommand = (
    repoRoot: string,
    version: string,
    config: DeployConfig,
    destinationDir: string
): CommandSpec => ({
    label: 'download-frontend',
    command: 'gcloud',
    args: [
        'storage',
        'cp',
        '--recursive',
        `${frontendArtifactUrl(config, version)}/*`,
        destinationDir
    ],
    cwd: repoRoot,
    logPath: '/tmp/frontend-download.log'
})

export type FirebaseTarget = {
    project: string
    configPath: string
}

// firebase-tools authenticates through Application Default Credentials, so it gets the same
// service account key the gcloud commands use.
const firebaseCredentialEnv = (): Record<string, string> => {
    const credentialFile =
        process.env.CLOUDSDK_AUTH_CREDENTIAL_FILE_OVERRIDE ??
        process.env.GOOGLE_APPLICATION_CREDENTIALS
    return credentialFile ? { GOOGLE_APPLICATION_CREDENTIALS: credentialFile } : {}
}

export const firebaseCommand = (
    repoRoot: string,
    label: string,
    target: FirebaseTarget,
    args: string[]
): CommandSpec => ({
    label,
    command: 'pnpm',
    args: [
        '--dir',
        path.join(repoRoot, 'tools', 'deploy'),
        'exec',
        'firebase',
        ...args,
        '--config',
        target.configPath,
        '--project',
        target.project,
        '--non-interactive'
    ],
    cwd: repoRoot,
    logPath: `/tmp/${label}.log`,
    requiresDeploy: true,
    env: firebaseCredentialEnv()
})

export const manifestObjectUrl = (config: DeployConfig) => {
    if (!config.gcsBucket) {
        throw new Error('Missing gcsBucket (set TABLETOP_GCS_BUCKET or deploy config)')
    }
    return `gs://${config.gcsBucket}/config/site-manifest.json`
}

export const backupManifestCommand = (
    repoRoot: string,
    config: DeployConfig,
    backupUrl: string
): CommandSpec => ({
    label: 'backup-manifest',
    command: 'gcloud',
    args: ['storage', 'cp', manifestObjectUrl(config), backupUrl],
    cwd: repoRoot,
    logPath: '/tmp/manifest-backup.log',
    requiresDeploy: true
})

export const deployManifestCommand = (manifestPath: string, config: DeployConfig): CommandSpec => {
    const destination = manifestObjectUrl(config)

    return {
        label: 'deploy-manifest',
        command: 'gcloud',
        args: ['storage', 'cp', '--cache-control=no-store', manifestPath, destination],
        cwd: path.dirname(manifestPath),
        logPath: '/tmp/manifest-deploy.log',
        requiresDeploy: true
    }
}

export type BackendDeployOptions = {
    allowTraffic?: boolean
    service?: string
    image?: string
    envVars?: Record<string, string>
    revisionSuffix?: string
}

// Cloud Run revision names allow only lowercase letters, digits, and dashes.
export const revisionSuffixForVersion = (version: string) =>
    `v${version.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

const envVarArgs = (envVars?: Record<string, string>) =>
    envVars && Object.keys(envVars).length > 0
        ? [
              '--update-env-vars',
              Object.entries(envVars)
                  .map(([key, value]) => `${key}=${value}`)
                  .join(',')
          ]
        : []

const healthCheck = 'httpGet.path=/__health/ready,httpGet.port=8081,timeoutSeconds=2'

// Cloud Run answers an unready backend by starting another instance, a 20-30 s cold start for
// whoever is routed to it, so readiness waits out stalls of about 15 s; the supervisor logs each
// stall a probe meets as `worker_stall`. Tasks runs one instance, so readiness cannot redirect its
// traffic, and every probe bills 100 ms on an otherwise idle instance.
const readinessPeriodSeconds = (config: DeployConfig, service: string | undefined) =>
    service === (config.backend?.tasksService ?? 'tasks') ? 30 : 5

const backendHealthProbeArgs = (config: DeployConfig, service: string | undefined) => [
    '--startup-probe',
    `${healthCheck},periodSeconds=2,failureThreshold=120`,
    '--readiness-probe',
    `${healthCheck},periodSeconds=${readinessPeriodSeconds(config, service)},failureThreshold=3,successThreshold=1`,
    '--liveness-probe',
    `${healthCheck},periodSeconds=10,failureThreshold=12`,
    '--no-session-affinity'
]

export const deployBackendCommand = (
    repoRoot: string,
    config: DeployConfig,
    options?: BackendDeployOptions
): CommandSpec => {
    const allowTraffic = options?.allowTraffic === true
    const backend = config.backend
    if (backend?.deployCommand?.length) {
        const command = backend.deployCommand[0]
        const args = backend.deployCommand.slice(1)
        const serviceOverride = options?.service
        const environmentArgs = envVarArgs(options?.envVars)
        if (command === 'gcloud') {
            args.push(
                ...backendHealthProbeArgs(config, serviceOverride ?? backend.service),
                ...environmentArgs
            )
        } else if (environmentArgs.length > 0) {
            throw new Error('Environment overrides require gcloud deploy command')
        }

        if (
            !allowTraffic &&
            command === 'gcloud' &&
            args[0] === 'run' &&
            args[1] === 'deploy' &&
            !args.includes('--no-traffic')
        ) {
            args.push('--no-traffic')
        }

        if (serviceOverride) {
            if (command !== 'gcloud') {
                throw new Error('Service override requires gcloud deploy command')
            }
            const deployIndex = args.indexOf('deploy')
            if (deployIndex >= 0 && args.length > deployIndex + 1) {
                args[deployIndex + 1] = serviceOverride
            }
        }

        return {
            label: 'deploy-backend',
            command,
            args,
            cwd: repoRoot,
            logPath: '/tmp/backend-deploy.log',
            requiresDeploy: true
        }
    }

    const service = options?.service ?? backend?.service
    if (!service || !backend?.region || !backend.project) {
        throw new Error(
            'Missing backend deploy config (service/region/project or backend.deployCommand)'
        )
    }

    const image = options?.image ?? backend.image
    if (image) {
        const args = [
            'run',
            'deploy',
            service,
            '--image',
            image,
            '--region',
            backend.region,
            '--project',
            backend.project,
            '--quiet',
            ...backendHealthProbeArgs(config, service),
            ...envVarArgs(options?.envVars),
            ...(options?.revisionSuffix ? ['--revision-suffix', options.revisionSuffix] : [])
        ]

        if (!allowTraffic) {
            args.push('--no-traffic')
        }

        return {
            label: 'deploy-backend',
            command: 'gcloud',
            args,
            cwd: repoRoot,
            logPath: '/tmp/backend-deploy.log',
            requiresDeploy: true
        }
    }

    const args = [
        'run',
        'deploy',
        service,
        '--source',
        '.',
        '--region',
        backend.region,
        '--project',
        backend.project,
        ...backendHealthProbeArgs(config, service)
    ]

    if (!allowTraffic) {
        args.push('--no-traffic')
    }

    return {
        label: 'deploy-backend',
        command: 'gcloud',
        args,
        cwd: repoRoot,
        logPath: '/tmp/backend-deploy.log',
        requiresDeploy: true
    }
}
