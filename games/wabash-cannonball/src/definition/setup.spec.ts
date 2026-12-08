import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { DETROIT, PITTSBURGH, WHEELING } from '../components/map.js'
import {
    EASTERN_RAILROAD_IDS,
    RAILROADS,
    RailroadId,
    railroadDefinition
} from '../components/railroads.js'
import { DECISIONS, industrialIncome } from '../components/rules.js'
import { ShareAuctionKind } from '../model/gameState.js'
import { railroadIncome } from '../model/network.js'
import { minimumBid } from '../model/shareAuction.js'
import { Table, holdings } from '../testing/table.js'
import { MachineState } from './states.js'

const RAILROAD_COLORS: readonly Color[] = RAILROADS.map((railroad) => railroad.color)

describe.each([
    { players: 2, cash: 60 },
    { players: 4, cash: 30 },
    { players: 6, cash: 20 }
])('setting up $players players (Setup)', ({ players, cash }) => {
    const table = new Table(players)
    const state = table.hydrated

    it(`gives each player $${cash}`, () => {
        expect(state.players).toHaveLength(players)
        expect(state.players.map((player) => player.cash)).toEqual(Array(players).fill(cash))
    })

    it('seats the players in the turn order', () => {
        expect(state.seatOrder).toEqual(state.turnManager.turnOrder)
        expect([...state.seatOrder].sort()).toEqual(
            table.game.players.map((player) => player.id).sort()
        )
    })

    it('gives every player a colour of their own that no railroad uses', () => {
        const colors = state.players.map((player) => player.color)
        expect(new Set(colors).size).toBe(players)
        expect(colors.filter((color) => RAILROAD_COLORS.includes(color))).toEqual([])
    })

    it('puts each eastern railroad’s cube in its start city at its start income', () => {
        for (const id of EASTERN_RAILROAD_IDS) {
            const railroad = state.railroad(id)
            expect(railroad.track).toEqual([railroadDefinition(id).startHexId])
            expect(railroadIncome(state, id)).toBe(railroadDefinition(id).startIncome)
        }
    })

    it('keeps the Wabash closed, with no track and no income', () => {
        const wabash = state.railroad(RailroadId.Wabash)
        expect(state.isOpen(RailroadId.Wabash)).toBe(false)
        expect(wabash.track).toEqual([])
        expect(railroadIncome(state, RailroadId.Wabash)).toBe(0)
    })

    it('leaves every share in its railroad’s treasury and every treasury empty', () => {
        for (const railroad of state.railroads) {
            expect(railroad.shares).toEqual({})
            expect(railroad.treasury).toBe(0)
        }
    })

    it('sets Detroit at 1, Wheeling at 3 and Pittsburgh at 4', () => {
        expect(industrialIncome(DETROIT, state.industry[DETROIT])).toBe(1)
        expect(industrialIncome(WHEELING, state.industry[WHEELING])).toBe(3)
        expect(industrialIncome(PITTSBURGH, state.industry[PITTSBURGH])).toBe(4)
    })

    it('puts all three decision markers on Start', () => {
        for (const decision of DECISIONS) {
            expect(state.decisions[decision]).toBe(0)
        }
    })

    it('keeps all 20 development cubes unused', () => {
        expect(state.developed).toEqual([])
        expect(state.developmentCubesLeft()).toBe(20)
    })

    it('has paid no General Dividends and has no Expansion under way', () => {
        expect(state.cycles.series).toEqual([])
        expect(state.expansion).toBeUndefined()
    })

    it('opens the PA auction with the first seat (rulings: who opens the first auction)', () => {
        const [firstSeat] = state.seatOrder
        expect(state.machineState).toBe(MachineState.ShareBidding)
        expect(state.shareAuction?.kind).toBe(ShareAuctionKind.Initial)
        expect(state.shareAuction?.railroadId).toBe(RailroadId.PA)
        expect(state.shareAuction?.bidding.auctioneerId).toBe(firstSeat)
        expect(state.bidding().currentBidderId).toBe(firstSeat)
        expect(state.activePlayerIds).toEqual([firstSeat])
    })

    it('asks at least $7, the PA’s starting income, for its first share (Initial auctions)', () => {
        expect(minimumBid(state, RailroadId.PA)).toBe(7)
    })
})

describe('seat colours', () => {
    it('keep purple, the development cubes’ colour, for a sixth seat only', () => {
        for (const players of [2, 3, 4, 5]) {
            for (let seed = 1; seed <= 20; seed++) {
                const colors = new Table(players, seed).hydrated.players.map(
                    (player) => player.color
                )
                expect(colors).not.toContain(Color.Purple)
            }
        }
        expect(new Table(6).hydrated.players.map((player) => player.color)).toContain(Color.Purple)
    })
})

describe('the minimum bid (Capitalization)', () => {
    it('is the dividend with the offered share sold, rounded up', () => {
        const state = new Table(4).hydrated
        const nyc = state.railroad(RailroadId.NYC)
        nyc.track.push('buffalo')
        state.developed.push('buffalo')
        nyc.shares = holdings('dana', 'rhys', 'ann')
        expect(minimumBid(state, RailroadId.NYC)).toBe(4)
    })
})
