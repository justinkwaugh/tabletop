import { describe, expect, it } from 'vitest'
import { assert, getPrng, type GameAction, type Visibility } from '@tabletop/common'
import { CARD_KINDS, noCards, type CardCounts } from '../model/cards.js'
import { PrairieGameStateValidator, type PrairieGameState } from '../model/gameState.js'
import { playRandomGame } from '../testing/bot.js'
import { MASTER_SEED, createGame, startState } from '../testing/game.js'
import { remainingDeckCounts } from './gameExploration.js'
import { PrairieRuntime } from './runtime.js'

const spectator: Visibility.Perspective = { kind: 'spectator' }

function perspectives(state: PrairieGameState): Visibility.Perspective[] {
    return [
        spectator,
        ...state.turnManager.turnOrder.map((playerId): Visibility.Perspective => ({
            kind: 'player',
            playerId
        }))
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

// Everything a projection keeps, which must be all of the canonical state but the Draw
// deck's order, the protected random cursor and the master seed.
function shown(state: PrairieGameState, perspective: Visibility.Perspective) {
    const { protectedPrng: _cursor, drawDeck, ...view } = project(state, perspective)
    return { ...view, remaining: drawDeck.remaining, items: drawDeck.items }
}

function deckCounts(items: readonly string[]): CardCounts {
    const counts = noCards()
    for (const kind of CARD_KINDS) {
        counts[kind] = items.filter((item) => item === kind).length
    }
    return counts
}

function populate(state: PrairieGameState, seed: number, actions: readonly GameAction[] = []) {
    return PrairieRuntime.exploration.createFromProjectedState({
        game: createGame(state.players.length),
        state: project(state, spectator),
        actions,
        perspective: spectator,
        random: getPrng(seed)
    })
}

describe.each([3, 4, 5])('a random %i player game', (count) => {
    const { history, final } = playRandomGame({ count, moveSeed: 7 })
    const states = [...history.map(({ before }) => before), final]

    it('hides only the Draw deck’s order and the protected cursor, at every point', () => {
        for (const state of states) {
            const { masterSeed: _seed, protectedPrng: _cursor, drawDeck, ...open } = state
            for (const perspective of perspectives(state)) {
                expect(project(state, perspective).protectedPrng).toEqual({
                    seed: 0,
                    invocations: 0
                })
                expect(shown(state, perspective)).toEqual({
                    ...open,
                    remaining: drawDeck.remaining,
                    items: []
                })
            }
        }
    })

    it('lets an exploration fill the Draw deck with the cards it still holds', () => {
        for (const state of states) {
            const explored = populate(state, 1)
            assert(PrairieGameStateValidator.Check(explored), 'Exploration must be canonical')
            expect(deckCounts(explored.drawDeck.items)).toEqual(deckCounts(state.drawDeck.items))
            expect(remainingDeckCounts(project(state, spectator))).toEqual(
                deckCounts(state.drawDeck.items)
            )
            expect(explored.drawDeck.remaining).toBe(state.drawDeck.remaining)
            const { drawDeck: _explored, ...rest } = explored
            const { drawDeck: _projected, ...projected } = project(state, spectator)
            expect(rest).toEqual(projected)
        }
    })
})

describe('exploration', () => {
    it('gives the same deck for the same view and seed, whatever the real order', () => {
        const state = startState(4)
        const reordered = structuredClone(state)
        reordered.drawDeck.items.reverse()
        expect(reordered.drawDeck.items).not.toEqual(state.drawDeck.items)
        expect(populate(reordered, 3)).toEqual(populate(state, 3))
        expect(populate(state, 4).drawDeck.items).not.toEqual(populate(state, 3).drawDeck.items)
    })

    it('reshuffles the Draw deck from canonical state the same way every time', () => {
        const state = startState(4)
        const before = structuredClone(state)
        const first = PrairieRuntime.exploration.createFromCanonicalState(structuredClone(state))
        const second = PrairieRuntime.exploration.createFromCanonicalState(structuredClone(state))
        expect(second).toEqual(first)
        expect(deckCounts(first.drawDeck.items)).toEqual(deckCounts(state.drawDeck.items))
        expect(first.drawDeck.items).not.toEqual(state.drawDeck.items)
        expect(state).toEqual(before)
    })
})
