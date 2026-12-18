import { promisify } from 'node:util'
import { gunzip, gzip } from 'node:zlib'
import { RESP_TYPES, type RedisClientType } from 'redis'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, jsonDateReviver, type Visibility } from '@tabletop/common'
import { GameCacheKeys } from '../persistence/firestore/gameCacheKeys.js'
import { isCacheUnavailable } from '../cache/cacheService.js'

export interface ProjectedHistoryKey {
    readonly gameId: string
    readonly perspective: Visibility.Perspective
    readonly logicVersion: string
}

export interface CachedProjectedHistory {
    readonly actions: readonly GameAction[]
    save(tail: readonly GameAction[]): Promise<void>
}

const gzipAsync = promisify(gzip)
const gunzipAsync = promisify(gunzip)
const ttlSeconds = 7 * 24 * 60 * 60
const maxSegments = 32
// The key tracks the title logic; bump this when the backend changes the shape of a projected record.
const recordFormat = 1
const Segment = Type.Array(GameAction)
const segmentValidator = Compile(Segment)
const reviveSegmentDates = jsonDateReviver(Segment)

export class ProjectedHistoryCache {
    private readonly client

    constructor(client: RedisClientType) {
        this.client = client.withTypeMapping({ [RESP_TYPES.BLOB_STRING]: Buffer })
    }

    static keyFor({ gameId, perspective, logicVersion }: ProjectedHistoryKey): string {
        const perspectiveKey =
            perspective.kind === 'player' ? `player:${perspective.playerId}` : 'spectator'
        return GameCacheKeys.projectedHistory(gameId, perspectiveKey, logicVersion, recordFormat)
    }

    async read(
        key: ProjectedHistoryKey,
        actionIds: readonly string[]
    ): Promise<CachedProjectedHistory> {
        const redisKey = ProjectedHistoryCache.keyFor(key)
        const segments = await this.whileAvailable(() => this.client.lRange(redisKey, 0, -1), [])
        const decoded = await Promise.all(segments.map((segment) => this.decode(segment)))
        const actions: GameAction[] = []
        const accepted = decoded.every((records) => this.accept(records, actionIds, actions))
        const intact = accepted && segments.length > 0 && segments.length <= maxSegments
        return {
            actions,
            save: (tail) =>
                this.bestEffort(async () => {
                    if (intact && tail.length > 0) {
                        const encoded = await this.encode(tail)
                        await this.client
                            .multi()
                            .rPush(redisKey, encoded)
                            .expire(redisKey, ttlSeconds)
                            .exec()
                    } else if (!intact) {
                        const encoded = await this.encode([...actions, ...tail])
                        await this.client
                            .multi()
                            .del(redisKey)
                            .rPush(redisKey, encoded)
                            .expire(redisKey, ttlSeconds)
                            .exec()
                    } else {
                        await this.client.expire(redisKey, ttlSeconds)
                    }
                })
        }
    }

    async append(key: ProjectedHistoryKey, actions: readonly GameAction[]): Promise<void> {
        if (actions.length === 0) return
        const redisKey = ProjectedHistoryCache.keyFor(key)
        await this.bestEffort(async () => {
            const encoded = await this.encode(actions)
            await this.client.multi().rPushX(redisKey, encoded).expire(redisKey, ttlSeconds).exec()
        })
    }

    private accept(
        records: GameAction[] | undefined,
        actionIds: readonly string[],
        into: GameAction[]
    ): boolean {
        if (records === undefined) return false
        for (const record of records) {
            if (record.index !== into.length || record.id !== actionIds[into.length]) return false
            into.push(record)
        }
        return true
    }

    private async encode(actions: readonly GameAction[]): Promise<Buffer> {
        return await gzipAsync(JSON.stringify(actions))
    }

    private async decode(segment: Buffer): Promise<GameAction[] | undefined> {
        try {
            const parsed: unknown = JSON.parse((await gunzipAsync(segment)).toString())
            reviveSegmentDates(parsed)
            if (!segmentValidator.Check(parsed)) {
                throw Error('Projected history segment failed validation')
            }
            return parsed
        } catch (error) {
            console.warn('Unreadable projected history segment', error)
            return undefined
        }
    }

    private async whileAvailable<T>(command: () => Promise<T>, unavailable: T): Promise<T> {
        try {
            return await command()
        } catch (error) {
            if (!isCacheUnavailable(error)) throw error
            console.warn('Projected history cache unavailable', error)
            return unavailable
        }
    }

    private async bestEffort(write: () => Promise<unknown>): Promise<void> {
        try {
            await write()
        } catch (error) {
            console.error('Unable to store projected history', error)
        }
    }
}
