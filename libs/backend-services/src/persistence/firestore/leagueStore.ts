import { Firestore, type DocumentData } from '@google-cloud/firestore'
import {
    assert,
    assertExists,
    League,
    LeagueSeason,
    type LeagueState,
    type User
} from '@tabletop/common'
import { requestForKey } from './cacheRequests.js'
import * as Value from 'typebox/value'
import { RedisCacheService } from '../../cache/cacheService.js'
import { LeagueError } from '../../competitions/tournamentError.js'
import {
    normalizeStoredConfig,
    type ConfigNormalizerLookup
} from '../../games/normalizeStoredConfig.js'
import type { LeagueChange, LeagueStore } from '../stores/leagueStore.js'
import { authorizeCompetitionAccount } from './competitionAuthorization.js'

export class FirestoreLeagueStore implements LeagueStore {
    private readonly cachePrefix: string
    private readonly configNormalizer: ConfigNormalizerLookup | undefined

    constructor(
        private readonly cache: RedisCacheService,
        private readonly firestore: Firestore,
        options: string | { cachePrefix?: string; configNormalizer?: ConfigNormalizerLookup } = {}
    ) {
        if (typeof options === 'string') {
            this.cachePrefix = options
        } else {
            this.cachePrefix = options.cachePrefix ?? 'leagues:v1'
            this.configNormalizer = options.configNormalizer
        }
    }

    async create(league: League, user: User): Promise<League> {
        const created = await this.cache.lockWhileWriting(
            [this.key('league', league.id), this.key('list')],
            () =>
                this.firestore.runTransaction(async (transaction) => {
                    await authorizeCompetitionAccount(this.firestore, transaction, user, true)
                    const ref = this.document(league.id)
                    const existing = this.parseLeague((await transaction.get(ref)).data())
                    if (existing) {
                        if (
                            existing.organizerId !== league.organizerId ||
                            existing.name !== league.name ||
                            !Value.Equal(existing.rules, league.rules) ||
                            existing.shape !== league.shape
                        )
                            throw new LeagueError('League ID is already in use')
                        return existing
                    }
                    transaction.create(ref, league)
                    return league
                })
        )
        return this.normalizeLeague(created)
    }

    async read(id: string): Promise<League | undefined> {
        const league = await this.cache.cachingGet<League>(this.key('league', id), async () =>
            this.parseLeague((await this.document(id).get()).data())
        )
        return league && this.normalizeLeague(league)
    }

    async readSeasons(
        references: { leagueId: string; number: number }[]
    ): Promise<(LeagueSeason | undefined)[]> {
        if (!references.length) return []
        const referencesByKey = new Map(
            references.map((reference) => [
                this.key('season', reference.leagueId, String(reference.number)),
                reference
            ])
        )
        const seasons = await this.cache.cachingGetMulti<LeagueSeason>(
            [...referencesByKey.keys()],
            async (keys) => {
                const snapshots = await this.firestore.getAll(
                    ...keys.map((key) => {
                        const reference = requestForKey(referencesByKey, key)
                        return this.season(reference.leagueId, reference.number)
                    })
                )
                return snapshots.map((snapshot) => this.parseSeason(snapshot.data()))
            }
        )
        return seasons.map((season) => season && this.normalizeSeason(season))
    }

    async readSeason(id: string, number: number): Promise<LeagueSeason | undefined> {
        const [season] = await this.readSeasons([{ leagueId: id, number }])
        return season
    }

    async list(): Promise<League[]> {
        const leagues = await this.cache.cachingGet<League[]>(this.key('list'), async () => {
            const snapshot = await this.firestore.collection('leagues').get()
            return snapshot.docs.map((document) => {
                const league = this.parseLeague(document.data())
                assertExists(league, 'League disappeared from query results')
                return league
            })
        })
        return (leagues ?? []).map((league) => this.normalizeLeague(league))
    }

    async updateSeason(
        id: string,
        number: number,
        change: (season: LeagueSeason) => void
    ): Promise<LeagueSeason | undefined> {
        const updated = await this.cache.lockWhileWriting(
            [this.key('season', id, String(number))],
            () =>
                this.firestore.runTransaction(async (transaction) => {
                    const ref = this.season(id, number)
                    const season = this.parseSeason((await transaction.get(ref)).data())
                    if (!season) return undefined
                    const before = structuredClone(season)
                    change(season)
                    if (!Value.Equal(before, season)) transaction.set(ref, season)
                    return season
                })
        )
        return updated && this.normalizeSeason(updated)
    }

    async update(
        id: string,
        user: User | undefined,
        administrative: boolean,
        change: LeagueChange
    ): Promise<LeagueState> {
        const updated = await this.cache.lockWhileWriting([this.key('league', id)], (locks) =>
            this.firestore.runTransaction(async (transaction) => {
                if (user)
                    await authorizeCompetitionAccount(
                        this.firestore,
                        transaction,
                        user,
                        administrative
                    )
                const ref = this.document(id)
                const league = this.parseLeague((await transaction.get(ref)).data())
                if (!league) throw new LeagueError('League not found', 404)
                const seasonRef =
                    league.currentSeason === undefined
                        ? undefined
                        : this.season(id, league.currentSeason)
                if (league.currentSeason !== undefined)
                    await locks.addKeys([this.key('season', id, String(league.currentSeason))])
                const season = seasonRef
                    ? this.parseSeason((await transaction.get(seasonRef)).data())
                    : undefined
                if (seasonRef) assertExists(season, 'Current league season is missing')
                const before = structuredClone({ league, season })
                const next = change({ league, season })
                if (next) {
                    assert(
                        next.number === (league.currentSeason ?? -1) + 1,
                        'League seasons must open in order'
                    )
                    await locks.addKeys([this.key('season', id, String(next.number))])
                    league.currentSeason = next.number
                    transaction.create(this.season(id, next.number), next)
                }
                if (!Value.Equal(before.league, league)) {
                    await locks.addKeys([this.key('list')])
                    transaction.set(ref, league)
                }
                if (seasonRef && !Value.Equal(before.season, season))
                    transaction.set(seasonRef, season)
                return { league, season: next ?? season }
            })
        )
        return {
            ...updated,
            league: this.normalizeLeague(updated.league),
            season: updated.season && this.normalizeSeason(updated.season)
        }
    }

    private key(...parts: string[]): string {
        return `${this.cachePrefix}:${JSON.stringify(parts)}`
    }

    private document(id: string) {
        return this.firestore.collection('leagues').doc(id)
    }

    private season(id: string, number: number) {
        return this.document(id).collection('seasons').doc(String(number))
    }

    private parseLeague(data: DocumentData | undefined): League | undefined {
        if (!data) return undefined
        Value.Assert(League, data)
        return data
    }

    private normalizeLeague(league: League): League {
        const gameConfig = normalizeStoredConfig(
            league.rules.titleId,
            league.rules.gameConfig,
            this.configNormalizer,
            `league ${league.id}`
        )
        if (gameConfig === league.rules.gameConfig) return league
        return { ...league, rules: { ...league.rules, gameConfig } }
    }

    private parseSeason(data: DocumentData | undefined): LeagueSeason | undefined {
        if (!data) return undefined
        Value.Assert(LeagueSeason, data)
        return data
    }

    private normalizeSeason(season: LeagueSeason): LeagueSeason {
        const gameConfig = normalizeStoredConfig(
            season.rules.titleId,
            season.rules.gameConfig,
            this.configNormalizer,
            `league ${season.leagueId} season ${season.number}`
        )
        if (gameConfig === season.rules.gameConfig) return season
        return { ...season, rules: { ...season.rules, gameConfig } }
    }
}
