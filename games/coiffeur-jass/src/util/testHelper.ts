import {
    ActionSource,
    assertExists,
    defaultGameConfig,
    GameEngine,
    normalizeGameConfig,
    PlayerStatus,
    type GameAction
} from '@tabletop/common'
import { declarationsFor, type Contract, type Declaration } from '../components/contracts.js'
import { ActionType } from '../definition/actions.js'
import { PlayerCount, type CoiffeurJassGameConfig } from '../definition/config.js'
import { Definition } from '../definition/definition.js'
import { CoiffeurJassInfo } from '../definition/info.js'
import { CoiffeurJassRuntime } from '../definition/runtime.js'
import { MachineState } from '../definition/states.js'
import type { CoiffeurJassProjectedState } from '../model/gameState.js'

export const TestMasterSeed = '0123456789abcdef0123456789abcdef'

export function createGame(config: Partial<CoiffeurJassGameConfig> = {}) {
    return CoiffeurJassRuntime.initializer.initializeGame(
        {
            id: 'coiffeur-jass-test',
            typeId: CoiffeurJassInfo.id,
            ownerId: 'owner',
            config: normalizeGameConfig({
                ...defaultGameConfig(CoiffeurJassInfo.configurator?.options ?? []),
                ...config
            }),
            players: Array.from({ length: PlayerCount }, (_, index) => ({
                id: `p${index}`,
                name: `Player ${index}`,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
}

export type TestGame = ReturnType<typeof createGame>

export function startTestGame(
    masterSeed: string = TestMasterSeed,
    config: Partial<CoiffeurJassGameConfig> = {}
) {
    const engine = new GameEngine(CoiffeurJassRuntime)
    const { initialState, startedGame } = engine.startGame(createGame(config), { masterSeed })
    return createTestSession(startedGame, initialState)
}

export function createTestSession(game: TestGame, initialState: CoiffeurJassProjectedState) {
    const engine = new GameEngine(CoiffeurJassRuntime)
    let state = initialState
    let actionCount = 0
    const actions: GameAction[] = []

    function act(playerId: string, type: ActionType, payload: Record<string, unknown> = {}) {
        const action: GameAction = {
            id: `test-${actionCount++}`,
            gameId: game.id,
            playerId,
            source: ActionSource.User,
            type,
            ...payload
        }
        const result = engine.executeCanonicalAction({ game, state, action })
        state = result.updatedState
        actions.push(...result.processedActions)
        return result.processedActions
    }

    return {
        game,
        actions,
        get state() {
            return state
        },
        edit(change: (draft: CoiffeurJassProjectedState) => void) {
            const draft = structuredClone(state)
            change(draft)
            state = draft
        },
        hydrated() {
            return CoiffeurJassRuntime.hydrator.hydrateState(structuredClone(state))
        },
        validActions(playerId: string) {
            return engine.getValidActionTypesForPlayer(game, state, playerId)
        },
        activePlayerId() {
            const [playerId] = state.activePlayerIds
            assertExists(playerId, `Nobody is active in ${state.machineState}`)
            return playerId
        },
        hand(playerId: string): string[] {
            return state.players.find((player) => player.playerId === playerId)?.hand ?? []
        },
        act
    }
}

export type TestSession = ReturnType<typeof createTestSession>

export function setHands(session: TestSession, hands: Record<string, string[]>) {
    session.edit((state) => {
        for (const player of state.players) {
            const hand = hands[player.playerId]
            assertExists(hand, `No test hand for ${player.playerId}`)
            player.hand = hand
            player.handCount = hand.length
        }
    })
}

// The first way to play a contract: a Joker as acorns trumps, Slalom and Gustav Obenabe first.
export function simpleDeclaration(contract: Contract): Declaration {
    const [declaration] = declarationsFor(contract)
    assertExists(declaration, `${contract} can be played`)
    return declaration
}

export function choose(session: TestSession, contract: Contract, declaration?: Declaration) {
    const playerId = session.activePlayerId()
    return session.act(playerId, ActionType.ChooseContract, {
        contract,
        declaration: declaration ?? simpleDeclaration(contract)
    })
}

// The chooser takes their first remaining contract.
export function chooseFirst(session: TestSession) {
    const playerId = session.activePlayerId()
    const [contract] = session.hydrated().remainingContracts(playerId)
    assertExists(contract, `${playerId} has no contract left`)
    return choose(session, contract)
}

export function playFirstLegal(session: TestSession) {
    const playerId = session.activePlayerId()
    const [cardId] = session.hydrated().legalPlays(playerId)
    return session.act(playerId, ActionType.PlayCard, { cardId })
}

// Takes the next step with the first contract or the first legal card.
export function step(session: TestSession) {
    return session.state.machineState === MachineState.ChoosingContract
        ? chooseFirst(session)
        : playFirstLegal(session)
}

export function playOutHand(session: TestSession) {
    const deal = session.state.roundManager.series.length
    while (
        session.state.machineState !== MachineState.EndOfGame &&
        session.state.roundManager.series.length === deal
    ) {
        step(session)
    }
}

export function playOutGame(session: TestSession) {
    while (session.state.machineState !== MachineState.EndOfGame) {
        step(session)
    }
}
