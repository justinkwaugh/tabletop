import {
    ActionSource,
    assertExists,
    defaultGameConfig,
    GameEngine,
    normalizeGameConfig,
    PlayerStatus,
    type GameAction
} from '@tabletop/common'
import { cardId, Rank, Suit } from '../components/cards.js'
import type { ContractBid } from '../components/contracts.js'
import { ActionType } from '../definition/actions.js'
import { PlayerCount, type ViraGameConfig } from '../definition/config.js'
import { Definition } from '../definition/definition.js'
import { ViraInfo } from '../definition/info.js'
import { ViraRuntime } from '../definition/runtime.js'
import { MachineState } from '../definition/states.js'
import type { ViraProjectedState } from '../model/gameState.js'

export const TestMasterSeed = '0123456789abcdef0123456789abcdef'

export function createGame(config: Partial<ViraGameConfig> = {}) {
    return ViraRuntime.initializer.initializeGame(
        {
            id: 'vira-test',
            typeId: ViraInfo.id,
            ownerId: 'owner',
            config: normalizeGameConfig({
                ...defaultGameConfig(ViraInfo.configurator?.options ?? []),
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
    config: Partial<ViraGameConfig> = {},
    masterSeed: string = TestMasterSeed
) {
    const engine = new GameEngine(ViraRuntime)
    const { initialState, startedGame } = engine.startGame(createGame(config), { masterSeed })
    return createTestSession(startedGame, initialState)
}

export function createTestSession(game: TestGame, initialState: ViraProjectedState) {
    const engine = new GameEngine(ViraRuntime)
    let state = initialState
    let actionCount = 0
    const actions: GameAction[] = []
    const cascadeSizes: number[] = []

    function act(playerId: string, type: ActionType, payload: Record<string, unknown> = {}) {
        const action: GameAction = {
            id: `test-${actionCount++}`,
            gameId: game.id,
            playerId,
            source: ActionSource.User,
            type,
            ...(type === ActionType.Exchange ? { revealsInfo: true } : {}),
            ...payload
        }
        const result = engine.executeCanonicalAction({ game, state, action })
        state = result.updatedState
        actions.push(...result.processedActions)
        cascadeSizes.push(result.processedActions.length)
        return result.processedActions
    }

    // Takes back the last player action, with the system actions that followed from it.
    function undo() {
        const size = cascadeSizes.pop()
        assertExists(size, 'Nothing to undo')
        for (const action of actions.splice(-size).toReversed()) {
            state = engine.undoProcessedAction({ action, state })
        }
    }

    return {
        game,
        actions,
        get state() {
            return state
        },
        edit(change: (draft: ViraProjectedState) => void) {
            const draft = structuredClone(state)
            change(draft)
            state = draft
        },
        hydrated() {
            return ViraRuntime.hydrator.hydrateState(structuredClone(state))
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
        balance(playerId: string): number {
            const player = state.players.find((candidate) => candidate.playerId === playerId)
            assertExists(player, `No player ${playerId}`)
            return player.balance
        },
        act,
        undo
    }
}

export type TestSession = ReturnType<typeof createTestSession>

// The seats from Forehand clockwise: Forehand, Middlehand, the dealer.
export function seats(session: TestSession): string[] {
    return session.hydrated().seats()
}

// Cards by suit and ranks, e.g. cards(Suit.Hearts, 'A', 'K', '2').
export function cards(suit: Suit, ...ranks: string[]): string[] {
    return ranks.map((rank) => {
        const known = Object.values(Rank).find((value) => value === rank)
        assertExists(known, `No rank ${rank}`)
        return cardId(suit, known)
    })
}

// Gives each seat from Forehand its 13 cards and stacks the stock, top card first, and fixes
// Preference by its card.
export function stackDeal(
    session: TestSession,
    hands: readonly (readonly string[])[],
    stock: readonly string[],
    preferenceCard: string = cardId(Suit.Hearts, Rank.Two)
) {
    const order = seats(session)
    session.edit((state) => {
        order.forEach((playerId, seat) => {
            const player = state.players.find((candidate) => candidate.playerId === playerId)
            const hand = hands[seat]
            assertExists(player, `No player ${playerId}`)
            assertExists(hand, `No hand for seat ${seat}`)
            player.hand = [...hand]
            player.handCount = hand.length
        })
        state.stock = [...stock]
        state.stockCount = stock.length
        state.preferenceCard = preferenceCard
    })
}

// A deal where Forehand holds every heart, Middlehand every spade, the dealer every diamond, and
// the stock every club, A high.
export function suitedDeal(session: TestSession, preferenceCard?: string) {
    const all = (suit: Suit) => Object.values(Rank).map((rank) => cardId(suit, rank))
    stackDeal(
        session,
        [all(Suit.Hearts), all(Suit.Spades), all(Suit.Diamonds)],
        all(Suit.Clubs),
        preferenceCard
    )
}

// Forehand bids `bid` and the others pass; returns Forehand.
export function forehandDeclares(session: TestSession, bid: ContractBid): string {
    const forehand = session.activePlayerId()
    session.act(forehand, ActionType.Bid, { bid })
    session.act(session.activePlayerId(), ActionType.Pass)
    session.act(session.activePlayerId(), ActionType.Pass)
    // A won solo or köpmisär is kept as bid.
    if (session.state.machineState === MachineState.Upgrading) {
        session.act(forehand, ActionType.Upgrade, { bid })
    }
    return forehand
}

// Plays the first legal card until the hand ends.
export function playOut(session: TestSession) {
    while (session.state.machineState === MachineState.Playing) {
        const playerId = session.activePlayerId()
        const [cardId] = session.hydrated().legalPlays(playerId)
        assertExists(cardId, `${playerId} has a card to play`)
        session.act(playerId, ActionType.PlayCard, { cardId })
    }
}

// Opponents exchange nothing until play begins.
export function opponentsKeepTheirCards(session: TestSession) {
    while (session.state.machineState === MachineState.OpponentsExchanging) {
        session.act(session.activePlayerId(), ActionType.Exchange, { cardIds: [] })
    }
}
