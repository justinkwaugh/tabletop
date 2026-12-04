import { beforeEach, expect, it, vi } from 'vitest'
import {
    NotificationChannel,
    NotificationEventType,
    TabletopApi,
    type NotificationListener
} from '@tabletop/frontend-components'
import {
    GameNotificationAction,
    GameResult,
    GameStatus,
    GameStorage,
    NotificationCategory,
    PlayerStatus,
    PlayerVoteKind,
    Role,
    UserStatus,
    type Game,
    type GameState,
    type Player,
    type UndoVote,
    type User
} from '@tabletop/common'
import { GameService } from './gameService.svelte.js'
import { stubLocalStorage } from '$lib/test/localStorageStub'

vi.mock('$env/static/public', () => ({
    PUBLIC_VAPID_KEY: '',
    PUBLIC_TIME_DIFFERENCE_STARTS_AT: ''
}))
vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidate: vi.fn(), invalidateAll: vi.fn() }))

const user: User = { id: 'user', status: UserStatus.Active, roles: [Role.User], externalIds: [] }

function game(id: string, overrides: Partial<Game> = {}): Game {
    return {
        id,
        name: id,
        typeId: 'test',
        ownerId: 'other',
        status: GameStatus.WaitingForPlayers,
        isPublic: false,
        deleted: false,
        hotseat: false,
        config: {},
        createdAt: new Date('2026-10-01'),
        winningPlayerIds: [],
        players: [
            {
                id: 'p1',
                userId: 'other',
                name: 'Other',
                status: PlayerStatus.Joined,
                isHuman: true
            },
            { id: 'p2', userId: 'user', name: 'User', status: PlayerStatus.Reserved, isHuman: true }
        ],
        ...overrides
    }
}

function fixture() {
    let listener: NotificationListener | undefined
    const api = new TabletopApi()
    const getMyGameList = vi.spyOn(api, 'getMyGameList')
    const service = new GameService(
        { getTitle: () => undefined, whenReady: async () => {} },
        { getSessionUser: () => user },
        { addListener: (value: NotificationListener) => (listener = value) },
        api
    )
    service.localGameStore.findGamesForUser = async () => []
    const olderResponse = Promise.withResolvers<Game[]>()
    getMyGameList.mockReturnValueOnce(
        olderResponse.promise.then((games) => ({ games, timeOffsets: {} }))
    )
    return {
        service,
        api,
        getMyGameList,
        olderResponse,
        notify: async (action: GameNotificationAction, notifiedGame: Game) =>
            listener?.({
                eventType: NotificationEventType.Data,
                channel: NotificationChannel.User,
                notification: {
                    id: 'notice',
                    type: NotificationCategory.Game,
                    action,
                    data: { game: notifiedGame }
                }
            })
    }
}

function names(service: GameService): string[] {
    return service.waitingGames.map((waiting) => waiting.name)
}

const earlier = new Date('2026-10-02T10:00:00Z')
const later = new Date('2026-10-02T11:00:00Z')
const earliest = new Date('2026-10-02T09:00:00Z')

const otherPlayer: Player = {
    id: 'p1',
    userId: 'other',
    name: 'Other',
    status: PlayerStatus.Joined,
    isHuman: true
}
const me: Player = {
    id: 'p2',
    userId: 'user',
    name: 'User',
    status: PlayerStatus.Joined,
    isHuman: true
}
const openSeat: Player = { id: 'p3', name: '', status: PlayerStatus.Open, isHuman: true }

function openGame(overrides: Partial<Game> = {}): Game {
    return game('g', { isPublic: true, players: [otherPlayer, openSeat], ...overrides })
}

function listedNames(service: GameService): string[] | undefined {
    return service.openGamesByTitleId.get('test')?.map(({ name }) => name)
}

const vote: UndoVote = {
    id: 'v',
    kind: PlayerVoteKind.Undo,
    initiatorPlayerId: 'p1',
    targetActionId: 'a1',
    targetActionIndex: 1,
    approvingPlayerIds: ['p1', 'p2']
}

beforeEach(() => {
    stubLocalStorage()
})

it('keeps a game created while an older list response is in flight', async () => {
    const { service, getMyGameList, olderResponse, notify } = fixture()
    const loading = service.loadGames()
    await notify(GameNotificationAction.Create, game('new'))
    olderResponse.resolve([])
    await loading

    expect(getMyGameList).toHaveBeenCalledOnce()
    expect(names(service)).toEqual(['new'])
})

it('keeps an update newer than the list response', async () => {
    const { service, olderResponse, notify } = fixture()
    const loading = service.loadGames()
    await notify(GameNotificationAction.Update, game('g', { name: 'renamed', updatedAt: later }))
    olderResponse.resolve([game('g', { name: 'original', updatedAt: earlier })])
    await loading

    expect(names(service)).toEqual(['renamed'])
})

it('keeps the list response when it is newer than an update', async () => {
    const { service, olderResponse, notify } = fixture()
    const loading = service.loadGames()
    await notify(GameNotificationAction.Update, game('g', { name: 'stale', updatedAt: earlier }))
    olderResponse.resolve([game('g', { name: 'current', updatedAt: later })])
    await loading

    expect(names(service)).toEqual(['current'])
})

it('keeps a deletion that arrives while the list response is in flight', async () => {
    const { service, olderResponse, notify } = fixture()
    const loading = service.loadGames()
    await notify(GameNotificationAction.Delete, game('gone'))
    olderResponse.resolve([game('gone'), game('kept')])
    await loading

    expect(names(service)).toEqual(['kept'])
})

it('does not refetch for game activity during the load', async () => {
    const { service, getMyGameList, olderResponse, notify } = fixture()
    const loading = service.loadGames()
    await notify(GameNotificationAction.AddActions, game('busy'))
    await notify(GameNotificationAction.Chat, game('busy'))
    olderResponse.resolve([game('busy')])
    await loading

    expect(getMyGameList).toHaveBeenCalledOnce()
})

it('fetches again when a load is requested while one is running', async () => {
    const { service, getMyGameList, olderResponse } = fixture()
    getMyGameList.mockResolvedValueOnce({ games: [game('later')], timeOffsets: {} })

    const first = service.loadGames()
    const second = service.loadGames()
    olderResponse.resolve([])
    await Promise.all([first, second])

    expect(getMyGameList).toHaveBeenCalledTimes(2)
    expect(names(service)).toEqual(['later'])
})

it('keeps a game removed by a newer update when an older update arrives after it', async () => {
    const { service, olderResponse, notify } = fixture()
    const loading = service.loadGames()
    const withoutUser = game('left', {
        updatedAt: later,
        players: [
            { id: 'p1', userId: 'other', name: 'Other', status: PlayerStatus.Joined, isHuman: true }
        ]
    })
    await notify(GameNotificationAction.Update, withoutUser)
    await notify(GameNotificationAction.Update, game('left', { updatedAt: earlier }))
    olderResponse.resolve([game('left', { updatedAt: new Date('2026-10-02T09:00:00Z') })])
    await loading

    expect(names(service)).toEqual([])
})

it('stores the list as replayed for the next page load', async () => {
    const { service, olderResponse, notify } = fixture()
    const loading = service.loadGames()
    await notify(GameNotificationAction.Update, game('g', { name: 'renamed', updatedAt: later }))
    olderResponse.resolve([game('g', { name: 'original', updatedAt: earlier })])
    await loading

    const stored = JSON.parse(localStorage.getItem('currentGames') ?? '{}')
    expect(stored.games.map((storedGame: Game) => storedGame.name)).toEqual(['renamed'])
})

function hotseat(id: string, overrides: Partial<Game> = {}): Game {
    return game(id, {
        ownerId: 'user',
        status: GameStatus.Started,
        hotseat: true,
        storage: GameStorage.Local,
        activePlayerIds: ['p1'],
        updatedAt: later,
        players: [
            { id: 'p1', userId: 'user', name: 'One', status: PlayerStatus.Joined, isHuman: true },
            { id: 'p2', userId: 'user', name: 'Two', status: PlayerStatus.Joined, isHuman: true }
        ],
        ...overrides
    })
}

function finalState(gameId: string): GameState {
    return {
        id: `${gameId}-state`,
        gameId,
        activePlayerIds: [],
        winningPlayerIds: ['p2'],
        actionCount: 22,
        players: [],
        actionChecksum: 0,
        prng: { seed: 1, invocations: 0 },
        machineState: 'ended',
        turnManager: { series: [], turnOrder: ['p1', 'p2'], turnCounts: {} },
        result: GameResult.Win
    }
}

it('lists a hotseat game saved as started after it ended as finished', async () => {
    const { service, olderResponse } = fixture()
    const ended = hotseat('ended', { activePlayerIds: [] })
    service.localGameStore.findGamesForUser = async () => [ended, hotseat('playing')]
    service.localGameStore.loadGameState = async (gameId) =>
        gameId === 'ended' ? finalState('ended') : undefined
    const loading = service.loadGames()
    olderResponse.resolve([])
    await loading

    expect(service.activeGames.map((active) => active.id)).toEqual(['playing'])
    expect(service.finishedLocalGames).toMatchObject([
        {
            id: 'ended',
            status: GameStatus.Finished,
            result: GameResult.Win,
            winningPlayerIds: ['p2'],
            finishedAt: later
        }
    ])
})

it('does not read the state of a hotseat game with a player to move', async () => {
    const { service, olderResponse } = fixture()
    service.localGameStore.findGamesForUser = async () => [hotseat('playing')]
    const loadGameState = vi.fn(async () => undefined)
    service.localGameStore.loadGameState = loadGameState
    const loading = service.loadGames()
    olderResponse.resolve([])
    await loading

    expect(loadGameState).not.toHaveBeenCalled()
})

it("keeps each game's time offsets from the latest list, so an opt-out applies", async () => {
    const { service, getMyGameList } = fixture()
    getMyGameList.mockReset()
    getMyGameList.mockResolvedValueOnce({ games: [game('g')], timeOffsets: { other: 9 } })
    await service.loadGames()
    expect(service.timeOffsets.offsetFor('g', 'other')).toBe(9)

    getMyGameList.mockResolvedValueOnce({ games: [game('g')], timeOffsets: { other: null } })
    await service.loadGames()
    expect(service.timeOffsets.offsetFor('g', 'other')).toBeUndefined()
})

it('keeps a closed vote closed when the update before it arrives late', async () => {
    const { service, notify } = fixture()
    await notify(GameNotificationAction.Update, game('g', { updatedAt: later }))
    await notify(GameNotificationAction.Update, game('g', { updatedAt: earlier, vote }))
    expect(service.cachedGame('g')?.vote).toBeUndefined()
})

it('takes a later update and one of the same moment', async () => {
    const { service, notify } = fixture()
    await notify(GameNotificationAction.Update, game('g', { updatedAt: earlier, vote }))
    await notify(GameNotificationAction.Update, game('g', { updatedAt: later, name: 'later' }))
    expect(service.cachedGame('g')).toMatchObject({ name: 'later' })
    await notify(GameNotificationAction.Update, game('g', { updatedAt: later, name: 'same' }))
    expect(service.cachedGame('g')).toMatchObject({ name: 'same' })
})

it('keeps an update that arrived while an older copy of the game was loading', async () => {
    const { service, api, notify } = fixture()
    const response = Promise.withResolvers<Awaited<ReturnType<TabletopApi['getGame']>>>()
    vi.spyOn(api, 'getGame').mockReturnValueOnce(response.promise)
    service.localGameStore.findGameById = async () => undefined
    const loading = service.loadGame('g')
    await vi.waitFor(() => expect(api.getGame).toHaveBeenCalled())
    await notify(GameNotificationAction.Update, game('g', { updatedAt: later }))
    response.resolve({
        game: game('g', { updatedAt: earlier, vote }),
        actions: [],
        historyComplete: true
    })
    await loading
    expect(service.cachedGame('g')?.vote).toBeUndefined()
})

it('lists an open game as its latest update has it', async () => {
    const { service, notify } = fixture()
    await notify(GameNotificationAction.Update, openGame({ name: 'renamed', updatedAt: later }))
    await notify(GameNotificationAction.Update, openGame({ name: 'old', updatedAt: earlier }))
    expect(listedNames(service)).toEqual(['renamed'])
})

it('keeps a game just joined when the open list already holds a later copy', async () => {
    const { service, api } = fixture()
    vi.spyOn(api, 'getOpenGameList').mockResolvedValueOnce({
        games: [openGame({ name: 'later', updatedAt: later, players: [otherPlayer, me] })],
        timeOffsets: {}
    })
    await service.loadOpenGames('test')
    vi.spyOn(api, 'joinGame').mockResolvedValueOnce(
        openGame({ name: 'joined', updatedAt: earlier, players: [otherPlayer, me] })
    )
    await service.joinGame('g')
    expect(service.cachedGame('g')).toMatchObject({ name: 'later' })
})

it('keeps the latest copy in the open list when its own copy is older', async () => {
    const { service, api, notify } = fixture()
    const seated = { players: [otherPlayer, me, openSeat] }
    await notify(GameNotificationAction.Update, openGame({ updatedAt: earliest, ...seated }))
    vi.spyOn(api, 'getOpenGameList').mockResolvedValueOnce({
        games: [openGame({ name: 'latest', updatedAt: later, ...seated })],
        timeOffsets: {}
    })
    await service.loadOpenGames('test')
    await notify(
        GameNotificationAction.Update,
        openGame({ name: 'late', updatedAt: earlier, ...seated })
    )
    expect(listedNames(service)).toEqual(['latest'])
    expect(service.cachedGame('g')).toMatchObject({ name: 'latest' })
})

it('keeps an update that arrived while an older open list was loading', async () => {
    const { service, api, notify } = fixture()
    const response = Promise.withResolvers<Awaited<ReturnType<TabletopApi['getOpenGameList']>>>()
    vi.spyOn(api, 'getOpenGameList').mockReturnValueOnce(response.promise)
    const loading = service.loadOpenGames('test')
    await notify(GameNotificationAction.Update, openGame({ name: 'renamed', updatedAt: later }))
    response.resolve({ games: [openGame({ name: 'old', updatedAt: earlier })], timeOffsets: {} })
    await loading
    expect(listedNames(service)).toEqual(['renamed'])
})

it('keeps an update that arrived before the reply to creating the game', async () => {
    const { service, api, notify } = fixture()
    Reflect.set(service, 'libraryService', { whenReady: async () => {} })
    const created = { status: GameStatus.WaitingForPlayers, players: [me, openSeat] }
    const response = Promise.withResolvers<Game>()
    vi.spyOn(api, 'createGame').mockReturnValueOnce(response.promise)
    const creating = service.createGame({ typeId: 'test' })
    await vi.waitFor(() => expect(api.createGame).toHaveBeenCalled())
    await notify(
        GameNotificationAction.Update,
        openGame({ name: 'joined', updatedAt: later, ...created })
    )
    response.resolve(openGame({ name: 'created', updatedAt: earlier, ...created }))
    await creating
    expect(service.cachedGame('g')).toMatchObject({ name: 'joined' })
    expect(listedNames(service)).toEqual(['joined'])
})
