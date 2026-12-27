import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import {
    DescendingSaleModel,
    RouteEvaluation,
    atRunningStep,
    certificatesOwnedBy,
    finiteCashOwnedBy,
    evaluateSharePurchase
} from '@tabletop/18xx'
import { edit, kit, opened, place, setCash, type Table } from '../test/kit.js'
import { boeIncome } from './boe.js'
import { comLaunched, sydneyAdelaideLinked } from './com.js'
import { BankOfEnglandId1848, CentralAustralianId1848, QueenslandId1848 } from './companies.js'
import { DescendingSaleRules1848 } from './opening.js'
import { companyOrder1848 } from './operating.js'
import { RouteRules1848 } from './routes.js'
import type { State1848 } from './state.js'
import { CompanyRules1848, StockRules1848, boePrice, certificateLimit1848 } from './stock.js'
import { Market1848 } from './stockMarket.js'
import { TileSet1848 } from './tiles.js'

/** Melbourne, through Albury & Wodonga, to Canberra: two cities and the Victoria border. */
function melbourneToCanberra(state: State1848) {
    place(state, 'H6', ['57', '6', '5'], ['G6'])
    place(state, 'G6', ['1', '2', '55', '56', '69'], ['H6', 'G7'])
    place(state, 'G7', ['57', '6', '5'], ['G6'])
}

function evaluate(game: Table, companyId: string, trainId: string, hexes: readonly string[]) {
    const state = atRunningStep(game.hydrated, companyId)
    const start = { locationId: hexes[0], nodeId: 'city' }
    const route = kit.route(state, trainId, start, hexes.slice(1))
    return new RouteEvaluation(state, RouteRules1848).evaluateRoute(companyId, route)
}

describe('the private sale (§3.1)', () => {
    it('lowers a private £5 a turn to its floor, the Melbourne & Hobson’s Bay to nothing', () => {
        const game = kit.table(4, 1)
        for (let turn = 0; turn < 6; turn++) game.act('LowerLotPrice', { lotId: 'P1' })
        expect(game.state.descendingSale?.prices.P1).toBe(0)
        expect(game.valid()).not.toContain('PassDescendingSale')
        expect(() => game.act('LowerLotPrice', { lotId: 'P1' })).toThrow()
        expect(DescendingSaleRules1848.floor('P6')).toBe(200)
    })

    it('lets only a player who owns a private pass, and pays the owned privates when all pass', () => {
        const game = kit.table(3, 1)
        const [first, second, third] = game.state.turnManager.turnOrder
        game.act('BuyLotAtPrice', { lotId: 'P1' })
        game.act('BuyLotAtPrice', { lotId: 'P2' })
        game.act('BuyLotAtPrice', { lotId: 'P3' })
        const cash = (playerId: string) =>
            finiteCashOwnedBy(game.state, { kind: 'player', playerId })
        const before = [first, second, third].map(cash)
        expect(game.valid()).toContain('PassDescendingSale')
        game.act('PassDescendingSale')
        game.act('PassDescendingSale')
        game.act('PassDescendingSale')
        expect([first, second, third].map(cash)).toEqual([
            before[0] + 5,
            before[1] + 10,
            before[2] + 15
        ])
        expect(game.state.machineState).toBe('DescendingSale')
    })

    it('gives the Trans-Australian’s buyer a QR share and the North Australian’s the CAR at £100', () => {
        const game = kit.table(4, 1)
        const buyer = game.player
        game.act('BuyLotAtPrice', { lotId: 'P5' })
        const next = game.player
        game.act('BuyLotAtPrice', { lotId: 'P6' })
        const holds = (playerId: string, certificateId: string) =>
            certificatesOwnedBy(game.state, { kind: 'player', playerId }).some(
                (certificate) => certificate.id === certificateId
            )
        expect(holds(buyer, `${QueenslandId1848}:share:1`)).toBe(true)
        expect(holds(next, `${CentralAustralianId1848}:president`)).toBe(true)
        expect(Market1848.companySpace(game.state.stockMarket, CentralAustralianId1848).price).toBe(
            100
        )
    })

    it('gives priority to the player after the last buyer once every private is sold', () => {
        const game = kit.table(4, 1)
        const order = game.state.turnManager.turnOrder
        for (const lotId of ['P1', 'P2', 'P3', 'P4', 'P5']) game.act('BuyLotAtPrice', { lotId })
        const last = game.player
        game.act('BuyLotAtPrice', { lotId: 'P6' })
        expect(game.state.machineState).toBe('StockRound')
        expect(game.player).toBe(order[(order.indexOf(last) + 1) % order.length])
        expect(new DescendingSaleModel(game.hydrated, DescendingSaleRules1848).sale.completed).toBe(
            true
        )
    })
})

describe('the Bank of England (§5.4)', () => {
    it('sells its shares at its loan track price, to a holding of 60%', () => {
        const game = opened(4, 2)
        expect(boePrice(game.state)).toBe(70)
        const share = () =>
            game.state.certificates.find(
                (certificate) =>
                    certificate.companyId === BankOfEnglandId1848 &&
                    certificate.owner.kind === 'bank'
            )
        const buyer = game.player
        edit(game, (state) => setCash(state, { kind: 'player', playerId: buyer }, 5000))
        for (let bought = 0; bought < 6; bought++) {
            const certificate = share()
            assertExists(certificate, 'A share is left')
            game.act('BuyShares', {
                buyer: { kind: 'player', playerId: game.player },
                certificateId: certificate.id,
                expectedPrice: 70
            })
            while (game.player !== buyer) game.act('FinishStockTurn')
        }
        const seventh = share()
        assertExists(seventh, 'Four shares are left')
        expect(
            evaluateSharePurchase(
                game.hydrated,
                {
                    playerId: buyer,
                    buyer: { kind: 'player', playerId: buyer },
                    certificateId: seventh.id
                },
                StockRules1848
            ).reason
        ).toBeDefined()
    })

    it('pays its phase’s basic income and the cities under its stations', () => {
        const game = opened(4, 2)
        edit(game, (state) => {
            state.phaseId = '3'
            place(state, 'H6', ['57'], ['G6'])
            const station = state.stations.find((entry) => entry.companyId === 'VR')
            assertExists(station, 'VR has a station')
            Object.assign(station, {
                companyId: BankOfEnglandId1848,
                status: 'placed',
                position: { locationId: 'H6', nodeId: 'city', slot: 0 }
            })
        })
        expect(boeIncome(game.hydrated)).toBe(100 + 20)
    })
})

describe('routes (§7.6, §8.2, §10.4)', () => {
    it('counts the Victoria border as a stop a plus train may cross beyond its range', () => {
        const game = opened(4, 3)
        edit(game, (state) => {
            kit.operated(state, 'VR', game.player)
            melbourneToCanberra(state)
            kit.giveTrain(state, 'VR', '2')
            kit.giveTrain(state, 'VR', '2+')
        })
        const two = kit.ownedTrainId(game, 'VR', '2')
        const plus = kit.ownedTrainId(game, 'VR', '2+')
        expect(evaluate(game, 'VR', two, ['H6', 'G6', 'G7']).reason).toMatch(/distance/)
        const result = evaluate(game, 'VR', plus, ['H6', 'G6', 'G7']).result
        expect(result?.distance).toBe(3)
        expect(result?.revenue).toBe(20 + 10 + 20)
    })

    it('pays the K-K bonus for two K cities on one route', () => {
        const game = opened(4, 3)
        edit(game, (state) => {
            state.phaseId = '8'
            kit.operated(state, 'VR', game.player)
            place(state, 'H6', ['57'], ['G6'])
            place(state, 'G6', ['1', '2', '55', '56', '69'], ['H6', 'G7'])
            place(state, 'G7', ['5', '6', '57'], ['G6', 'F8'])
            place(state, 'F8', ['64', '65', '66', '67', '68'], ['G7', 'F9'])
            place(state, 'F9', ['57'], ['F8'])
            kit.giveTrain(state, 'VR', 'D')
        })
        const diesel = kit.ownedTrainId(game, 'VR', 'D')
        const result = evaluate(game, 'VR', diesel, ['H6', 'G6', 'G7', 'F8', 'F9']).result
        expect(result?.bonuses?.map((bonus) => bonus.amount)).toEqual([50])
    })

    it('runs the 2E from the company’s station to Alice Springs, counting only those two', () => {
        const game = opened(4, 3)
        edit(game, (state) => {
            state.phaseId = '5'
            kit.operated(state, 'CAR', game.player)
            place(state, 'E2', ['57'], ['D3'])
            place(state, 'D3', ['9', '8', '7'], ['E2', 'C2'])
            place(state, 'C2', ['9', '8', '7'], ['D3', 'B3'])
            place(state, 'B3', ['9', '8', '7'], ['C2', 'A2'])
            kit.giveTrain(state, 'CAR', '2E')
        })
        const ghan = kit.ownedTrainId(game, 'CAR', '2E')
        const result = evaluate(game, 'CAR', ghan, ['E2', 'D3', 'C2', 'B3', 'A2']).result
        expect(result?.revenue).toBe(20 + 40)
        expect(result?.bonuses).toBeUndefined()
    })

    it('ends the 2E only at its company’s stations and passes a second one uncounted', () => {
        const game = opened(4, 3)
        edit(game, (state) => {
            state.phaseId = '5'
            kit.operated(state, 'CAR', game.player)
            place(state, 'E1', ['57', '6', '5'], ['E2'])
            place(state, 'E2', ['57', '6', '5'], ['E1', 'D3'])
            place(state, 'D3', ['9', '8', '7'], ['E2', 'C2'])
            place(state, 'C2', ['9', '8', '7'], ['D3', 'B3'])
            place(state, 'B3', ['9', '8', '7'], ['C2', 'A2'])
            kit.giveTrain(state, 'CAR', '2E')
        })
        const ghan = kit.ownedTrainId(game, 'CAR', '2E')
        const fromEdge = ['E1', 'E2', 'D3', 'C2', 'B3', 'A2']
        expect(evaluate(game, 'CAR', ghan, fromEdge).reason).toBe(
            'A route may not begin or end there.'
        )
        edit(game, (state) => {
            const station = state.stations.find(
                (entry) => entry.companyId === 'CAR' && entry.status !== 'placed'
            )
            assertExists(station, 'The CAR has a station to place')
            Object.assign(station, {
                status: 'placed',
                position: { locationId: 'E1', nodeId: 'city', slot: 0 }
            })
        })
        const evaluated = evaluate(game, 'CAR', ghan, fromEdge).result
        expect(evaluated?.revenue).toBe(20 + 40)
        expect(evaluated?.payments.map((payment) => payment.locationId)).toEqual(['E1', 'A2'])
        const state = atRunningStep(game.hydrated, 'CAR')
        const route = kit.route(
            state,
            ghan,
            { locationId: 'E1', nodeId: 'city' },
            fromEdge.slice(1)
        )
        expect(new RouteEvaluation(state, RouteRules1848).optionalStops('CAR', route)).toEqual([])
        expect(evaluate(game, 'CAR', ghan, ['E1', 'E2']).reason).toBe(
            'The 2E train must run to its destination.'
        )
    })
})

describe('the COM (§5.3)', () => {
    it('waits for Sydney and Adelaide to be linked, or a 6, stations ignored', () => {
        const game = opened(4, 4)
        edit(game, (state) => {
            const com = state.companies.find((company) => company.id === 'COM')
            assertExists(com, 'The COM exists')
            Object.assign(com, { started: true, floated: true, parPrice: 100 })
            Market1848.placeMarker(state.stockMarket, 'COM', '1:5')
            kit.operated(state, 'NSW', game.player)
        })
        expect(comLaunched(game.hydrated)).toBe(false)
        edit(game, (state) => {
            place(state, 'G3', ['57'], ['G4'])
            place(state, 'G4', ['9'], ['G3', 'G5'])
            place(state, 'G5', ['64', '65', '66', '67', '68'], ['G4', 'G6'])
            place(state, 'G6', ['1', '2', '55', '56', '69'], ['G5', 'G7'])
            place(state, 'G7', ['5', '6', '57'], ['G6', 'F8'])
            place(state, 'F8', ['64', '65', '66', '67', '68'], ['G7', 'F9'])
            place(state, 'F9', ['57'], ['F8'])
        })
        expect(sydneyAdelaideLinked(game.hydrated)).toBe(true)
        expect(comLaunched(game.hydrated)).toBe(true)
        edit(game, (state) => {
            state.tileInventory = TileSet1848.createInventory()
            state.phaseId = '6'
        })
        expect(companyOrder1848(game.hydrated)).toContain('COM')
    })

    it('floats at 60% sold with nothing in its treasury, its capital coming at launch', () => {
        const game = opened(4, 4)
        edit(game, (state) => {
            for (const companyId of ['COM', 'NSW']) {
                const company = state.companies.find((entry) => entry.id === companyId)
                assertExists(company, 'The company exists')
                Object.assign(company, { started: true, parPrice: 100 })
                for (const certificate of state.certificates)
                    if (
                        certificate.companyId === companyId &&
                        certificate.kind === 'share' &&
                        (certificate.president || /:share:[1-4]$/.test(certificate.id))
                    ) {
                        certificate.owner = { kind: 'player', playerId: game.player }
                        delete certificate.poolId
                    }
            }
        })
        expect(CompanyRules1848.flotationPayments(game.hydrated, 'COM')).toEqual([])
        expect(CompanyRules1848.flotationPayments(game.hydrated, 'NSW')).toMatchObject([
            { to: { kind: 'company', companyId: 'NSW' }, amount: 1000 }
        ])
    })
})

describe('certificate limits (§5.5.4, §12.2)', () => {
    it('fall with every receivership, and further for the former director', () => {
        const game = opened(4, 5)
        const [director, other] = game.state.turnManager.turnOrder
        expect(certificateLimit1848(game.hydrated, director)).toBe(17)
        edit(game, (state) => {
            const company = state.companies.find((entry) => entry.id === 'WA')
            assertExists(company, 'WA exists')
            company.closed = true
            state.receiverships.push({ companyId: 'WA', formerDirectorId: director })
        })
        expect(certificateLimit1848(game.hydrated, director)).toBe(13)
        expect(certificateLimit1848(game.hydrated, other)).toBe(15)
    })
})
