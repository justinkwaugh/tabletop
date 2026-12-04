import { describe, expect, it } from 'vitest'
import { RailroadId } from '../maps/types.js'
import { CardKind } from './cards.js'
import { fixtureMap, fundRailroad, hydratedState } from '../testing/state.js'
import { payShareholders } from './payouts.js'

const { CRIP, ATSF, KP } = RailroadId

describe('control of a railroad', () => {
    it('belongs to the player with the most of its shares', () => {
        const state = hydratedState(4, fixtureMap)
        fundRailroad(state, CRIP, { owners: ['dana', 'dana', 'rhys'], treasury: 0 })
        expect(state.controllers(CRIP)).toEqual(['dana'])
        expect(state.controls(CRIP, 'rhys')).toBe(false)
    })

    it('is shared by every player tied for the most shares', () => {
        const state = hydratedState(4, fixtureMap)
        fundRailroad(state, CRIP, { owners: ['dana', 'rhys', 'ann', 'rhys', 'dana'], treasury: 0 })
        expect(state.controllers(CRIP).sort()).toEqual(['dana', 'rhys'])
    })

    it('belongs to nobody before a share is sold', () => {
        expect(hydratedState(4, fixtureMap).controllers(CRIP)).toEqual([])
    })
})

describe('shares', () => {
    it('count what each player holds and what is left unsold', () => {
        const state = hydratedState(4, fixtureMap)
        fundRailroad(state, CRIP, { owners: ['dana', 'dana', 'rhys'], treasury: 0 })
        fundRailroad(state, KP, { owners: ['dana'], treasury: 0 })
        expect(state.sharesHeld(CRIP, 'dana')).toBe(2)
        expect(state.unsoldShares(CRIP)).toBe(2)
        expect(state.holdings('dana')).toEqual([
            { railroadId: CRIP, shares: 2 },
            { railroadId: KP, shares: 1 }
        ])
    })
})

describe('a railroad able to build', () => {
    it('has at least $5 in its treasury', () => {
        const state = hydratedState(4, fixtureMap)
        fundRailroad(state, CRIP, { owners: ['dana'], treasury: 4, links: ['ash-birch'] })
        expect(state.canBuild(CRIP, false)).toBe(false)
        state.railroad(CRIP).treasury = 5
        expect(state.canBuild(CRIP, false)).toBe(true)
    })

    it('builds a double only with $15', () => {
        const state = hydratedState(4, fixtureMap)
        fundRailroad(state, CRIP, { owners: ['dana'], treasury: 14, links: ['ash-birch'] })
        expect(state.doubleBuilds(CRIP)).toEqual([])
        state.railroad(CRIP).treasury = 15
        expect(state.doubleBuilds(CRIP)).toContainEqual(['birch-cedar', 'cedar-elm'])
    })

    it('makes a Western Build only when its treasury covers the rising cost', () => {
        const state = hydratedState(4, fixtureMap)
        fundRailroad(state, CRIP, { owners: ['dana'], treasury: 15, links: ['ash-birch'] })
        expect(state.westernBuildOptions(CRIP)).toEqual(['west-a'])
        state.westernBuilds.push({ boxId: 'west-c', railroadId: ATSF })
        expect(state.westernBuildCost()).toBe(20)
        expect(state.westernBuildOptions(CRIP)).toEqual([])
    })

    it('may build with a personal card when a Western Build is its only build', () => {
        const state = hydratedState(4, fixtureMap)
        fundRailroad(state, ATSF, { owners: ['rhys'], treasury: 20, links: ['ash-hazel'] })
        fundRailroad(state, CRIP, {
            owners: ['dana'],
            treasury: 0,
            links: ['ash-birch', 'birch-cedar', 'birch-dogwood', 'cedar-elm', 'dogwood-elm']
        })
        fundRailroad(state, KP, { owners: ['ann'], treasury: 0, links: ['gum-juniper', 'fir-gum'] })
        state.track.push({ linkId: 'gum-hazel', railroadId: KP })
        expect(state.singleBuilds(ATSF)).toEqual([])
        expect(state.canBuild(ATSF, false)).toBe(true)
        expect(state.canBuild(ATSF, true)).toBe(false)
    })
})

describe('the railroads a player may build with', () => {
    it('are those they control that can build', () => {
        const state = hydratedState(4, fixtureMap)
        fundRailroad(state, CRIP, { owners: ['dana'], treasury: 10, links: ['ash-birch'] })
        fundRailroad(state, KP, { owners: ['rhys'], treasury: 10, links: ['gum-juniper'] })
        expect(state.buildableRailroads(false)).toEqual([CRIP, KP])
        expect(state.ownBuildableRailroads('dana', false)).toEqual([CRIP])
        expect(state.builderRailroads('dana', false)).toEqual([CRIP])
        expect(state.builderRailroads('ann', false)).toEqual([])
    })

    it('are the delegated railroad alone for its chosen builder', () => {
        const state = hydratedState(4, fixtureMap)
        fundRailroad(state, CRIP, { owners: ['dana'], treasury: 10, links: ['ash-birch'] })
        fundRailroad(state, KP, { owners: ['dana'], treasury: 10, links: ['gum-juniper'] })
        state.delegation = { railroadId: KP, builderId: 'dana' }
        expect(state.builderRailroads('dana', false)).toEqual([KP])
        expect(state.builderRailroads('rhys', false)).toEqual([])
    })
})

describe('a railroad’s figures', () => {
    it('give its income, value, minimum bid, dividend and final payoff per share', () => {
        const state = hydratedState(4, fixtureMap)
        fundRailroad(state, CRIP, {
            owners: ['dana', 'dana', 'rhys'],
            treasury: 0,
            links: ['ash-birch', 'birch-cedar', 'cedar-elm']
        })
        expect(state.income(CRIP)).toBe(9)
        expect(state.value(CRIP)).toBe(15)
        expect(state.minimumBid(CRIP)).toBe(3)
        expect(state.dividendPerShare(CRIP)).toBe(2)
        expect(state.finalPayoffPerShare(CRIP)).toBe(Math.ceil((15 + 9) / 3))
    })
})

describe('a player’s prospects', () => {
    it('show the next dividend, which is the final payoff once seven have been paid', () => {
        const state = hydratedState(4, fixtureMap)
        fundRailroad(state, CRIP, {
            owners: ['dana', 'dana', 'rhys'],
            treasury: 0,
            links: ['ash-birch', 'birch-cedar', 'cedar-elm']
        })
        expect(state.nextDividend('dana')).toBe(2 * 2)
        state.used[CardKind.PayDividends] = 7
        expect(state.isFinalPayoffNext()).toBe(true)
        expect(state.nextDividend('dana')).toBe(2 * 8)
    })

    it('show cash as if the game ended now', () => {
        const state = hydratedState(4, fixtureMap)
        fundRailroad(state, CRIP, {
            owners: ['dana', 'dana', 'rhys'],
            treasury: 0,
            links: ['ash-birch', 'birch-cedar', 'cedar-elm']
        })
        expect(state.projectedFinalCash('dana')).toBe(70 + 2 * 8)
        expect(state.projectedFinalCash('ann')).toBe(70)
    })
})

describe('paying shareholders', () => {
    it('pays each player the rate for every share they hold, from the bank', () => {
        const state = hydratedState(4, fixtureMap)
        fundRailroad(state, CRIP, { owners: ['dana', 'dana', 'rhys'], treasury: 7 })
        const payouts = payShareholders(state, [{ railroadId: CRIP, perShare: 4 }])
        expect(payouts).toContainEqual({ playerId: 'dana', amount: 8 })
        expect(payouts).toContainEqual({ playerId: 'rhys', amount: 4 })
        expect(state.getPlayerState('dana').cash).toBe(78)
        expect(state.railroad(CRIP).treasury).toBe(7)
    })
})
