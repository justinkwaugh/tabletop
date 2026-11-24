import { describe, expect, it } from 'vitest'
import { assert, type Visibility } from '@tabletop/common'
import { MASTER_SEED, startState } from '../testing/game.js'
import { PrairieGameStateValidator, type PrairieGameState } from '../model/gameState.js'
import { PrairieRuntime } from './runtime.js'

const spectator = { kind: 'spectator' } as const

function perspectives(state: PrairieGameState): Visibility.Perspective[] {
    return [
        spectator,
        ...state.turnManager.turnOrder.map((playerId) => ({ kind: 'player', playerId }) as const)
    ]
}

function project(state: PrairieGameState, perspective: Visibility.Perspective) {
    return PrairieRuntime.visibility.state.project(state, perspective, { config: {} })
}

describe.each([3, 4, 5])('what a %i player game shows', (count) => {
    it('hides the Draw deck’s order but not how many cards are left', () => {
        const state = startState(count)
        expect(state.drawDeck.items.length).toBe(state.drawDeck.remaining)
        for (const perspective of perspectives(state)) {
            const view = project(state, perspective)
            expect(view.drawDeck).toEqual({ items: [], remaining: state.drawDeck.remaining })
        }
    })

    it('hides the protected random cursor and the master seed', () => {
        const state = startState(count)
        expect(state.masterSeed).toBe(MASTER_SEED)
        for (const perspective of perspectives(state)) {
            const view = project(state, perspective)
            expect(view.protectedPrng).toEqual({ seed: 0, invocations: 0 })
            expect(view).not.toHaveProperty('masterSeed')
        }
    })

    it('shows everything else to every player and spectator', () => {
        const state = startState(count)
        assert(PrairieGameStateValidator.Check(state), 'Projection starts from canonical state')
        const { masterSeed: _seed, protectedPrng: _cursor, drawDeck, ...open } = state
        for (const perspective of perspectives(state)) {
            const {
                protectedPrng: _hidden,
                drawDeck: shownDeck,
                ...view
            } = project(state, perspective)
            expect(view).toEqual(open)
            expect(shownDeck.remaining).toBe(drawDeck.remaining)
        }
    })

    it('hydrates the projected state with its behaviour', () => {
        const state = startState(count)
        const hydrated = PrairieRuntime.hydrator.hydrateState(project(state, spectator))
        expect(hydrated.drawDeck.count()).toBe(state.drawDeck.remaining)
        expect(hydrated.players.map((player) => player.hand)).toEqual(
            state.players.map((player) => player.hand)
        )
    })
})
