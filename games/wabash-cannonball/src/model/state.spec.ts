import { describe, expect, it } from 'vitest'
import { FORT_WAYNE, PHILADELPHIA } from '../components/map.js'
import { RAILROAD_IDS, RailroadId } from '../components/railroads.js'
import { Decision } from '../components/rules.js'
import { Table } from '../testing/table.js'
import { addShare } from './network.js'
import { HydratedWabashGameState, WabashGameStateValidator } from './gameState.js'

function freshState() {
    return new Table(4).state
}

describe('the game state', () => {
    it('round-trips a fresh game through hydrate and dehydrate', () => {
        const state = freshState()
        const hydrated = new HydratedWabashGameState(structuredClone(state))
        expect(hydrated.dehydrate()).toEqual(state)
        expect(new HydratedWabashGameState(hydrated.dehydrate()).dehydrate()).toEqual(state)
    })

    it('passes the canonical validator when fresh', () => {
        expect(WabashGameStateValidator.Check(freshState())).toBe(true)
    })

    it('rejects a railroad the game does not have', () => {
        const state = freshState()
        const malformed = {
            ...state,
            railroads: [...state.railroads, { ...state.railroads[0], id: 'Erie' }]
        }
        expect(WabashGameStateValidator.Check(malformed)).toBe(false)
    })

    it('rejects a player without cash', () => {
        const state = freshState()
        const malformed = {
            ...state,
            players: state.players.map(({ playerId, color }) => ({ playerId, color }))
        }
        expect(WabashGameStateValidator.Check(malformed)).toBe(false)
    })

    it('rejects a decision marker past End', () => {
        const state = freshState()
        const malformed = {
            ...state,
            decisions: { ...state.decisions, [Decision.Capitalization]: 4 }
        }
        expect(WabashGameStateValidator.Check(malformed)).toBe(false)
    })

    it('rejects an industrial city marker past the end of its track', () => {
        const state = freshState()
        const malformed = { ...state, industry: { ...state.industry, pittsburgh: 3 } }
        expect(WabashGameStateValidator.Check(malformed)).toBe(false)
    })

    it('rejects negative cash, also when hydrating', () => {
        const state = freshState()
        const malformed = {
            ...state,
            players: state.players.map((player) => ({ ...player, cash: -1 }))
        }
        expect(WabashGameStateValidator.Check(malformed)).toBe(false)
        expect(() => new HydratedWabashGameState(malformed)).toThrow()
    })

    it('keeps one record per railroad, found by its id', () => {
        const hydrated = new Table(4).hydrated
        expect(hydrated.railroads.map((railroad) => railroad.id)).toEqual(RAILROAD_IDS)
        expect(hydrated.railroad(RailroadId.PA).track).toEqual([PHILADELPHIA])
    })

    it('keys share holdings by playerId', () => {
        const table = new Table(4)
        const hydrated = table.hydrated
        const [first] = hydrated.seatOrder
        addShare(hydrated.railroad(RailroadId.PA), first)
        const reloaded = new HydratedWabashGameState(hydrated.dehydrate())
        expect(reloaded.railroad(RailroadId.PA).shares).toEqual({ [first]: 1 })
        expect(table.game.players.map((player) => player.id)).toContain(first)
    })

    it('derives the Wabash closed until it has its Fort Wayne cube', () => {
        const hydrated = new Table(4).hydrated
        expect(hydrated.isOpen(RailroadId.Wabash)).toBe(false)
        expect(hydrated.isOpen(RailroadId.NYC)).toBe(true)
        hydrated.railroad(RailroadId.Wabash).track.push(FORT_WAYNE)
        expect(hydrated.isOpen(RailroadId.Wabash)).toBe(true)
    })

    it('derives the development cubes left from the developed hexes', () => {
        const hydrated = new Table(4).hydrated
        expect(hydrated.developmentCubesLeft()).toBe(20)
        hydrated.developed.push(FORT_WAYNE)
        expect(hydrated.developmentCubesLeft()).toBe(19)
    })

    it('has no bank balance that could run out (rulings: the bank is unlimited)', () => {
        expect(Object.keys(freshState())).not.toContain('bank')
    })
})
