import { describe, expect, it } from 'vitest'
import { Prng, assert, assertExists, validateGameResult } from '@tabletop/common'
import { CARDS, TOPPLES } from '../components/cards.js'
import { EMPIRES } from '../components/empires.js'
import { CUBES_PER_PLAYER, deckSize } from '../components/setup.js'
import { PaxGameStateValidator, type HydratedPaxGameState } from '../model/gameState.js'
import { Table } from '../testing/table.js'
import { NATION_BUILDING } from './gameConfig.js'

const STEPS = 3000

// Players, Nation Building, and a bot seed.
const TABLES: [number, boolean, number][] = [
    [2, false, 3],
    [3, false, 5],
    [4, false, 2],
    [5, false, 7],
    [2, true, 9],
    [3, true, 4],
    [5, true, 8]
]

// Every card stays in the game and nothing leaves the supply that is not there.
function expectAccountedFor(state: HydratedPaxGameState, cards: number) {
    const held = [
        ...state.deck.items,
        ...state.discards,
        ...state.market.flat().flatMap((card) => (card ? [card.cardId] : [])),
        ...state.players.flatMap((player) => [
            ...player.hand,
            ...player.prizes,
            ...player.tableau.map(({ cardId }) => cardId)
        ]),
        ...(state.topple === undefined ? [] : [state.topple])
    ]
    expect(held.length).toBe(cards)
    expect(new Set(held).size).toBe(cards)
    for (const player of state.players) {
        const left = state.cubesLeft(player.playerId)
        expect(left).toBeGreaterThanOrEqual(0)
        expect(left).toBeLessThanOrEqual(CUBES_PER_PLAYER)
        if (player.loyalty === undefined) continue
        expect(player.patriots().every((id) => cardPatriot(id) === player.loyalty)).toBe(true)
    }
    for (const empire of EMPIRES) expect(state.cylindersLeft(empire)).toBeGreaterThanOrEqual(0)
}

function cardPatriot(cardId: number) {
    return CARDS.find((card) => card.id === cardId)?.patriot
}

describe.each(TABLES)('a bot game with %i players, Nation Building %s', (count, nations, seed) => {
    it('plays to the end with canonical states', { timeout: 20_000 }, () => {
        const table = new Table(count, 11, undefined, { [NATION_BUILDING]: nations })
        const random = new Prng({ seed, invocations: 0 })
        const cards = deckSize(count) + TOPPLES.length
        for (let step = 0; step < STEPS && table.state.result === undefined; step++) {
            table.playBot(random)
            assert(PaxGameStateValidator.Check(table.state), 'States stay canonical')
            expectAccountedFor(table.hydrated, cards)
        }
        assertExists(table.state.finale, 'The game ends')
        expect(() => validateGameResult(table.state)).not.toThrow()
        expect(table.state.finale.standings).toHaveLength(count)
    })
})
