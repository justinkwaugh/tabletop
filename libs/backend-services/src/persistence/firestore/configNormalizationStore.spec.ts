import { describe, expect, it, vi } from 'vitest'
import * as Value from 'typebox/value'
import {
    Game,
    GameStatus,
    GameStorage,
    PlayerStatus,
    Role,
    tournamentTableId,
    UserStatus,
    type GameConfig,
    type League,
    type LeagueSeason,
    type Tournament,
    type User
} from '@tabletop/common'
import type { RedisCacheService } from '../../cache/cacheService.js'
import type { ActivityCache } from '../../games/activityCache.js'
import type { ConfigNormalizerLookup } from '../../games/normalizeStoredConfig.js'
import { tournamentGameId } from '../../games/tournamentGames.js'
import { storeTournamentSchedule } from '../model/storedTournamentSchedule.js'
import { FirestoreGameStore } from './gameStore.js'
import { FirestoreLeagueStore } from './leagueStore.js'
import { FirestoreTournamentStore } from './tournamentStore.js'

const admin: User = {
    id: 'admin-1',
    status: UserStatus.Active,
    roles: [Role.Admin],
    externalIds: []
}

function createFakeCache() {
    const entries = new Map<string, unknown>()
    const cache = {
        cachingGet: async <T>(key: string, produce: () => Promise<T | undefined>) => {
            if (entries.has(key)) return entries.get(key) as T
            const value = await produce()
            if (value !== undefined) entries.set(key, value)
            return value
        },
        cachingGetMulti: async <T>(
            keys: string[],
            produce: (missing: string[]) => Promise<(T | undefined)[]>
        ) => {
            const missing = keys.filter((key) => !entries.has(key))
            if (missing.length > 0) {
                const produced = await produce(missing)
                missing.forEach((key, index) => {
                    if (produced[index] !== undefined) entries.set(key, produced[index])
                })
            }
            return keys.map((key) => entries.get(key) as T | undefined)
        },
        cacheGet: async (key: string) =>
            entries.has(key)
                ? { cached: true, value: entries.get(key) }
                : { cached: false, value: undefined },
        set: async (key: string, value: unknown) => {
            entries.set(key, value)
        },
        lockWhileWriting: async <T>(
            keys: string[],
            writer: (locks: { addKeys: (more: string[]) => Promise<void> }) => Promise<T>
        ) => {
            const held = new Set(keys)
            const result = await writer({
                addKeys: async (more) => {
                    for (const key of more) held.add(key)
                }
            })
            for (const key of held) entries.delete(key)
            return result
        }
    }
    return { entries, cache: cache as unknown as RedisCacheService }
}

function makeLegacyTournament(): Tournament {
    return {
        id: 't-1',
        name: 'Legacy Cup',
        description: '',
        organizerId: admin.id,
        status: 'inProgress',
        revision: 1,
        createdAt: 1,
        updatedAt: 1,
        publishedAt: 1,
        lockedAt: 1,
        entrants: [
            { userId: 'u-1', joinedAt: 1 },
            { userId: 'u-2', joinedAt: 1 }
        ],
        stages: [
            {
                id: 'stage-1',
                status: 'scheduled',
                rosterRevision: 1,
                scheduleId: 'sched-1',
                createdAt: 1,
                scheduledAt: 1,
                dispatch: { reserved: [tournamentTableId(0)], active: [], finished: [] }
            }
        ],
        format: {
            kind: 'knockout',
            stages: [{ id: 'stage-1', name: 'Bracket', gamesPerEntrant: 1 }],
            deciderGameConfig: { legacyFlag: true }
        },
        rules: {
            titleId: 'legacy-title',
            tableSize: 2,
            concurrency: 1,
            gameConfig: { legacyFlag: true },
            scoring: 'splitWinsV1',
            registration: { kind: 'whenFull', capacity: 2 }
        }
    }
}

function makeLegacyLeague(): League {
    return {
        id: 'l-1',
        name: 'Legacy League',
        description: '',
        organizerId: admin.id,
        status: 'active',
        shape: 'ladder',
        currentSeason: 1,
        revision: 1,
        createdAt: 1,
        updatedAt: 1,
        signUp: { opensAutomatically: false, days: 7 },
        rules: {
            titleId: 'legacy-title',
            tableSize: 2,
            sizes: { groupSize: 4, bottomMinimum: 2, bottomMaximum: 6 },
            concurrency: 1,
            gamesPerEntrant: 1,
            gameConfig: { legacyFlag: true },
            scoring: 'splitWinsV1'
        }
    }
}

function makeLegacyLeagueSeason(): LeagueSeason {
    return {
        leagueId: 'l-1',
        number: 1,
        status: 'inProgress',
        seeding: false,
        shape: 'ladder',
        rules: {
            titleId: 'legacy-title',
            tableSize: 2,
            sizes: { groupSize: 4, bottomMinimum: 2, bottomMaximum: 6 },
            concurrency: 1,
            gamesPerEntrant: 1,
            gameConfig: { legacyFlag: true },
            scoring: 'splitWinsV1'
        },
        seed: 7,
        signUpClosesAt: 100,
        heldPlaces: [],
        confirmedIds: [],
        newEntrants: [],
        revision: 1,
        createdAt: 1,
        updatedAt: 1
    }
}

describe('store config normalization invariants', () => {
    it('FirestoreTournamentStore normalizes once on read and does not rewrite legacy configs on unrelated updates', async () => {
        const storedDocs = new Map<string, Record<string, unknown>>([
            [
                'tournaments/t-1',
                { ...structuredClone(makeLegacyTournament()), entrantIds: ['u-1', 'u-2'] }
            ]
        ])
        const setCalls: Record<string, unknown>[] = []
        const makeRef = (path: string) => ({
            path,
            get: async () => ({
                exists: storedDocs.has(path),
                data: () => structuredClone(storedDocs.get(path))
            }),
            collection: (sub: string) => ({ doc: (id: string) => makeRef(`${path}/${sub}/${id}`) })
        })
        const firestore = {
            collection: (name: string) => ({ doc: (id: string) => makeRef(`${name}/${id}`) }),
            runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
                fn({
                    get: async (ref: ReturnType<typeof makeRef>) => ref.get(),
                    set: (ref: ReturnType<typeof makeRef>, data: Record<string, unknown>) => {
                        setCalls.push(structuredClone(data))
                        storedDocs.set(ref.path, structuredClone(data))
                    }
                })
        }

        const normalizeConfig = vi.fn((config: GameConfig) =>
            config.legacyFlag ? { modernFlag: true } : config
        )
        const lookup: ConfigNormalizerLookup = (titleId) =>
            titleId === 'legacy-title' ? { normalizeConfig } : undefined
        const { entries, cache } = createFakeCache()
        const store = new FirestoreTournamentStore(cache, firestore as never, {
            cachePrefix: 'tournaments:test',
            configNormalizer: lookup
        })

        // 1. Cache miss normalizes rules.gameConfig and deciderGameConfig once each (not twice)
        const firstRead = await store.read('t-1')
        expect(firstRead?.rules.gameConfig).toEqual({ modernFlag: true })
        expect(firstRead?.format.kind === 'knockout' && firstRead.format.deciderGameConfig).toEqual(
            { modernFlag: true }
        )
        expect(normalizeConfig).toHaveBeenCalledTimes(2)
        // Cached object remains raw and unmutated
        const cachedRaw = entries.get('tournaments:test:["event","t-1"]') as Tournament
        expect(cachedRaw.rules.gameConfig).toEqual({ legacyFlag: true })

        // 2. Unrelated update returns normalized config but writes the untouched legacy config to Firestore
        const updated = await store.update('t-1', undefined, false, (tournament) => {
            tournament.paused = true
        })
        expect(updated.paused).toBe(true)
        expect(updated.rules.gameConfig).toEqual({ modernFlag: true })
        expect(setCalls).toHaveLength(1)
        expect((setCalls[0].rules as { gameConfig: GameConfig }).gameConfig).toEqual({
            legacyFlag: true
        })
        expect((setCalls[0].format as { deciderGameConfig: GameConfig }).deciderGameConfig).toEqual(
            { legacyFlag: true }
        )
    })

    it('FirestoreLeagueStore normalizes league and season configs on read and does not rewrite legacy configs on unrelated updates', async () => {
        const storedDocs = new Map<string, Record<string, unknown>>([
            ['leagues/l-1', structuredClone(makeLegacyLeague())],
            ['leagues/l-1/seasons/1', structuredClone(makeLegacyLeagueSeason())]
        ])
        const setCalls: { path: string; data: Record<string, unknown> }[] = []
        const makeRef = (path: string) => ({
            path,
            get: async () => ({
                exists: storedDocs.has(path),
                data: () => structuredClone(storedDocs.get(path))
            }),
            collection: (sub: string) => ({ doc: (id: string) => makeRef(`${path}/${sub}/${id}`) })
        })
        const firestore = {
            collection: (name: string) => ({ doc: (id: string) => makeRef(`${name}/${id}`) }),
            getAll: async (...refs: ReturnType<typeof makeRef>[]) =>
                Promise.all(refs.map((ref) => ref.get())),
            runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
                fn({
                    get: async (ref: ReturnType<typeof makeRef>) => ref.get(),
                    set: (ref: ReturnType<typeof makeRef>, data: Record<string, unknown>) => {
                        setCalls.push({ path: ref.path, data: structuredClone(data) })
                        storedDocs.set(ref.path, structuredClone(data))
                    }
                })
        }

        const normalizeConfig = vi.fn((config: GameConfig) =>
            config.legacyFlag ? { modernFlag: true } : config
        )
        const lookup: ConfigNormalizerLookup = (titleId) =>
            titleId === 'legacy-title' ? { normalizeConfig } : undefined
        const { entries, cache } = createFakeCache()
        const store = new FirestoreLeagueStore(cache, firestore as never, {
            cachePrefix: 'leagues:test',
            configNormalizer: lookup
        })

        // 1. League read normalizes once and keeps cache raw
        const firstRead = await store.read('l-1')
        expect(firstRead?.rules.gameConfig).toEqual({ modernFlag: true })
        expect(normalizeConfig).toHaveBeenCalledTimes(1)
        const cachedRaw = entries.get('leagues:test:["league","l-1"]') as League
        expect(cachedRaw.rules.gameConfig).toEqual({ legacyFlag: true })

        // 2. Season read normalizes once and keeps cache raw
        const firstSeason = await store.readSeason('l-1', 1)
        expect(firstSeason?.rules.gameConfig).toEqual({ modernFlag: true })
        expect(normalizeConfig).toHaveBeenCalledTimes(2)
        const cachedSeasonRaw = entries.get('leagues:test:["season","l-1","1"]') as LeagueSeason
        expect(cachedSeasonRaw.rules.gameConfig).toEqual({ legacyFlag: true })

        // 3. Unrelated season update returns normalized config without rewriting legacy config
        const updatedSeason = await store.updateSeason('l-1', 1, (season) => {
            season.updatedAt = 2
        })
        expect(updatedSeason?.updatedAt).toBe(2)
        expect(updatedSeason?.rules.gameConfig).toEqual({ modernFlag: true })
        expect(setCalls).toHaveLength(1)
        expect(setCalls[0].path).toBe('leagues/l-1/seasons/1')
        expect((setCalls[0].data.rules as { gameConfig: GameConfig }).gameConfig).toEqual({
            legacyFlag: true
        })

        // 4. Unrelated league update returns normalized league + season without rewriting either legacy config
        const { league: updated, season: returnedSeason } = await store.update(
            'l-1',
            undefined,
            false,
            ({ league }) => {
                league.description = 'Updated description'
            }
        )
        expect(updated.description).toBe('Updated description')
        expect(updated.rules.gameConfig).toEqual({ modernFlag: true })
        expect(returnedSeason?.rules.gameConfig).toEqual({ modernFlag: true })
        expect(setCalls).toHaveLength(2)
        expect(setCalls[1].path).toBe('leagues/l-1')
        expect((setCalls[1].data.rules as { gameConfig: GameConfig }).gameConfig).toEqual({
            legacyFlag: true
        })
    })

    it('FirestoreGameStore.createGame accepts normalized game.config against a legacy stored tournament', async () => {
        const tournament = makeLegacyTournament()
        const schedule = storeTournamentSchedule({
            id: 'sched-1',
            version: 1,
            seed: 42,
            tournamentId: 't-1',
            stageId: 'stage-1',
            rosterRevision: 1,
            entrantIds: ['u-1', 'u-2'],
            tableSize: 2,
            gamesPerEntrant: 1,
            concurrency: 1,
            quality: {
                opponentCounts: [{ games: 1, pairs: 1 }],
                repeatedTables: 0,
                openingTables: 1,
                openingEntrants: 2
            },
            tables: [
                {
                    id: tournamentTableId(0),
                    entrantIds: ['u-1', 'u-2']
                }
            ]
        })
        const docs = new Map<string, Record<string, unknown>>([
            ['tournaments/t-1', { ...structuredClone(tournament), entrantIds: ['u-1', 'u-2'] }],
            ['tournaments/t-1/schedules/stage-1', structuredClone(schedule)],
            [
                'users/u-1',
                { id: 'u-1', status: UserStatus.Active, roles: [Role.User], externalIds: [] }
            ],
            [
                'users/u-2',
                { id: 'u-2', status: UserStatus.Active, roles: [Role.User], externalIds: [] }
            ]
        ])
        const createdDocs = new Map<string, unknown>()
        const makeDocRef = (path: string) => ({
            path,
            get: async () => ({
                exists: docs.has(path),
                data: () => structuredClone(docs.get(path))
            }),
            collection: (sub: string) => ({
                withConverter: () => ({ doc: (id: string) => makeDocRef(`${path}/${sub}/${id}`) }),
                doc: (id: string) => makeDocRef(`${path}/${sub}/${id}`)
            })
        })
        const firestore = {
            collection: (name: string) => ({
                withConverter: () => ({
                    firestore,
                    doc: (id: string) => makeDocRef(`${name}/${id}`)
                }),
                doc: (id: string) => makeDocRef(`${name}/${id}`)
            }),
            runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
                fn({
                    get: async (ref: ReturnType<typeof makeDocRef>) => ref.get(),
                    getAll: async (...refs: ReturnType<typeof makeDocRef>[]) =>
                        Promise.all(refs.map((ref) => ref.get())),
                    create: (ref: ReturnType<typeof makeDocRef>, data: unknown) => {
                        createdDocs.set(ref.path, structuredClone(data))
                    },
                    update: () => {}
                })
        }

        const lookup: ConfigNormalizerLookup = (titleId) =>
            titleId === 'legacy-title'
                ? {
                      normalizeConfig: (config) =>
                          config.legacyFlag ? { modernFlag: true } : config
                  }
                : undefined
        const { cache } = createFakeCache()
        const store = new FirestoreGameStore(cache, firestore as never, {
            configNormalizer: lookup
        })
        vi.spyOn(
            store as unknown as { refillGameCache: (id: string) => void },
            'refillGameCache'
        ).mockImplementation(() => {})

        const reference = {
            tournamentId: 't-1',
            stageId: 'stage-1',
            scheduleId: 'sched-1',
            tableId: tournamentTableId(0)
        }
        const gameId = tournamentGameId(tournament, reference)
        const game = Value.Create(Game)
        game.id = gameId
        game.typeId = 'legacy-title'
        game.ownerId = admin.id
        game.isPublic = true
        game.hotseat = false
        game.deleted = false
        game.storage = GameStorage.Remote
        game.status = GameStatus.Started
        game.config = { modernFlag: true }
        game.tournament = reference
        game.players = [
            { id: 'p-1', userId: 'u-1', name: 'A', isHuman: true, status: PlayerStatus.Joined },
            { id: 'p-2', userId: 'u-2', name: 'B', isHuman: true, status: PlayerStatus.Joined }
        ]
        game.state = {
            id: 'state-1',
            gameId,
            actionCount: 0,
            actionChecksum: 0,
            prng: { seed: 1, invocations: 0 },
            activePlayerIds: ['p-1'],
            winningPlayerIds: [],
            players: [],
            turnManager: { turns: [], turnOrder: ['p-1', 'p-2'] },
            machineState: 'playing'
        } as unknown as Game['state']

        const created = await store.createGame(game)
        expect(created.id).toBe(gameId)
        expect(created.config).toEqual({ modernFlag: true })
        expect(createdDocs.has(`games/${gameId}`)).toBe(true)
    })

    it('FirestoreGameStore.findLobbyCards normalizes configs without running Value.Convert or Value.Default', async () => {
        const game = Value.Create(Game)
        game.id = 'g-1'
        game.typeId = 'legacy-title'
        game.config = { legacyFlag: true }
        const siteActivity = {
            scope: { name: 'site', gameField: undefined },
            cards: async () => [game]
        } as unknown as ActivityCache
        const firestore = {
            collection: () => ({ withConverter: () => ({}) })
        }
        const lookup: ConfigNormalizerLookup = (titleId) =>
            titleId === 'legacy-title'
                ? {
                      normalizeConfig: (config) =>
                          config.legacyFlag ? { modernFlag: true } : config
                  }
                : undefined
        const { cache } = createFakeCache()
        const store = new FirestoreGameStore(cache, firestore as never, {
            siteActivity,
            configNormalizer: lookup
        })

        const fullNormalizeSpy = vi.spyOn(
            store as unknown as { normalizeGame: (value: Game) => Game },
            'normalizeGame'
        )
        const cards = await store.findLobbyCards({ kind: 'site' }, 'inProgress', ['g-1'], 'b1')
        expect(cards).toHaveLength(1)
        expect(cards[0].config).toEqual({ modernFlag: true })
        expect(fullNormalizeSpy).not.toHaveBeenCalled()
    })
})
