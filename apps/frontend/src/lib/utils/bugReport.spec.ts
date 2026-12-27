import { describe, expect, it } from 'vitest'
import {
    ActionSource,
    BUG_REPORT_SCENARIO_MAX_LENGTH,
    GameCategory,
    GameStatus,
    GameStorage,
    PlayerStatus,
    assertExists,
    type Game,
    type GameAction,
    type GameState
} from '@tabletop/common'
import { APIError, type GameStore } from '@tabletop/frontend-components'
import {
    bugReportFailureMessage,
    localGameScenario,
    explorationScenario,
    LocalGameTooLargeError
} from './bugReport'

const state: GameState = {
    id: 'state-1',
    gameId: 'game-1',
    players: [],
    activePlayerIds: ['p-1'],
    actionCount: 1,
    actionChecksum: 7,
    prng: { seed: 1, invocations: 0 },
    machineState: 'placing',
    turnManager: { series: [], turnOrder: ['p-1'], turnCounts: {} },
    winningPlayerIds: []
}

const game: Game = {
    id: 'game-1',
    typeId: 'santiago',
    status: GameStatus.Started,
    isPublic: false,
    deleted: false,
    ownerId: 'u-1',
    name: 'Friday night',
    players: [
        { id: 'p-1', isHuman: true, userId: 'u-1', name: 'Alice', status: PlayerStatus.Joined }
    ],
    config: {},
    hotseat: true,
    storage: GameStorage.Local,
    state,
    createdAt: new Date('2026-09-01T00:00:00.000Z'),
    winningPlayerIds: []
}

const action: GameAction = {
    id: 'action-1',
    gameId: 'game-1',
    type: 'placeCanal',
    source: ActionSource.User,
    playerId: 'p-1',
    createdAt: new Date('2026-09-01T00:05:00.000Z')
}

function storeWith(data: { game?: Game; actions: GameAction[] }): GameStore {
    return {
        loadGameData: async () => data,
        loadGameState: async () => data.game?.state,
        createGame: async (created) => created,
        findGamesForUser: async () => [],
        findGameById: async () => data.game,
        deleteGame: async () => undefined,
        storeGameData: async () => undefined
    }
}

describe('localGameScenario', () => {
    it('sends the stored game as a dev harness scenario', async () => {
        const json = await localGameScenario(storeWith({ game, actions: [action] }), 'game-1')

        const { state: _state, ...withoutState } = game
        expect(JSON.parse(json)).toEqual(
            JSON.parse(JSON.stringify({ game: withoutState, state, actions: [action] }))
        )
    })

    it('refuses a game too large to send', async () => {
        const large = { ...action, notes: 'x'.repeat(BUG_REPORT_SCENARIO_MAX_LENGTH) }

        await expect(
            localGameScenario(storeWith({ game, actions: [large] }), 'game-1')
        ).rejects.toBeInstanceOf(LocalGameTooLargeError)
    })

    it('refuses a game with no stored state', async () => {
        const { state: _state, ...withoutState } = game

        await expect(
            localGameScenario(storeWith({ game: withoutState, actions: [] }), 'game-1')
        ).rejects.toThrow('Local game game-1 has no stored state')
    })
})

describe('explorationScenario', () => {
    const exploration: Game = {
        ...game,
        id: 'exploration-1',
        parentId: 'game-1',
        category: GameCategory.Exploration,
        storage: GameStorage.None,
        state: undefined
    }
    const explored: GameState = { ...state, gameId: 'exploration-1', actionCount: 2 }
    const actions = [action, { ...action, id: 'action-2' }]

    it('sends an unsaved exploration with its own state and actions', () => {
        const json = explorationScenario({ game: exploration, state: explored, actions })
        assertExists(json, 'The exploration fits')

        expect(JSON.parse(json)).toEqual(
            JSON.parse(JSON.stringify({ game: exploration, state: explored, actions }))
        )
    })

    it('leaves out an exploration too large to send', () => {
        const large = { ...action, notes: 'x'.repeat(BUG_REPORT_SCENARIO_MAX_LENGTH) }

        expect(
            explorationScenario({ game: exploration, state: explored, actions: [large] })
        ).toBeUndefined()
    })
})

describe('bugReportFailureMessage', () => {
    it('names a game too large to attach', () => {
        expect(bugReportFailureMessage(new LocalGameTooLargeError('game-1', 1))).toBe(
            'This game is too large to attach to a bug report.'
        )
    })

    it('asks to wait out the rate limit', () => {
        expect(
            bugReportFailureMessage(new APIError({ name: 'RateLimited', message: 'Too many' }))
        ).toBe('You have sent several reports just now. Please try again in a few minutes.')
    })

    it('does not suggest retrying a report the server refused', () => {
        expect(
            bugReportFailureMessage(new APIError({ name: 'InvalidLocalGameError', message: '' }))
        ).toBe('Could not send your bug report.')
    })

    it('suggests retrying when the report did not get through', () => {
        expect(bugReportFailureMessage(new TypeError('Failed to fetch'))).toBe(
            'Could not send your bug report. Please try again in a few minutes.'
        )
    })
})
