import { describe, expect, it } from 'vitest'
import { segmentOf } from '../components/board.js'
import { deckFor, neutralDeck } from '../components/cards.js'
import { BRANDS } from '../components/brands.js'
import { Dimension } from '../components/dimensions.js'
import { StationType, sharedSupply } from '../components/stations.js'
import { RESEARCH_TRACKS } from '../components/tracks.js'
import { Vehicle, vehicleCounts } from '../components/vehicles.js'
import { FIRST_LINE, factoryOf, orderOf, specs, station } from '../testing/position.js'
import { Table } from '../testing/table.js'
import { waresOf } from './dealers.js'
import { growDemand, segmentPrices, spotNiche } from './demand.js'
import { advanceExpectations } from './expectations.js'
import { focusOrder, openFocus, settleFocus } from './focus.js'
import { Axis, type HydratedHorselessGameState } from './gameState.js'
import type { Rect } from './geometry.js'
import {
    canSell,
    outlookOf,
    requirement,
    saleOptions,
    saleProblem,
    sell,
    windowPlacements
} from './selling.js'

function market(count = 3): HydratedHorselessGameState {
    const { hydrated: state } = new Table(count)
    state.year = 1
    state.market = []
    state.prices = [6, 0, 0, 0]
    state.tracks = {
        [Axis.Bottom]: Dimension.Safety,
        [Axis.Left]: Dimension.Range,
        obsolete: Axis.Bottom,
        offBoard: [Dimension.Reliability, Dimension.Speed, Dimension.Design]
    }
    return state
}

function buyers(
    state: HydratedHorselessGameState,
    x: number,
    y: number,
    family: number,
    truck = 0
) {
    Object.assign(state.openNiche(x, y).buyers, { family, truck })
}

const rect = (x: number, y: number, width: number, height: number): Rect => ({
    x,
    y,
    width,
    height
})

describe('the components', () => {
    it('has a station for every level of every track', () => {
        for (const track of Object.values(RESEARCH_TRACKS)) {
            expect(track.map(({ level }) => level)).toEqual([1, 2, 3, 4, 5, 6])
            expect(track.filter(({ clock }) => clock).map(({ level }) => level)).toEqual([4, 6])
        }
    })

    it('has one tile to spare of the stations each player color brings once', () => {
        expect(sharedSupply(StationType.Engine, 3)).toBe(4)
        expect(sharedSupply(StationType.Battery, 3)).toBe(6)
        expect(sharedSupply(StationType.FamilyLine, 3)).toBe(6)
        expect(sharedSupply(StationType.Marketing, 3)).toBeUndefined()
    })

    it('leaves eight cards each and six neutral ones in the introductory game', () => {
        for (const brand of BRANDS) {
            expect(deckFor(brand, false)).toHaveLength(17)
            expect(deckFor(brand, true)).toHaveLength(8)
        }
        expect(neutralDeck(false)).toHaveLength(7)
        expect(neutralDeck(true)).toHaveLength(6)
    })
})

describe('the market', () => {
    it('is cut into four price segments', () => {
        expect([segmentOf(0, 0), segmentOf(3, 0), segmentOf(1, 3)]).toEqual([0, 0, 1])
        expect([segmentOf(7, 0), segmentOf(4, 4), segmentOf(6, 6)]).toEqual([1, 2, 3])
    })

    it('gives the highest price to the highest segment with buyers and skips empty ones', () => {
        const state = market()
        buyers(state, 0, 0, 1)
        expect(segmentPrices(state)).toEqual([6, 0, 0, 0])
        buyers(state, 7, 7, 1)
        expect(segmentPrices(state)).toEqual([4, 0, 0, 6])
        buyers(state, 4, 1, 1)
        buyers(state, 5, 5, 1)
        expect(segmentPrices(state)).toEqual([2, 3, 4, 6])
    })

    it('asks one more spec for every second niche, from the minimum up', () => {
        const state = market()
        const asked = (axis: Axis) => [0, 1, 2, 7].map((index) => requirement(state, axis, index))
        expect(asked(Axis.Bottom)).toEqual([0, 0, 1, 3])
        state.minimums[Dimension.Safety] = 1
        expect(asked(Axis.Bottom)).toEqual([1, 1, 2, 4])
        expect(asked(Axis.Left)).toEqual([0, 0, 1, 3])
    })
})

describe('selling', () => {
    function seller(assembly = 3) {
        const state = market()
        const player = state.getPlayerState('ann')
        player.factory = factoryOf(orderOf(FIRST_LINE))
        player.assembly = assembly
        return { state, player }
    }

    it('sells to everyone it can in one niche, at the price of the segment', () => {
        const { state, player } = seller(2)
        buyers(state, 0, 0, 3)
        const report = sell(state, player, '1-2', rect(0, 0, 2, 1), { x: 0, y: 0 })
        expect(report).toMatchObject({ sold: { family: 2 }, price: 6, proceeds: 12, wealth: 12 })
        expect(state.niche(0, 0)?.buyers.family).toBe(1)
        expect(canSell(state, 'ann')).toBe(false)
    })

    it('adds a dollar for a truck and two for a sports car', () => {
        const { state, player } = seller(2)
        player.factory = factoryOf(
            orderOf([
                ...FIRST_LINE,
                station('1-3', StationType.TruckLine, 3, 2),
                station('1-4', StationType.SportsLine, 9, 3, 1)
            ])
        )
        Object.assign(state.openNiche(1, 1).buyers, { family: 1, sports: 1, truck: 1 })
        const report = sell(state, player, '1-2', rect(0, 1, 2, 1), { x: 1, y: 1 })
        expect(report.sold).toEqual({ family: 1, sports: 1, truck: 1 })
        expect(report.proceeds).toBe(6 + 8 + 7)
    })

    it('lays a window only over niches within the specs, though it may stick out', () => {
        const { state, player } = seller()
        buyers(state, 0, 0, 1)
        buyers(state, 1, 1, 1)
        const [{ brochure }] = outlookOf(state, player)
        const places = windowPlacements(state, brochure)
        expect(places).toContainEqual(rect(0, 0, 2, 1))
        expect(places).toContainEqual(rect(-1, 0, 2, 1))
        expect(places).toContainEqual(rect(1, -1, 1, 2))
        expect(places).not.toContainEqual(rect(1, 0, 2, 1))
        const problem = (window: Rect, niche = { x: 1, y: 0 }) =>
            saleProblem(state, player, '1-2', window, niche)
        expect(problem(rect(1, 0, 2, 1))).toMatch(/beyond the specs/)
        expect(problem(rect(0, 0, 2, 2))).toMatch(/beyond the specs/)
        expect(problem(rect(0, 0, 2, 1))).toMatch(/nobody to sell to/)
        expect(problem(rect(0, 0, 2, 1), { x: 1, y: 1 })).toMatch(/outside the window/)
        expect(problem(rect(0, 1, 2, 1), { x: 1, y: 1 })).toBeUndefined()
    })

    it('turns a window of an absurd size down at once', () => {
        const { state, player } = seller()
        buyers(state, 0, 0, 1)
        const sizeless = rect(0, 0, 1e9, 1e9)
        expect(saleProblem(state, player, '1-2', sizeless, { x: 0, y: 0 })).toBeDefined()
    })

    it('keeps the window where it was put', () => {
        const { state, player } = seller()
        buyers(state, 0, 0, 1)
        buyers(state, 1, 0, 1)
        buyers(state, 0, 1, 1)
        sell(state, player, '1-2', rect(0, 0, 2, 1), { x: 0, y: 0 })
        expect(saleOptions(state, player)).toEqual([
            { dealerId: '1-2', rect: rect(0, 0, 2, 1), niche: { x: 1, y: 0 } }
        ])
        expect(saleProblem(state, player, '1-2', rect(0, 1, 2, 1), { x: 0, y: 1 })).toMatch(
            /stays where it is/
        )
    })

    it('keeps a dealership that misses any minimum out of the market', () => {
        const { state, player } = seller()
        buyers(state, 0, 0, 1)
        state.minimums[Dimension.Design] = 1
        expect(saleOptions(state, player)).toEqual([])
    })

    it('has nothing for buyers of a vehicle it does not make', () => {
        const { state } = seller()
        buyers(state, 0, 0, 0, 2)
        expect(canSell(state, 'ann')).toBe(false)
    })

    it('shares what a mainline makes between the dealerships beside it', () => {
        const { state, player } = seller(2)
        player.factory = factoryOf(
            orderOf([...FIRST_LINE, station('1-3', StationType.MediumDealer, 9, 7, 1)].slice(0, 2))
        )
        player.factory.stations.push(station('1-3', StationType.MediumDealer, 5, 1))
        player.factory.stations.push(station('1-4', StationType.FamilyLine, 9, 4, 1))
        // The second line stands beside both dealerships, the first only beside the small one.
        buyers(state, 0, 0, 5)
        buyers(state, 1, 1, 5)
        const stock = () => outlookOf(state, player).map((outlook) => outlook.stock.family)
        expect(stock()).toEqual([4, 2])
        expect(waresOf(state, player).family).toBe(4)
        sell(state, player, '1-3', rect(0, 0, 2, 1), { x: 0, y: 0 })
        expect(stock()).toEqual([2, 0])
        sell(state, player, '1-2', rect(0, 1, 2, 1), { x: 1, y: 1 })
        expect(stock()).toEqual([0, 0])
    })
})

describe('growing demand', () => {
    it('reads a card in the quadrant it lies at', () => {
        const spot = { column: 1, row: 3, vehicle: Vehicle.Family }
        expect(spotNiche(spot, 1)).toEqual({ x: 1, y: 0 })
        expect(spotNiche(spot, 2)).toEqual({ x: 5, y: 0 })
        expect(spotNiche(spot, 3)).toEqual({ x: 1, y: 4 })
        expect(spotNiche({ ...spot, row: 0 }, 4)).toEqual({ x: 5, y: 7 })
    })

    it('brings a buyer for each spark, up to two for each, and neutral ones without limit', () => {
        const state = market(4)
        state.niche(0, 0)
        const full = (x: number, y: number, sparks: number, cars: number) => {
            const niche = state.openNiche(x, y)
            niche.sparks = { ...vehicleCounts(), sports: sparks }
            niche.buyers = { ...vehicleCounts(), sports: cars }
        }
        full(7, 7, 2, 0)
        full(6, 7, 2, 3)
        full(5, 7, 2, 4)
        const report = growDemand(state)
        const cars = [7, 6, 5].map((x) => state.niche(x, 7)?.buyers.sports)
        expect(cars).toEqual([2, 4, 4])
        expect(report.buyers.map(({ count }) => count)).toEqual([2, 1])
        expect(report.neutral.map(({ quadrant }) => quadrant)).toEqual([2, 3, 1, 1])
        expect(new Set(report.neutral.map(({ cardId }) => cardId)).size).toBe(4)
    })

    it('places the sparks of the cards and counts their punch clocks', () => {
        const state = market()
        const ann = state.getPlayerState('ann')
        const cards = deckFor(ann.brand, false)
        const { id, clocks } = cards[0]
        state.cardsInPlay = [{ playerId: 'ann', quadrant: 4, cardId: id }]
        state.timecard = { clocks: 3, flipped: false }
        const report = growDemand(state)
        expect(report.cards[0].sparks.reduce((sum, { count }) => sum + count, 0)).toBe(2)
        expect(state.timecard).toEqual({ clocks: 3 - clocks, flipped: false })
        expect(ann.playedCards).toEqual([id])
        expect(state.prices[3]).toBe(6)
    })
})

describe('the timecard', () => {
    it('turns over instead of reaching nought and then stays there', () => {
        const state = market()
        state.timecard = { clocks: 2, flipped: false }
        state.tick(1)
        expect(state.timecard).toEqual({ clocks: 1, flipped: false })
        state.tick(1)
        expect(state.timecard).toEqual({ clocks: 0, flipped: true })
        state.tick(3)
        expect(state.timecard).toEqual({ clocks: 0, flipped: true })
    })
})

describe('expectations', () => {
    function researched(levels: Partial<Record<Dimension, number[]>>) {
        const state = market()
        state.players.forEach((player, index) => {
            player.research = specs({})
            for (const dimension of Object.values(Dimension)) {
                player.research[dimension] = levels[dimension]?.[index] ?? 0
            }
        })
        return state
    }

    it('scraps the obsolete dimension and brings in the most innovative one', () => {
        const state = researched({ reliability: [1, 1, 1], speed: [2, 1, 1], safety: [6, 6, 6] })
        const report = advanceExpectations(state)
        expect(report).toMatchObject({
            axis: Axis.Bottom,
            scrapped: Dimension.Safety,
            minimum: 1,
            introduced: Dimension.Speed,
            startsAt: 0
        })
        expect(state.tracks).toEqual({
            bottom: Dimension.Speed,
            left: Dimension.Range,
            obsolete: Axis.Left,
            offBoard: [Dimension.Reliability, Dimension.Design, Dimension.Safety]
        })
        expect(state.minimums).toEqual(specs({ safety: 1 }))
    })

    it('breaks a tie by the marker furthest past the indicator, not along the track', () => {
        const state = researched({ reliability: [4, 1, 1], speed: [2, 0, 0], design: [1, 1, 0] })
        state.minimums[Dimension.Reliability] = 3
        state.minimums[Dimension.Design] = 0
        state.tracks.offBoard = [Dimension.Reliability, Dimension.Design, Dimension.Speed]
        const report = advanceExpectations(state)
        expect(report.innovations).toEqual([
            { dimension: Dimension.Speed, points: 2, lead: 2 },
            { dimension: Dimension.Design, points: 2, lead: 1 },
            { dimension: Dimension.Reliability, points: 1, lead: 1 }
        ])
    })

    it('then takes the top track', () => {
        const state = researched({})
        expect(advanceExpectations(state).introduced).toBe(Dimension.Reliability)
    })
})

describe('focus', () => {
    it('asks the most Gantt charts first and the higher engineering focus on a tie', () => {
        const state = market(4)
        const gantt: Record<string, number> = { ann: 2, ben: 5, cleo: 2, dirk: 3 }
        for (const player of state.players) player.gantt = gantt[player.playerId]
        expect(focusOrder(state)).toEqual(['ben', 'dirk', 'ann', 'cleo'])
    })

    it('fills the open slots with those who passed, in their old order', () => {
        const state = market(4)
        openFocus(state)
        state.focus = { slots: [null, 'ann', null, null], passed: ['ben', 'cleo', 'dirk'] }
        expect(settleFocus(state)).toEqual({
            before: ['ann', 'ben', 'cleo', 'dirk'],
            after: ['ben', 'ann', 'cleo', 'dirk']
        })
        expect(state.salesOrder).toEqual(['dirk', 'cleo', 'ann', 'ben'])
    })
})
