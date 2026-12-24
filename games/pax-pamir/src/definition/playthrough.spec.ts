import { describe, expect, it } from 'vitest'
import { Prng, assert, assertExists, validateGameResult } from '@tabletop/common'
import { TOPPLES, tableauDefinition } from '../components/cards.js'
import { EMPIRES } from '../components/empires.js'
import { CUBES_PER_PLAYER, deckSize } from '../components/setup.js'
import { badalLeft } from '../model/badal.js'
import { PaxGameStateValidator, type HydratedPaxGameState } from '../model/gameState.js'
import { MachineState } from './states.js'
import { Table } from '../testing/table.js'
import { BADAL_TOKENS_OPTION, KHYBER_KNIVES, KhyberKnives, NATION_BUILDING } from './gameConfig.js'

const STEPS = 3000

// Players, Nation Building, the expansion, a bot seed, and Badal tokens.
const { None, Wazirs, Full } = KhyberKnives
const TABLES: [number, boolean, KhyberKnives, number, boolean?][] = [
    [2, false, None, 3],
    [3, false, None, 5],
    [4, false, None, 2],
    [5, false, None, 7],
    [2, true, None, 9],
    [3, true, None, 4],
    [5, true, None, 8],
    [2, true, Wazirs, 5],
    [3, false, Wazirs, 3],
    [5, false, Wazirs, 6],
    [2, false, None, 4, true],
    [3, true, Wazirs, 2, true],
    [5, false, None, 9, true],
    [2, false, Full, 1],
    [3, true, Full, 2],
    [4, false, Full, 3, true],
    [5, false, Full, 4],
    [5, true, Full, 5, true]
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
            ...player.tableau.flatMap(({ cardId, augments = [] }) => [cardId, ...augments]),
            ...(player.capabilities ?? []).map(({ cardId }) => cardId)
        ]),
        ...(state.headlines ?? []).map(({ cardId }) => cardId),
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
    expect(badalLeft(state)).toBeGreaterThanOrEqual(0)
    // While units are being withdrawn an empire has more on the map than it may keep.
    if (state.machineState === MachineState.Withdrawing) return
    for (const empire of EMPIRES) expect(state.cylindersLeft(empire)).toBeGreaterThanOrEqual(0)
}

function cardPatriot(cardId: number) {
    return tableauDefinition(cardId)?.patriot
}

describe.each(TABLES)('%i players, Nation Building %s, Khyber Knives %s', (...options) => {
    const [count, nations, expansion, seed, badal = false] = options
    it('plays to the end with canonical states', { timeout: 20_000 }, () => {
        const config = {
            [NATION_BUILDING]: nations,
            [KHYBER_KNIVES]: expansion,
            [BADAL_TOKENS_OPTION]: badal
        }
        const table = new Table(count, 11, undefined, config, expansion === Full ? seed : 0)
        const random = new Prng({ seed, invocations: 0 })
        const cards = deckSize(count, expansion === Full) + TOPPLES.length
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
