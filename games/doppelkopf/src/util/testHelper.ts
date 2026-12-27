import {
    ActionSource,
    assertExists,
    defaultGameConfig,
    GameEngine,
    normalizeGameConfig,
    PlayerStatus,
    type GameAction
} from '@tabletop/common'
import { AtAnyTime } from '../actions/announce.js'
import { deckOf } from '../components/cards.js'
import { Solos, type Reservation } from '../components/gameKinds.js'
import { ActionType } from '../definition/actions.js'
import type { DoppelkopfGameConfig } from '../definition/config.js'
import { Definition } from '../definition/definition.js'
import { DoppelkopfInfo } from '../definition/info.js'
import { DoppelkopfRuntime } from '../definition/runtime.js'
import { MachineState } from '../definition/states.js'
import type { Call } from '../model/announcements.js'
import type { DoppelkopfProjectedState } from '../model/gameState.js'

export const TestMasterSeed = '0123456789abcdef0123456789abcdef'

export function createGame(config: Partial<DoppelkopfGameConfig> = {}) {
    return DoppelkopfRuntime.initializer.initializeGame(
        {
            id: 'doppelkopf-test',
            typeId: DoppelkopfInfo.id,
            ownerId: 'owner',
            config: normalizeGameConfig({
                ...defaultGameConfig(DoppelkopfInfo.configurator?.options ?? []),
                ...config
            }),
            players: Array.from({ length: 4 }, (_, index) => ({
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

// Everyone says gesund, so the first hand is a normal game.
export function startTestGame(
    config: Partial<DoppelkopfGameConfig> = {},
    masterSeed: string = TestMasterSeed
) {
    const session = startReserving(config, masterSeed)
    sayGesund(session)
    return session
}

export function startReserving(
    config: Partial<DoppelkopfGameConfig> = {},
    masterSeed: string = TestMasterSeed
) {
    const engine = new GameEngine(DoppelkopfRuntime)
    const { initialState, startedGame } = engine.startGame(createGame(config), { masterSeed })
    return createTestSession(startedGame, initialState)
}

export function createTestSession(game: TestGame, initialState: DoppelkopfProjectedState) {
    const engine = new GameEngine(DoppelkopfRuntime)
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
        edit(change: (draft: DoppelkopfProjectedState) => void) {
            const draft = structuredClone(state)
            change(draft)
            state = draft
        },
        hydrated() {
            return DoppelkopfRuntime.hydrator.hydrateState(structuredClone(state))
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
        act,
        play(cardId: string) {
            return act(this.activePlayerId(), ActionType.PlayCard, { cardId })
        },
        reserve(reservation?: Reservation, playerId?: string) {
            return act(playerId ?? this.activePlayerId(), ActionType.Reserve, {
                reservation,
                simultaneousGroupId: `reservations-${state.roundManager.series.length}`
            })
        },
        declare(cardId: string) {
            return act(this.activePlayerId(), ActionType.PlayCard, { cardId, declares: true })
        },
        passArmut(cardIds: readonly string[]) {
            return act(this.activePlayerId(), ActionType.PassArmut, { cardIds })
        },
        takeArmut() {
            return act(this.activePlayerId(), ActionType.TakeArmut, { revealsInfo: true })
        },
        declineArmut() {
            return act(this.activePlayerId(), ActionType.DeclineArmut)
        },
        returnArmut(cardIds: readonly string[]) {
            return act(this.activePlayerId(), ActionType.ReturnArmut, {
                cardIds,
                revealsInfo: true
            })
        },
        announce(playerId: string, call: Call) {
            return act(playerId, ActionType.Announce, { ...AtAnyTime, call })
        }
    }
}

export type TestSession = ReturnType<typeof createTestSession>

// Gives the seats, from Forehand, these cards, and fills their hands from the rest of the pack.
export function setHands(session: TestSession, wanted: readonly (readonly string[])[]) {
    const { variants } = session.state
    const seats = session.hydrated().seats()
    const size = session.hydrated().handSize()
    const given = new Set(wanted.flat())
    const rest = deckOf(variants.withoutNines)
        .map((card) => card.id)
        .filter((id) => !given.has(id))
    session.edit((state) => {
        seats.forEach((playerId, seat) => {
            const player = state.players.find((candidate) => candidate.playerId === playerId)
            assertExists(player, `No player ${playerId}`)
            const hand = [...(wanted[seat] ?? [])]
            hand.push(...rest.splice(0, size - hand.length))
            player.hand = hand
            player.handCount = hand.length
        })
    })
}

export function playLegalCard(session: TestSession) {
    const playerId = session.activePlayerId()
    const [cardId] = session.hydrated().legalPlays(playerId)
    session.play(cardId)
}

export function playTricks(session: TestSession, tricks: number) {
    for (let card = 0; card < tricks * 4; card++) {
        playLegalCard(session)
    }
}

// Everyone without a compulsory solo to play now says gesund; a player with one plays the first.
export function sayGesund(session: TestSession) {
    while (session.state.machineState === MachineState.Reserving) {
        const forced = session.hydrated().forcedSoloistId() !== undefined
        session.reserve(forced ? Solos[0] : undefined)
    }
}

// Plays the hand in play, and starts the next.
export function playOutHand(session: TestSession) {
    const deal = session.state.roundManager.series.length
    while (
        session.state.machineState === MachineState.Playing &&
        session.state.roundManager.series.length === deal
    ) {
        playLegalCard(session)
    }
    sayGesund(session)
}
