import { describe, expect, it } from 'vitest'
import {
    ActionSource,
    GameEngine,
    UndoAuthority,
    assert,
    assertExists,
    placeAction,
    playerUndoRestriction,
    reverseActions,
    seenPosition,
    type GameAction
} from '@tabletop/common'
import type { SubmitDuelBid } from '../actions/submitDuelBid.js'
import { ActionCardType } from '../definition/actionCards.js'
import { ActionType } from '../definition/actions.js'
import { LowenherzRuntime } from '../definition/runtime.js'
import { MachineState } from '../definition/states.js'
import {
    HydratedLowenherzGameState,
    LowenherzGameStateValidator,
    type LowenherzGameState
} from '../model/gameState.js'
import { createTestGame } from '../util/testGame.js'

const engine = new GameEngine(LowenherzRuntime)

function duelBetween(...playerIds: string[]) {
    const { startedGame: game, initialState } = engine.startGame(createTestGame(4, {}))
    assert(LowenherzGameStateValidator.Check(initialState), 'The host starts the game')
    const card = initialState.actionDeck.find(({ type }) => type === ActionCardType.Standard)
    const states: LowenherzGameState[] = [
        {
            ...initialState,
            machineState: MachineState.Dueling,
            currentActionCard: card,
            activePlayerIds: playerIds,
            duel: { slot: 2, playerIds, bids: [], tieCount: 0 }
        }
    ]
    const actions: GameAction[] = []
    const state = () => states[states.length - 1]

    const choose = (playerId: string, amount: number): SubmitDuelBid => ({
        id: `${playerId}-${actions.length}`,
        gameId: game.id,
        type: ActionType.SubmitDuelBid,
        source: ActionSource.User,
        playerId,
        amount,
        index: state().actionCount,
        simultaneousGroupId: LowenherzRuntime.simultaneousGroupId?.(
            new HydratedLowenherzGameState(structuredClone(state())),
            { type: ActionType.SubmitDuelBid, playerId }
        )
    })
    const record = (action: GameAction) => {
        const result = engine.executeCanonicalAction({
            game,
            state: state(),
            action: { ...action, index: state().actionCount }
        })
        assert(LowenherzGameStateValidator.Check(result.updatedState), 'The host has it all')
        actions.push(...result.processedActions)
        states.push(result.updatedState)
    }
    const chosenNowToArriveLater = (action: GameAction) => {
        const seen = seenPosition(state(), [...actions], action)
        return async () => {
            const placement = await placeAction({
                engine,
                apiActions: LowenherzRuntime.apiActions,
                game,
                state: state(),
                action,
                seen,
                recorded: {
                    range: async (from, to) => actions.slice(from, to),
                    all: async () => actions
                }
            })
            if (placement.kind === 'taken') record(action)
            return placement.kind
        }
    }
    return { game, state, actions, choose, record, chosenNowToArriveLater }
}

describe('duel bids made at the same moment', () => {
    it('takes both, whichever arrives first', async () => {
        const { state, choose, chosenNowToArriveLater } = duelBetween('p0', 'p1')
        const first = chosenNowToArriveLater(choose('p0', 3))
        const second = chosenNowToArriveLater(choose('p1', 5))
        expect([await first(), await second()]).toEqual(['taken', 'taken'])
        expect(state().duel).toBeUndefined()
    })

    it('takes the bids of a second duel after a tie', async () => {
        const { state, choose, record, chosenNowToArriveLater } = duelBetween('p0', 'p1', 'p2')
        record(choose('p0', 4))
        record(choose('p1', 4))
        record(choose('p2', 1))
        expect(state().duel).toMatchObject({ playerIds: ['p0', 'p1'], tieCount: 1 })
        const first = chosenNowToArriveLater(choose('p1', 2))
        const second = chosenNowToArriveLater(choose('p0', 3))
        expect([await first(), await second()]).toEqual(['taken', 'taken'])
    })

    it('refuses a bid that was made for the duel before the tie', () => {
        const { choose, record } = duelBetween('p0', 'p1')
        const again = { ...choose('p0', 4), id: 'from-another-tab' }
        record(choose('p0', 4))
        record(choose('p1', 4))
        expect(() => record(again)).toThrow('simultaneous group')
        expect(() => record(choose('p0', 4))).not.toThrow()
    })

    it('takes a bid from a table that does not say what it belongs to', () => {
        const { state, choose, record } = duelBetween('p0', 'p1')
        record({ ...choose('p0', 4), simultaneousGroupId: undefined })
        record(choose('p1', 2))
        expect(state().duel).toBeUndefined()
    })
})

describe('taking back a duel bid', () => {
    it('leaves the bids of the others where they are', () => {
        const { game, state, actions, choose, record } = duelBetween('p0', 'p1', 'p2')
        record(choose('p0', 4))
        record(choose('p1', 6))
        const [target] = actions
        assertExists(target, 'The first bid')
        expect(playerUndoRestriction(actions, target, 'p0')).toBeUndefined()
        const { state: after } = reverseActions({
            engine,
            game,
            state: state(),
            actions,
            authority: UndoAuthority.Player
        })
        expect(after).toMatchObject({
            activePlayerIds: ['p0', 'p2'],
            duel: { bids: [{ playerId: 'p1', amount: 6 }] }
        })
    })

    it('is refused once the last bid has opened them all', () => {
        const { actions, choose, record } = duelBetween('p0', 'p1')
        record(choose('p0', 4))
        record(choose('p1', 6))
        expect(playerUndoRestriction(actions, actions[0], 'p0')).toBe('revealsInformation')
    })
})
