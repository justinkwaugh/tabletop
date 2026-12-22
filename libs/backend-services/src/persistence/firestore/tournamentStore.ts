import { FieldPath, Firestore, Transaction, type DocumentData } from '@google-cloud/firestore'
import {
    assert,
    assertExists,
    Game,
    GameStatus,
    GameResult,
    type CorrectTournamentResultRequest,
    Role,
    Tournament,
    TournamentSchedule,
    type TournamentTable,
    selfRegistrationKinds,
    UserStatus,
    type User,
    type TournamentListQuery,
    TournamentList,
    TournamentGameReference,
    type TournamentGameLink,
    tournamentAccountIds,
    tournamentEntrantIndex,
    ranksByAveragePlace,
    tournamentFinishingPlacesConsistent,
    tournamentFinishingWinners,
    tournamentGameFinishingPlaces,
    tournamentInPlay,
    tournamentTableId,
    tournamentTableReference,
    type TiebreakRule,
    type TournamentFinishingPlaces
} from '@tabletop/common'
import { requestForKey } from './cacheRequests.js'
import * as Value from 'typebox/value'
import * as Type from 'typebox'
import { nanoid } from 'nanoid'
import { RedisCacheService, type CacheWriteLocks } from '../../cache/cacheService.js'
import type { TournamentStore } from '../stores/tournamentStore.js'
import {
    StoredTournamentSchedule,
    storeTournamentSchedule,
    loadTournamentSchedule
} from '../model/storedTournamentSchedule.js'
import { TournamentError } from '../../competitions/tournamentError.js'
import { updateTournamentRegistration } from '../../competitions/tournamentRegistration.js'
import {
    withTournamentCredit,
    applyTournamentGameScore,
    finalizeTournament,
    createTournamentStandings
} from '../../competitions/tournamentScoring.js'
import { reserveTournamentTables } from '../../competitions/tournamentDispatch.js'

import { tournamentGameId } from '../../games/tournamentGames.js'
import {
    normalizeStoredConfig,
    type ConfigNormalizerLookup
} from '../../games/normalizeStoredConfig.js'
import { TournamentCacheKeys } from './tournamentCacheKeys.js'
import { authorizeCompetitionAccount } from './competitionAuthorization.js'

const ScoringGame = Type.Pick(Game, [
    'typeId',
    'players',
    'result',
    'winningPlayerIds',
    'finalScores',
    'status',
    'tournament'
])
const TournamentLinkGame = Type.Pick(Game, [
    'tournament',
    'result',
    'players',
    'winningPlayerIds',
    'finalScores',
    'status',
    'progress'
])

const CachedTournamentPage = Type.Object({ generation: Type.String(), page: TournamentList })

export class FirestoreTournamentStore implements TournamentStore {
    private readonly cacheKeys: TournamentCacheKeys
    private readonly configNormalizer: ConfigNormalizerLookup | undefined

    constructor(
        private readonly cache: RedisCacheService,
        private readonly firestore: Firestore,
        options: string | { cachePrefix?: string; configNormalizer?: ConfigNormalizerLookup } = {}
    ) {
        const cachePrefix =
            typeof options === 'string' ? options : (options.cachePrefix ?? 'tournaments:v1')
        this.configNormalizer = typeof options === 'string' ? undefined : options.configNormalizer
        this.cacheKeys = new TournamentCacheKeys(cachePrefix)
    }

    async create(tournament: Tournament, user: User | undefined): Promise<Tournament> {
        const created = await this.cache.lockWhileWriting(
            [this.cacheKeys.key('event', tournament.id)],
            (locks) =>
                this.firestore.runTransaction(async (transaction) => {
                    if (user) await this.authorize(transaction, user, true)
                    const ref = this.document(tournament.id)
                    const existing = this.parse((await transaction.get(ref)).data())
                    if (existing) {
                        Value.Assert(Tournament, existing)
                        if (existing.organizerId !== tournament.organizerId)
                            throw new TournamentError('Tournament ID is already in use')
                        if (
                            existing.name !== tournament.name ||
                            existing.description !== tournament.description ||
                            !Value.Equal(existing.rules, tournament.rules) ||
                            !Value.Equal(existing.format, tournament.format) ||
                            !Value.Equal(existing.league, tournament.league) ||
                            !Value.Equal(
                                existing.entrants.map((entrant) => entrant.userId),
                                tournament.entrants.map((entrant) => entrant.userId)
                            )
                        )
                            throw new TournamentError(
                                'Tournament ID is already in use with different settings'
                            )
                        return existing
                    }
                    await this.protectLists(locks, undefined, tournament)
                    transaction.create(ref, this.serialize(tournament))
                    return tournament
                })
        )
        return this.normalizeTournament(created)
    }

    async read(id: string): Promise<Tournament | undefined> {
        const tournament = await this.cache.cachingGet<Tournament>(
            this.cacheKeys.key('event', id),
            async () => this.parse((await this.document(id).get()).data())
        )
        return tournament && this.normalizeTournament(tournament)
    }

    async readMany(ids: string[]): Promise<(Tournament | undefined)[]> {
        if (!ids.length) return []
        const idsByKey = new Map(ids.map((id) => [this.cacheKeys.key('event', id), id]))
        const tournaments = await this.cache.cachingGetMulti<Tournament>(
            [...idsByKey.keys()],
            async (keys) => {
                const snapshots = await this.firestore.getAll(
                    ...keys.map((key) => this.document(requestForKey(idsByKey, key)))
                )
                return snapshots.map((snapshot) => this.parse(snapshot.data()))
            }
        )
        return tournaments.map((tournament) => tournament && this.normalizeTournament(tournament))
    }

    async readGameLinks(id: string): Promise<TournamentGameLink[]> {
        const [links] = await this.readGameLinksMany([id])
        return links
    }

    async readGameLinksMany(ids: string[]): Promise<TournamentGameLink[][]> {
        if (!ids.length) return []
        const idsByKey = new Map(ids.map((id) => [this.cacheKeys.key('games', id), id]))
        const links = await this.cache.cachingGetMulti<TournamentGameLink[]>(
            [...idsByKey.keys()],
            async (keys) => {
                const missing = keys.map((key) => requestForKey(idsByKey, key))
                const found = new Map<string, TournamentGameLink[]>(missing.map((id) => [id, []]))
                const chunks = Array.from({ length: Math.ceil(missing.length / 30) }, (_, index) =>
                    missing.slice(index * 30, index * 30 + 30)
                )
                const snapshots = await Promise.all(
                    chunks.map((chunk) =>
                        this.firestore
                            .collection('games')
                            .where('tournament.tournamentId', 'in', chunk)
                            .select(
                                'tournament',
                                'result',
                                'players',
                                'winningPlayerIds',
                                'finalScores',
                                'status',
                                'progress'
                            )
                            .get()
                    )
                )
                for (const snapshot of snapshots) {
                    for (const document of snapshot.docs) {
                        const data = document.data()
                        Value.Assert(TournamentLinkGame, data)
                        const reference = data.tournament
                        Value.Assert(TournamentGameReference, reference)
                        found.get(reference.tournamentId)?.push({
                            gameId: document.id,
                            stageId: reference.stageId,
                            tableId: reference.tableId,
                            ...(reference.attempt ? { attempt: reference.attempt } : {}),
                            userIds: data.players.flatMap((player) =>
                                player.userId ? [player.userId] : []
                            ),
                            ...(data.result
                                ? {
                                      result: data.result,
                                      winningUserIds: data.players
                                          .filter((player) =>
                                              data.winningPlayerIds.includes(player.id)
                                          )
                                          .map((player) => {
                                              assertExists(player.userId)
                                              return player.userId
                                          }),
                                      ...(data.finalScores
                                          ? {
                                                finishingPlaces: tournamentGameFinishingPlaces(
                                                    data,
                                                    data.finalScores
                                                )
                                            }
                                          : {})
                                  }
                                : data.progress
                                  ? { progress: data.progress }
                                  : {})
                        })
                    }
                }
                return missing.map((id) => this.latestAttempts(found.get(id) ?? []))
            }
        )
        return links.map((value) => {
            assertExists(value, 'Tournament game links could not be loaded')
            return value
        })
    }

    async list(user: User, query: TournamentListQuery): Promise<TournamentList> {
        const family = this.cacheKeys.listFamily(query.scope, query.scope === 'mine' ? user.id : '')
        const generation = await this.cache.cachingGet<string>(family, async () => nanoid())
        assertExists(generation, 'Tournament list cache generation is missing')
        const pageKey = this.cacheKeys.key('page', family, query.titleId ?? '', query.after ?? '')
        const cached = await this.cache.cacheGet(pageKey)
        if (
            cached.cached &&
            Value.Check(CachedTournamentPage, cached.value) &&
            cached.value.generation === generation
        )
            return this.normalizeTournamentList(cached.value.page)
        const page = await this.queryList(user, query)
        await this.cache.set(pageKey, { generation, page }).catch((error) => {
            console.error('Tournament list cache fill failed', error)
        })
        return this.normalizeTournamentList(page)
    }

    private async queryList(user: User, query: TournamentListQuery): Promise<TournamentList> {
        const collection = this.firestore.collection('tournaments')
        let request =
            query.scope === 'mine'
                ? collection.where('entrantIds', 'array-contains', user.id)
                : query.scope === 'inProgress'
                  ? collection.where('status', 'in', ['locked', 'inProgress'])
                  : collection.where('status', '==', query.scope)
        // League groups have assigned rosters and are listed only to their entrants.
        if (query.scope === 'inProgress' || query.scope === 'finished')
            request = request.where('rules.registration.kind', 'in', [...selfRegistrationKinds])
        if (query.titleId) request = request.where('rules.titleId', '==', query.titleId)
        request = request.orderBy(FieldPath.documentId())
        if (query.after) request = request.startAfter(query.after)
        const page = await request.limit(26).get()
        const selected = page.docs.slice(0, 25)
        const tournaments = selected.map((document) => {
            const tournament = this.parse(document.data())
            if (!tournament) throw new Error('Tournament disappeared from query results')
            return tournament
        })
        return { tournaments, ...(page.size > 25 ? { nextCursor: selected.at(-1)?.id } : {}) }
    }

    async update(
        id: string,
        user: User | undefined,
        administrative: boolean,
        change: (tournament: Tournament) => void
    ): Promise<Tournament> {
        const updated = await this.cache.lockWhileWriting(
            [this.cacheKeys.key('event', id)],
            (locks) =>
                this.firestore.runTransaction(async (transaction) => {
                    if (user) await this.authorize(transaction, user, administrative)
                    const ref = this.document(id)
                    const tournament = this.parse((await transaction.get(ref)).data())
                    if (!tournament) throw new TournamentError('Tournament not found', 404)
                    const before = structuredClone(tournament)
                    change(tournament)
                    if (!Value.Equal(before, tournament)) {
                        await this.protectLists(locks, before, tournament)
                        transaction.set(ref, this.serialize(tournament))
                    }
                    return tournament
                })
        )
        return this.normalizeTournament(updated)
    }

    async readSchedule(tournamentId: string, stageId: string): Promise<TournamentSchedule> {
        const [schedule] = await this.readSchedules([{ tournamentId, stageId }])
        return schedule
    }

    async readSchedules(
        references: { tournamentId: string; stageId: string }[]
    ): Promise<TournamentSchedule[]> {
        if (!references.length) return []
        const referencesByKey = new Map(
            references.map((reference) => [
                this.cacheKeys.key('schedule', reference.tournamentId, reference.stageId),
                reference
            ])
        )
        const stored = await this.cache.cachingGetMulti<StoredTournamentSchedule>(
            [...referencesByKey.keys()],
            async (keys) => {
                const snapshots = await this.firestore.getAll(
                    ...keys.map((key) => {
                        const { tournamentId, stageId } = requestForKey(referencesByKey, key)
                        return this.document(tournamentId).collection('schedules').doc(stageId)
                    })
                )
                return snapshots.map((snapshot) => {
                    const data = snapshot.data()
                    Value.Assert(StoredTournamentSchedule, data)
                    return data
                })
            }
        )
        return stored.map((value) => {
            assertExists(value, 'Committed tournament schedule is missing')
            return loadTournamentSchedule(value)
        })
    }

    async commitSchedule(
        schedule: TournamentSchedule,
        revision: number,
        user: User | undefined,
        now: number
    ): Promise<Tournament> {
        const stored = storeTournamentSchedule(schedule)
        const updated = await this.cache.lockWhileWriting(
            [
                this.cacheKeys.key('event', schedule.tournamentId),
                this.cacheKeys.key('schedule', schedule.tournamentId, schedule.stageId)
            ],
            (locks) =>
                this.firestore.runTransaction(async (transaction) => {
                    if (user) await this.authorize(transaction, user, true)
                    const ref = this.document(schedule.tournamentId)
                    const tournament = this.parse((await transaction.get(ref)).data())
                    if (!tournament) throw new TournamentError('Tournament not found', 404)
                    if (
                        tournament.stages.find((stage) => stage.id === schedule.stageId)
                            ?.scheduleId === schedule.id
                    )
                        return tournament
                    if (tournament.revision !== revision)
                        throw new TournamentError(
                            'The tournament changed. Preview its schedule again before saving.'
                        )
                    const before = structuredClone(tournament)
                    if (tournament.status === 'open') updateTournamentRegistration(tournament, now)
                    const stage = tournament.stages.find((stage) => stage.id === schedule.stageId)
                    if (
                        tournament.paused ||
                        tournament.status !== 'locked' ||
                        !stage ||
                        stage.status !== 'awaitingSchedule' ||
                        stage.rosterRevision !== schedule.rosterRevision
                    )
                        throw new TournamentError(
                            'The tournament changed. Preview its schedule again before saving.'
                        )
                    const dispatch = { reserved: [], active: [], finished: [] }
                    stage.dispatch = {
                        ...dispatch,
                        reserved: reserveTournamentTables(tournament, schedule, dispatch)
                    }
                    await this.protectLists(locks, before, tournament)
                    stage.standings = createTournamentStandings(tournament)
                    stage.status = 'scheduled'
                    stage.scheduleId = schedule.id
                    stage.scheduledAt = now
                    tournament.nextTaskAt = now
                    tournament.revision++
                    tournament.updatedAt = now
                    transaction.create(ref.collection('schedules').doc(stage.id), stored)
                    transaction.set(ref, this.serialize(tournament))
                    return tournament
                })
        )
        return this.normalizeTournament(updated)
    }

    async extendSchedule(
        tournamentId: string,
        scheduleId: string,
        knownTables: number,
        tables: TournamentTable[],
        now: number
    ): Promise<Tournament> {
        const read = await this.read(tournamentId)
        const stageId = read?.stages[0]?.id
        if (!stageId) throw new TournamentError('Tournament not found', 404)
        const updated = await this.cache.lockWhileWriting(
            [
                this.cacheKeys.key('event', tournamentId),
                this.cacheKeys.key('schedule', tournamentId, stageId)
            ],
            (locks) =>
                this.firestore.runTransaction(async (transaction) => {
                    const ref = this.document(tournamentId)
                    const scheduleRef = ref.collection('schedules').doc(stageId)
                    const [tournamentSnapshot, scheduleSnapshot] = await transaction.getAll(
                        ref,
                        scheduleRef
                    )
                    const tournament = this.parse(tournamentSnapshot.data())
                    if (!tournament) throw new TournamentError('Tournament not found', 404)
                    const stage = tournament.stages.find((value) => value.id === stageId)
                    const stored = scheduleSnapshot.data()
                    Value.Assert(StoredTournamentSchedule, stored)
                    const schedule = loadTournamentSchedule(stored)
                    if (
                        !stage?.dispatch ||
                        stage.scheduleId !== scheduleId ||
                        schedule.id !== scheduleId ||
                        !schedule.bracket ||
                        tournament.paused ||
                        !tournamentInPlay(tournament.status) ||
                        schedule.tables.length !== knownTables
                    )
                        return tournament
                    // The Bracket was read before this transaction: a player withdrawn since
                    // forfeits, so their Table is never added.
                    const withdrawn = new Set(
                        tournament.entrants
                            .filter((entrant) => entrant.withdrawn)
                            .map((entrant) => entrant.userId)
                    )
                    const added = tables.filter(
                        (table) => !table.entrantIds.some((id) => withdrawn.has(id))
                    )
                    if (!added.length) return tournament
                    const before = structuredClone(tournament)
                    schedule.tables.push(
                        ...added.map((table, index) => ({
                            ...table,
                            id: tournamentTableId(knownTables + index)
                        }))
                    )
                    stage.dispatch.reserved = reserveTournamentTables(
                        tournament,
                        schedule,
                        stage.dispatch
                    )
                    tournament.nextTaskAt = now
                    tournament.revision++
                    tournament.updatedAt = now
                    await this.protectLists(locks, before, tournament)
                    transaction.set(scheduleRef, storeTournamentSchedule(schedule))
                    transaction.set(ref, this.serialize(tournament))
                    return tournament
                })
        )
        return this.normalizeTournament(updated)
    }

    async correctResult(
        id: string,
        request: CorrectTournamentResultRequest,
        user: User,
        now: number
    ): Promise<Tournament> {
        const updated = await this.cache.lockWhileWriting(
            [this.cacheKeys.key('event', id)],
            (locks) =>
                this.firestore.runTransaction(async (transaction) => {
                    await this.authorize(transaction, user, true)
                    const ref = this.document(id)
                    const tournament = this.parse((await transaction.get(ref)).data())
                    if (!tournament) throw new TournamentError('Tournament not found', 404)
                    if (tournament.revision !== request.revision)
                        throw new TournamentError(
                            'The tournament changed. Reload before correcting its result.',
                            409
                        )
                    if (
                        tournament.format.kind !== 'mini' ||
                        !['inProgress', 'finished'].includes(tournament.status)
                    )
                        throw new TournamentError(
                            'Only an in-progress or finished mini tournament can be corrected'
                        )
                    const stage = tournament.stages[0]
                    if (!stage?.dispatch?.finished.includes(request.tableId) || !stage.standings)
                        throw new TournamentError('This table has no accepted result')
                    const gameId = tournamentGameId(
                        tournament,
                        tournamentTableReference(id, stage, request.tableId)
                    )
                    const game = (
                        await transaction.get(this.firestore.collection('games').doc(gameId))
                    ).data()
                    Value.Assert(ScoringGame, game)
                    if (
                        game.status !== GameStatus.Finished ||
                        !game.result ||
                        game.result === GameResult.Abandoned
                    )
                        throw new TournamentError('Only normally finished games can be corrected')
                    assertExists(game.tournament, 'Game has no tournament')
                    assert(game.tournament.scheduleId === stage.scheduleId, 'Game schedule changed')
                    const reason = request.reason.trim()
                    const seated = request.winningUserIds.map((userId) =>
                        this.seatedAccount(tournament, game, userId)
                    )
                    const winningUserIds = seated.filter((userId) => userId !== undefined)
                    if (
                        !reason ||
                        !winningUserIds.length ||
                        winningUserIds.length !== seated.length ||
                        new Set(winningUserIds).size !== winningUserIds.length
                    )
                        throw new TournamentError(
                            'Specify distinct players from this table and a reason'
                        )
                    const placement = ranksByAveragePlace(tournament.rules)
                    const finishingPlaces = placement
                        ? this.correctedPlaces(tournament, game, request, winningUserIds)
                        : undefined
                    if (!placement && request.finishingPlaces)
                        throw new TournamentError('This tournament scores wins only')
                    const prior = stage.corrections?.findLast(
                        (correction) => correction.tableId === request.tableId
                    )
                    applyTournamentGameScore(
                        tournament,
                        stage.standings,
                        prior ? withTournamentCredit(game, prior.winningUserIds) : game,
                        {
                            direction: -1,
                            correctedPlaces: placement
                                ? (prior?.finishingPlaces ?? this.gamePlaces(game))
                                : undefined
                        }
                    )
                    applyTournamentGameScore(
                        tournament,
                        stage.standings,
                        withTournamentCredit(game, winningUserIds),
                        { correctedPlaces: finishingPlaces }
                    )
                    stage.corrections ??= []
                    stage.corrections.push({
                        tableId: request.tableId,
                        winningUserIds,
                        ...(finishingPlaces ? { finishingPlaces } : {}),
                        administratorId: user.id,
                        reason,
                        createdAt: now
                    })
                    tournament.revision++
                    tournament.updatedAt = now
                    await this.protectLists(locks, tournament, tournament)
                    transaction.set(ref, this.serialize(tournament))
                    return tournament
                })
        )
        return this.normalizeTournament(updated)
    }

    async rebuildStandings(
        id: string,
        revision: number,
        user: User,
        now: number,
        tiebreakRule: TiebreakRule | undefined
    ): Promise<Tournament> {
        const updated = await this.cache.lockWhileWriting(
            [this.cacheKeys.key('event', id)],
            (locks) =>
                this.firestore.runTransaction(async (transaction) => {
                    await this.authorize(transaction, user, true)
                    const ref = this.document(id)
                    const tournament = this.parse((await transaction.get(ref)).data())
                    if (!tournament) throw new TournamentError('Tournament not found', 404)
                    if (tournament.revision !== revision)
                        throw new TournamentError(
                            'The tournament changed. Reload before rebuilding standings.',
                            409
                        )
                    if (
                        tournament.format.kind !== 'mini' ||
                        !['inProgress', 'finished'].includes(tournament.status)
                    )
                        throw new TournamentError(
                            'Only an in-progress or finished mini tournament has standings'
                        )
                    const stage = tournament.stages[0]
                    assertExists(stage?.dispatch, 'Tournament has no saved games')
                    const games = await transaction.get(
                        this.firestore
                            .collection('games')
                            .where('tournament.tournamentId', '==', id)
                            .where('tournament.stageId', '==', stage.id)
                            .select(
                                'typeId',
                                'players',
                                'result',
                                'winningPlayerIds',
                                'finalScores',
                                'status',
                                'tournament'
                            )
                    )
                    // A running event adopts its title's rule here; a finished one keeps its placements.
                    if (tiebreakRule && tournament.status !== 'finished')
                        tournament.rules.tiebreakRule = tiebreakRule
                    const standings = createTournamentStandings(tournament)
                    const finished: string[] = []
                    for (const document of games.docs) {
                        const game = document.data()
                        Value.Assert(ScoringGame, game)
                        assertExists(game.tournament, 'Game has no tournament')
                        assert(
                            game.tournament.scheduleId === stage.scheduleId,
                            'Game schedule changed'
                        )
                        if (
                            game.status !== GameStatus.Finished ||
                            !game.result ||
                            game.result === GameResult.Abandoned ||
                            stage.dispatch.voided?.includes(game.tournament.tableId)
                        )
                            continue
                        const correction = stage.corrections?.findLast(
                            (value) => value.tableId === game.tournament?.tableId
                        )
                        applyTournamentGameScore(
                            tournament,
                            standings,
                            correction
                                ? withTournamentCredit(game, correction.winningUserIds)
                                : game,
                            {
                                finalScores: game.finalScores,
                                correctedPlaces: correction?.finishingPlaces
                            }
                        )
                        finished.push(game.tournament.tableId)
                    }
                    const before = structuredClone(tournament)
                    stage.standings = standings
                    stage.dispatch.finished = finished.sort((a, b) => Number(a) - Number(b))
                    stage.dispatch.active = stage.dispatch.active.filter(
                        (id) => !finished.includes(id)
                    )
                    stage.dispatch.reserved = stage.dispatch.reserved.filter(
                        (id) => !finished.includes(id)
                    )
                    finalizeTournament(tournament, now)
                    tournament.revision++
                    tournament.updatedAt = now
                    await this.protectLists(locks, before, tournament)
                    transaction.set(ref, this.serialize(tournament))
                    return tournament
                })
        )
        return this.normalizeTournament(updated)
    }

    // A player may be named by any account of their place; the one seated at the Game counts.
    private seatedAccount(
        tournament: Tournament,
        game: Type.Static<typeof ScoringGame>,
        userId: string
    ): string | undefined {
        const place = tournamentEntrantIndex(tournament, userId)
        return game.players.find(
            (player) =>
                place >= 0 &&
                player.userId !== undefined &&
                tournamentEntrantIndex(tournament, player.userId) === place
        )?.userId
    }

    private correctedPlaces(
        tournament: Tournament,
        game: Type.Static<typeof ScoringGame>,
        request: CorrectTournamentResultRequest,
        winningUserIds: string[]
    ): TournamentFinishingPlaces {
        const places: TournamentFinishingPlaces = {}
        for (const [userId, place] of Object.entries(request.finishingPlaces ?? {})) {
            const seated = this.seatedAccount(tournament, game, userId)
            if (seated === undefined || places[seated] !== undefined)
                throw new TournamentError('Place every player at this table once')
            places[seated] = place
        }
        const winners = tournamentFinishingWinners(places)
        if (
            Object.keys(places).length !== game.players.length ||
            !tournamentFinishingPlacesConsistent(places) ||
            winners.length !== winningUserIds.length ||
            winningUserIds.some((userId) => !winners.includes(userId))
        )
            throw new TournamentError(
                'Place every player at this table once, with the winners first'
            )
        return places
    }

    private gamePlaces(game: Type.Static<typeof ScoringGame>): TournamentFinishingPlaces {
        assertExists(game.finalScores, 'A placement game records final scores')
        return tournamentGameFinishingPlaces(game, game.finalScores)
    }

    async administratorIds(): Promise<string[]> {
        const accounts = await this.firestore
            .collection('users')
            .where('roles', 'array-contains', Role.Admin)
            .get()
        return accounts.docs
            .filter((account) => account.data().status === UserStatus.Active)
            .map((account) => account.id)
    }

    // A restarted Table has a Game per attempt; only the latest one is the Table's Game.
    private latestAttempts(links: TournamentGameLink[]): TournamentGameLink[] {
        const latest = new Map<string, TournamentGameLink>()
        for (const link of links) {
            const key = JSON.stringify([link.stageId, link.tableId])
            const current = latest.get(key)
            if (!current || (link.attempt ?? 1) > (current.attempt ?? 1)) latest.set(key, link)
        }
        return [...latest.values()]
    }

    private async protectLists(
        locks: CacheWriteLocks,
        before: Tournament | undefined,
        after: Tournament
    ): Promise<void> {
        const keys = new Set([...this.cacheKeys.lists(before), ...this.cacheKeys.lists(after)])
        if (keys.size) await locks.addKeys([...keys])
    }

    private document(id: string) {
        return this.firestore.collection('tournaments').doc(id)
    }

    private serialize(tournament: Tournament) {
        return { ...tournament, entrantIds: tournamentAccountIds(tournament) }
    }

    private parse(data: DocumentData | undefined): Tournament | undefined {
        if (!data) return undefined
        delete data.entrantIds
        Value.Assert(Tournament, data)
        return data
    }

    private normalizeTournamentList(page: TournamentList): TournamentList {
        return {
            ...page,
            tournaments: page.tournaments.map((tournament) => this.normalizeTournament(tournament))
        }
    }

    private normalizeTournament(tournament: Tournament): Tournament {
        const titleId = tournament.rules.titleId
        const gameConfig = normalizeStoredConfig(
            titleId,
            tournament.rules.gameConfig,
            this.configNormalizer,
            `tournament ${tournament.id}`
        )
        const rules =
            gameConfig === tournament.rules.gameConfig
                ? tournament.rules
                : { ...tournament.rules, gameConfig }
        let format = tournament.format
        if (format.kind === 'knockout') {
            const deciderGameConfig = normalizeStoredConfig(
                titleId,
                format.deciderGameConfig,
                this.configNormalizer,
                `tournament ${tournament.id} decider`
            )
            if (deciderGameConfig !== format.deciderGameConfig) {
                format = { ...format, deciderGameConfig }
            }
        }
        if (rules === tournament.rules && format === tournament.format) return tournament
        return { ...tournament, rules, format }
    }

    private async authorize(transaction: Transaction, user: User, administrative: boolean) {
        await authorizeCompetitionAccount(this.firestore, transaction, user, administrative)
    }
}
