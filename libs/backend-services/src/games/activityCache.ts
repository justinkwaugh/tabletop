import { setTimeout as delay } from 'node:timers/promises'
import { ClientOfflineError, TimeoutError, type RedisClientType } from 'redis'
import { nanoid } from 'nanoid'
import * as Type from 'typebox'
import * as Value from 'typebox/value'
import {
    ACTIVITY_UNAVAILABLE,
    BaseError,
    ErrorCategory,
    Game,
    GameStatus,
    GameValidator,
    jsonDateReviver,
    isListedPublicGame,
    lastMoveAt,
    lobbyListing,
    LobbyListingValidator,
    omitGameState,
    type LobbyList,
    type LobbyListing,
    type SeriesActivity
} from '@tabletop/common'
import { isCacheUnavailable } from '../cache/cacheService.js'
import { measure } from '../diagnostics/requestTimings.js'
import { GameCacheKeys } from '../persistence/firestore/gameCacheKeys.js'

export const RECENTLY_FINISHED_LIMIT = 50
export const SITE_RECENTLY_FINISHED_LIMIT = 100
export const SITE_ACTIVITY_ID = 'all'
const READY_SECONDS = 24 * 60 * 60
const BUILD_SECONDS = 30
const MIN_FINISHED_PAGE = 10
const FIRST_WAIT_MS = 50
const LONGEST_WAIT_MS = 500
const COMMAND_TIMEOUT_MS = 2000
const SCAN_COUNT = 1000
const FinishedRanks = Type.Array(Type.String())
const reviveGameDates = jsonDateReviver(Game)
const CARD_PREFIXES: Record<LobbyList, string> = { open: 'o:', inProgress: 'a:', finished: 'f:' }
const LISTING_PREFIX = 'i:'
const BUILD_FIELD = 'b'
const REVISION_FIELDS = ['r:o', 'r:a', 'r:as', 'r:f'] as const

/** Counters that change with the lists, prefixed by the build so a rebuilt hash never repeats one. */
export type ActivityRevision = {
    build: string
    open: number
    inProgress: number
    inProgressSet: number
    finished: number
}

export type ActivityScope = {
    name: 'title' | 'series' | 'site'
    /** The game field holding a game's scope id; undefined puts every game in SITE_ACTIVITY_ID. */
    gameField: 'typeId' | 'series' | undefined
    key(scopeId: string): string
    listsOpenGames: boolean
    /** Keeps the Lobby listings and revision counters that Lobby pages and their ETags read. */
    servesLobby: boolean
    finishedLimit: number
}

export type LobbyListings = { listings: LobbyListing[]; open: Game[] }

export type LobbyListingsRequest = { withOpenGames: boolean; build: string }

export const TitleActivityScope: ActivityScope = {
    name: 'title',
    gameField: 'typeId',
    key: (titleId) => GameCacheKeys.titleActivity(titleId),
    listsOpenGames: false,
    servesLobby: false,
    finishedLimit: RECENTLY_FINISHED_LIMIT
}

export const SeriesActivityScope: ActivityScope = {
    name: 'series',
    gameField: 'series',
    key: (seriesId) => GameCacheKeys.seriesActivity(seriesId),
    listsOpenGames: true,
    servesLobby: true,
    finishedLimit: RECENTLY_FINISHED_LIMIT
}

export const SiteActivityScope: ActivityScope = {
    name: 'site',
    gameField: undefined,
    key: (siteId) => GameCacheKeys.siteActivity(siteId),
    listsOpenGames: true,
    servesLobby: true,
    finishedLimit: SITE_RECENTLY_FINISHED_LIMIT
}

/** The Firestore queries a rebuild reads; candidates may still include Unlisted Games. */
export interface ActivitySource {
    findOpenCandidates(scopeId: string): Promise<Game[]>
    findInProgressCandidates(scopeId: string): Promise<Game[]>
    /** Finished Public Games newest first, by completion time then id, after the given game. */
    findFinishedCandidates(scopeId: string, after: Game | undefined, limit: number): Promise<Game[]>
}

export class ActivityUnavailableError extends BaseError {
    readonly statusCode = 503

    constructor(scopeId: string, cause?: unknown) {
        super({
            name: ACTIVITY_UNAVAILABLE,
            category: ErrorCategory.System,
            message: 'These games are temporarily unavailable',
            metadata: { scopeId },
            cause: cause instanceof Error ? cause : undefined
        })
    }
}

type Placement = 'open' | 'inProgress' | 'finished' | 'none'

// One hash per scope holds everything, so Redis expires or evicts a scope's activity whole.
// Fields: meta (building:<token> or ready), b the build that made it ready, o:<id>, a:<id> and
// f:<id> cards, v:<id> the updatedAt each game was last placed at (kept after removal so a late,
// older change cannot bring it back), order, the finished ranks "<finishedAt ms, 15 digits>:<id>"
// newest first, and in Lobby scopes i:<id> each listed game's Lobby listing with the revision
// counters r:o, r:a and r:f (any change to that list) and r:as (a game started or stopped being in
// progress).
const LUA_PLACEMENT = `
local CARD_FIELDS = { open = '${CARD_PREFIXES.open}', inProgress = '${CARD_PREFIXES.inProgress}', finished = '${CARD_PREFIXES.finished}' }
local LISTING = '${LISTING_PREFIX}'
local REVISIONS = { open = '${REVISION_FIELDS[0]}', inProgress = '${REVISION_FIELDS[1]}', finished = '${REVISION_FIELDS[3]}' }
local IN_PROGRESS_SET = '${REVISION_FIELDS[2]}'
local servesLobby = false
local function loadRanks(key)
    local raw = redis.call('HGET', key, 'order')
    if raw then return cjson.decode(raw) end
    return {}
end
local function placedIn(key, id)
    for placement, prefix in pairs(CARD_FIELDS) do
        if redis.call('HEXISTS', key, prefix .. id) == 1 then return placement end
    end
    return 'none'
end
local function bumpRevisions(key, was, placement)
    if REVISIONS[was] then redis.call('HINCRBY', key, REVISIONS[was], 1) end
    if REVISIONS[placement] and placement ~= was then
        redis.call('HINCRBY', key, REVISIONS[placement], 1)
    end
    if was ~= placement and (was == 'inProgress' or placement == 'inProgress') then
        redis.call('HINCRBY', key, IN_PROGRESS_SET, 1)
    end
end
local function place(key, ranks, id, version, placement, card, rank, listing)
    if servesLobby then bumpRevisions(key, placedIn(key, id), placement) end
    redis.call('HSET', key, 'v:' .. id, version)
    for _, prefix in pairs(CARD_FIELDS) do redis.call('HDEL', key, prefix .. id) end
    redis.call('HDEL', key, LISTING .. id)
    local kept = {}
    for _, existing in ipairs(ranks) do
        if string.sub(existing, 17) ~= id then table.insert(kept, existing) end
    end
    if CARD_FIELDS[placement] then
        redis.call('HSET', key, CARD_FIELDS[placement] .. id, card)
        if servesLobby then redis.call('HSET', key, LISTING .. id, listing) end
    end
    if placement == 'finished' then table.insert(kept, rank) end
    return kept
end
local function keepLatest(key, ranks, limit)
    table.sort(ranks, function(a, b) return a > b end)
    while #ranks > limit do
        local dropped = string.sub(table.remove(ranks), 17)
        redis.call('HDEL', key, CARD_FIELDS.finished .. dropped, LISTING .. dropped)
    end
    if #ranks == 0 then
        redis.call('HSET', key, 'order', '[]')
    else
        redis.call('HSET', key, 'order', cjson.encode(ranks))
    end
end
`

// KEYS: hash. ARGV: limit, serves Lobby (1 or 0), id, version, placement, card, rank, listing. A
// change applies only to a scope whose activity is cached or being rebuilt, and never over a newer
// change to the same game.
const APPLY_CHANGE = `${LUA_PLACEMENT}
local key = KEYS[1]
if not redis.call('HGET', key, 'meta') then return 0 end
servesLobby = ARGV[2] == '1'
local id = ARGV[3]
local stored = redis.call('HGET', key, 'v:' .. id)
if stored and tonumber(stored) > tonumber(ARGV[4]) then return 0 end
keepLatest(key, place(key, loadRanks(key), id, ARGV[4], ARGV[5], ARGV[6], ARGV[7], ARGV[8]), tonumber(ARGV[1]))
return 1
`

// KEYS: hash. ARGV: building meta, build seconds.
const BEGIN_BUILD = `
local key = KEYS[1]
if redis.call('EXISTS', key) == 1 then return redis.call('HGET', key, 'meta') end
redis.call('HSET', key, 'meta', ARGV[1])
redis.call('EXPIRE', key, ARGV[2])
return ARGV[1]
`

// KEYS: hash. ARGV: building meta, ready seconds, limit, serves Lobby (1 or 0), then id, version,
// placement, card, rank, listing for each game read. Changes applied while the rebuild read
// Firestore win over what it read.
const COMPLETE_BUILD = `${LUA_PLACEMENT}
local key = KEYS[1]
if redis.call('HGET', key, 'meta') ~= ARGV[1] then return 0 end
servesLobby = ARGV[4] == '1'
local ranks = loadRanks(key)
for i = 5, #ARGV, 6 do
    local stored = redis.call('HGET', key, 'v:' .. ARGV[i])
    if not stored or tonumber(stored) < tonumber(ARGV[i + 1]) then
        ranks = place(key, ranks, ARGV[i], ARGV[i + 1], ARGV[i + 2], ARGV[i + 3], ARGV[i + 4], ARGV[i + 5])
    end
end
keepLatest(key, ranks, tonumber(ARGV[3]))
redis.call('HSET', key, 'meta', 'ready', '${BUILD_FIELD}', ARGV[1])
redis.call('EXPIRE', key, ARGV[2])
return 1
`

// KEYS: hash. ARGV: building meta.
const ABANDON_BUILD = `
if redis.call('HGET', KEYS[1], 'meta') == ARGV[1] then redis.call('DEL', KEYS[1]) end
return 1
`

export class ActivityCache {
    private readonly builds = new Map<string, Promise<SeriesActivity | undefined>>()
    private readonly boundedClient: RedisClientType
    private readonly commandTimeoutMs: number

    constructor(
        private readonly client: RedisClientType,
        readonly scope: ActivityScope,
        { commandTimeoutMs = COMMAND_TIMEOUT_MS }: { commandTimeoutMs?: number } = {}
    ) {
        this.commandTimeoutMs = commandTimeoutMs
        this.boundedClient = client.withCommandOptions({ timeout: commandTimeoutMs })
    }

    async read(scopeId: string, source: ActivitySource): Promise<SeriesActivity> {
        return this.whileAvailable(scopeId, () => this.readOrBuild(scopeId, source))
    }

    async revision(scopeId: string, source: ActivitySource): Promise<ActivityRevision> {
        return this.whileAvailable(scopeId, async () => {
            const key = this.scope.key(scopeId)
            const deadline = this.buildDeadline()
            for (;;) {
                const [meta, build, open, inProgress, inProgressSet, finished] = await this.command(
                    (client) => client.hmGet(key, ['meta', BUILD_FIELD, ...REVISION_FIELDS])
                )
                if (meta === 'ready' && build)
                    return {
                        build,
                        open: Number(open ?? 0),
                        inProgress: Number(inProgress ?? 0),
                        inProgressSet: Number(inProgressSet ?? 0),
                        finished: Number(finished ?? 0)
                    }
                if (Date.now() >= deadline) throw new ActivityUnavailableError(scopeId)
                await this.whenReady(scopeId, source, deadline)
            }
        })
    }

    // Reads the hash of the given build directly; a hash rebuilt since is read once ready.
    async listings(
        scopeId: string,
        source: ActivitySource,
        { withOpenGames, build }: LobbyListingsRequest
    ): Promise<LobbyListings> {
        return this.whileAvailable(scopeId, async () => {
            const read = await this.scanListings(this.scope.key(scopeId), withOpenGames)
            if (read.build === build) return read.found
            const key = await this.whenReady(scopeId, source, this.buildDeadline())
            return (await this.scanListings(key, withOpenGames)).found
        })
    }

    async cards(
        scopeId: string,
        source: ActivitySource,
        list: LobbyList,
        gameIds: string[],
        build: string
    ): Promise<Game[]> {
        if (gameIds.length === 0) return []
        const fields = gameIds.map((gameId) => `${CARD_PREFIXES[list]}${gameId}`)
        return this.whileAvailable(scopeId, async () => {
            const key = this.scope.key(scopeId)
            const [readBuild, ...read] = await this.command((client) =>
                client.hmGet(key, [BUILD_FIELD, ...fields])
            )
            const cards =
                readBuild === build
                    ? read
                    : await this.whenReady(scopeId, source, this.buildDeadline()).then((key) =>
                          this.command((client) => client.hmGet(key, fields))
                      )
            return cards.flatMap((card) => (card ? [this.restore(card)] : []))
        })
    }

    private async scanListings(
        key: string,
        withOpenGames: boolean
    ): Promise<{ build?: string; found: LobbyListings }> {
        const listings = new Map<string, LobbyListing>()
        const open = new Map<string, Game>()
        let build: string | undefined
        let cursor = '0'
        do {
            const reply = await this.command((client) =>
                client.hScan(key, cursor, {
                    MATCH: firstCharacterPattern([
                        BUILD_FIELD,
                        LISTING_PREFIX,
                        ...(withOpenGames ? [CARD_PREFIXES.open] : [])
                    ]),
                    COUNT: SCAN_COUNT
                })
            )
            cursor = reply.cursor
            for (const { field, value } of reply.entries) {
                if (field === BUILD_FIELD) {
                    build = value
                } else if (field.startsWith(LISTING_PREFIX)) {
                    const listing = this.restoreListing(value)
                    listings.set(listing.id, listing)
                } else if (withOpenGames && field.startsWith(CARD_PREFIXES.open)) {
                    const game = this.restore(value)
                    open.set(game.id, game)
                }
            }
        } while (cursor !== '0')
        return {
            build,
            found: {
                listings: [...listings.values()],
                open: [...open.values()].sort((a, b) => this.compareOpen(a, b))
            }
        }
    }

    private async whileAvailable<T>(scopeId: string, read: () => Promise<T>): Promise<T> {
        try {
            return await read()
        } catch (error) {
            if (!isCacheUnavailable(error)) throw error
            console.warn('Activity cache unavailable', { scope: this.scope.name, scopeId, error })
            throw new ActivityUnavailableError(scopeId, error)
        }
    }

    private buildDeadline(): number {
        return Date.now() + BUILD_SECONDS * 1000
    }

    private async whenReady(
        scopeId: string,
        source: ActivitySource,
        deadline: number
    ): Promise<string> {
        const key = this.scope.key(scopeId)
        let wait = FIRST_WAIT_MS
        for (;;) {
            const meta = await this.command((client) => client.hGet(key, 'meta'))
            if (meta === 'ready') return key
            if (Date.now() >= deadline) throw new ActivityUnavailableError(scopeId)
            if (!meta) {
                await this.buildOnce(scopeId, source)
            } else {
                await delay(wait)
                wait = Math.min(wait * 2, LONGEST_WAIT_MS)
            }
        }
    }

    // A change that may not have landed drops the scope's hash, so the next read rebuilds it
    // instead of revision counters confirming a stale list until the hash expires.
    async applyChange(before: Game | undefined, after: Game | undefined): Promise<void> {
        const game = after ?? before
        if (!game) return
        const scopeId = this.scopeIdOf(game)
        if (!scopeId) return
        const placement = this.placement(after)
        if (placement === 'none' && this.placement(before) === 'none') return
        try {
            await measure(`${this.scope.name}Activity.applyChange`, () =>
                this.command((client) =>
                    client.eval(APPLY_CHANGE, {
                        keys: [this.scope.key(scopeId)],
                        arguments: [
                            String(this.scope.finishedLimit),
                            this.servesLobbyArgument(),
                            ...this.entry(
                                after ?? game,
                                placement,
                                after ? this.version(after) : Number.MAX_SAFE_INTEGER
                            )
                        ]
                    })
                )
            )
        } catch (error) {
            console.error('Activity update failed', {
                scope: this.scope.name,
                scopeId,
                gameId: game.id,
                error
            })
            await this.discard(scopeId)
        }
    }

    private async discard(scopeId: string): Promise<void> {
        try {
            await this.command((client) => client.del(this.scope.key(scopeId)))
        } catch (error) {
            console.error('Stale activity not discarded', {
                scope: this.scope.name,
                scopeId,
                error
            })
        }
    }

    private scopeIdOf(game: Game): string | undefined {
        return this.scope.gameField ? game[this.scope.gameField] : SITE_ACTIVITY_ID
    }

    private servesLobbyArgument(): string {
        return this.scope.servesLobby ? '1' : '0'
    }

    private async readOrBuild(scopeId: string, source: ActivitySource) {
        const key = this.scope.key(scopeId)
        let wait = FIRST_WAIT_MS
        const deadline = this.buildDeadline()
        for (;;) {
            const fields = await this.command((client) => client.hGetAll(key))
            if (fields.meta === 'ready') return this.activity(fields)
            if (fields.meta === undefined) {
                const built = await this.buildOnce(scopeId, source)
                if (built) return built
            } else {
                if (Date.now() >= deadline) throw new ActivityUnavailableError(scopeId)
                await delay(wait)
                wait = Math.min(wait * 2, LONGEST_WAIT_MS)
            }
        }
    }

    /** Shares one rebuild among this instance's requests; undefined when another instance won. */
    private async buildOnce(scopeId: string, source: ActivitySource) {
        const running = this.builds.get(scopeId)
        if (running) return running
        const build = this.build(scopeId, source).finally(() => this.builds.delete(scopeId))
        this.builds.set(scopeId, build)
        return build
    }

    private async build(
        scopeId: string,
        source: ActivitySource
    ): Promise<SeriesActivity | undefined> {
        const key = this.scope.key(scopeId)
        const meta = `building:${nanoid()}`
        try {
            const claimed: unknown = await this.command((client) =>
                client.eval(BEGIN_BUILD, { keys: [key], arguments: [meta, String(BUILD_SECONDS)] })
            )
            if (claimed !== meta) return undefined
            const [open, inProgress, recentlyFinished] = await measure(
                `${this.scope.name}Activity.build`,
                () =>
                    Promise.all([
                        this.scope.listsOpenGames ? source.findOpenCandidates(scopeId) : [],
                        source.findInProgressCandidates(scopeId),
                        this.findRecentlyFinished(scopeId, source)
                    ])
            )
            const listedOpen = open.filter((game) => this.placement(game) === 'open')
            const listedInProgress = inProgress.filter(
                (game) => this.placement(game) === 'inProgress'
            )
            const completed: unknown = await this.command((client) =>
                client.eval(COMPLETE_BUILD, {
                    keys: [key],
                    arguments: [
                        meta,
                        String(READY_SECONDS),
                        String(this.scope.finishedLimit),
                        this.servesLobbyArgument(),
                        ...[...listedOpen, ...listedInProgress, ...recentlyFinished].flatMap(
                            (game) => this.entry(game, this.placement(game), this.version(game))
                        )
                    ]
                })
            )
            if (completed === 1)
                return this.activity(await this.command((client) => client.hGetAll(key)))
            console.warn('Activity rebuild outlived its claim', { scope: this.scope.name, scopeId })
            return {
                open: listedOpen.toSorted((a, b) => this.compareOpen(a, b)),
                inProgress: listedInProgress.toSorted((a, b) => this.compareInProgress(a, b)),
                recentlyFinished
            }
        } catch (error) {
            this.abandonBuild(scopeId, key, meta)
            throw error
        }
    }

    /** Not awaited, so a stalled Redis cannot hold back the rebuild's own failure. */
    private abandonBuild(scopeId: string, key: string, meta: string): void {
        this.command((client) =>
            client.eval(ABANDON_BUILD, { keys: [key], arguments: [meta] })
        ).catch((abandonError: unknown) => {
            console.error('Activity rebuild claim not released', {
                scope: this.scope.name,
                scopeId,
                abandonError
            })
        })
    }

    // Fails at once while the client reconnects instead of joining its offline queue. node-redis
    // drops a timed-out command only before writing it; a written command waits for its reply as
    // long as the socket lives, so the race bounds that too.
    private async command<T>(send: (client: RedisClientType) => Promise<T>): Promise<T> {
        if (!this.client.isReady) throw new ClientOfflineError()
        const settled = new AbortController()
        try {
            return await Promise.race([
                send(this.boundedClient),
                delay(this.commandTimeoutMs, undefined, { signal: settled.signal }).then(() => {
                    throw new TimeoutError()
                })
            ])
        } finally {
            settled.abort()
        }
    }

    private async findRecentlyFinished(scopeId: string, source: ActivitySource) {
        const listed: Game[] = []
        let after: Game | undefined
        const { finishedLimit } = this.scope
        for (;;) {
            const limit = Math.max(finishedLimit - listed.length, MIN_FINISHED_PAGE)
            const page = await source.findFinishedCandidates(scopeId, after, limit)
            listed.push(...page.filter((game) => this.placement(game) === 'finished'))
            after = page.at(-1)
            if (page.length < limit || listed.length >= finishedLimit)
                return listed.slice(0, finishedLimit)
        }
    }

    private activity(fields: Record<string, string>): SeriesActivity {
        const cards = (prefix: string) =>
            Object.entries(fields).flatMap(([field, card]) =>
                field.startsWith(prefix) ? [this.restore(card)] : []
            )
        const finishedById = new Map(cards('f:').map((game) => [game.id, game]))
        const ranks: unknown = JSON.parse(fields.order ?? '[]')
        Value.Assert(FinishedRanks, ranks)
        return {
            open: cards('o:').sort((a, b) => this.compareOpen(a, b)),
            inProgress: cards('a:').sort((a, b) => this.compareInProgress(a, b)),
            recentlyFinished: ranks.flatMap((rank) => {
                const game = finishedById.get(rank.slice(16))
                return game ? [game] : []
            })
        }
    }

    private compareOpen(a: Game, b: Game): number {
        return b.createdAt.getTime() - a.createdAt.getTime() || this.compareIds(a, b)
    }

    private compareInProgress(a: Game, b: Game): number {
        return lastMoveAt(b).getTime() - lastMoveAt(a).getTime() || this.compareIds(a, b)
    }

    private compareIds(a: Game, b: Game): number {
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    }

    private placement(game: Game | undefined): Placement {
        if (!game || game.deleted || !isListedPublicGame(game)) return 'none'
        if (game.status === GameStatus.Started) return 'inProgress'
        if (game.status === GameStatus.Finished) return 'finished'
        if (this.scope.listsOpenGames && game.status === GameStatus.WaitingForPlayers) return 'open'
        return 'none'
    }

    private version(game: Game): number {
        return game.updatedAt?.getTime() ?? 0
    }

    private entry(game: Game, placement: Placement, version: number): string[] {
        const listed = placement !== 'none'
        return [
            game.id,
            String(version),
            placement,
            listed ? JSON.stringify(omitGameState(game)) : '',
            `${String(game.finishedAt?.getTime() ?? 0).padStart(15, '0')}:${game.id}`,
            listed && this.scope.servesLobby ? JSON.stringify(lobbyListing(game, placement)) : ''
        ]
    }

    private restoreListing(value: string): LobbyListing {
        const listing: unknown = JSON.parse(value)
        if (!LobbyListingValidator.Check(listing)) throw new Error('Invalid Lobby listing')
        return listing
    }

    // Cards were valid Games when written, so only their dates need restoring before the check.
    private restore(card: string): Game {
        const game: unknown = JSON.parse(card)
        reviveGameDates(game)
        if (!GameValidator.Check(game)) throw new Error('Invalid activity card')
        return game
    }
}

// Redis MATCH globs one pattern; fields are told apart by their first character.
function firstCharacterPattern(prefixes: readonly string[]): string {
    return `[${prefixes.map((prefix) => prefix[0]).join('')}]*`
}
