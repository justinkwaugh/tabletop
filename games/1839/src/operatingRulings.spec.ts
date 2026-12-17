import { describe, expect, it } from 'vitest'
import {
    RouteEvaluation,
    TrackConstruction,
    atRunningStep,
    crisisSales,
    finiteCashOwnedBy,
    getCompany,
    controllingOwner,
    markTurn,
    sharesOwned,
    trainsOwnedBy,
    treasuryPoolId
} from '@tabletop/18xx'
import { assertExists } from '@tabletop/common'
import { Random, botMove, captured, playUntil } from '../test/bot.js'
import { kabinetRequestable } from './kabinetRequest.js'
import {
    canSwapStations,
    kabinetOwnerId,
    kabinetPositions,
    kabinetStations,
    swappableStations
} from './stations.js'
import { edit, kit, opened, type Table } from '../test/kit.js'
import { isLocal, isPublicCompany } from './companies.js'
import { CashCrisisRules1839 } from './crises.js'
import { EarningsRules1839 } from './earnings.js'
import { isGovernmentStation } from './government.js'
import { GovernmentId1839, RoosendaalId } from './ids.js'
import { TileSet1839 } from './tiles.js'
import { DiepenbrockTrain1839 } from './trains.js'
import { TrackRules1839 } from './track.js'
import { nationalizationDecision } from './nationalization.js'
import { companyOrder1839 } from './order.js'
import { RouteRules1839, swappedMark } from './routes.js'
import { Market1839 } from './stockMarket.js'
import type { State1839 } from './state.js'
import { CompanyRules1839 } from './stock.js'
import { treasurySales } from './treasurySales.js'

const position = captured(4, 15, {
    sold: (table) =>
        table.state.machineState === 'FundingTrain' &&
        table.actions.at(-1)?.type === 'SellFundingShares' &&
        !table.state.heldSales,
    indebted: (table) =>
        table.state.machineState === 'RaisingCash' &&
        crisisSales(table.hydrated, CashCrisisRules1839, table.player).length > 0,
    fee: (table) => table.state.machineState === 'PayingFee' && table.valid().includes('PayFee'),
    issued: (table) => table.actions.slice(-5).some(({ type }) => type === 'IssueTreasuryShares'),
    nationalizing: (table) => table.state.machineState === 'Nationalizing'
})

/** Puts a company's first station in a hex's city, and a train in its hands. */
function equip(
    state: State1839,
    companyId: string,
    definitionId: string,
    position: { locationId: string; nodeId: string; slot: number }
): string {
    const station = state.stations.findIndex(
        (entry) => entry.companyId === companyId && entry.status === 'available'
    )
    const { id } = state.stations[station]
    state.stations[station] = { id, companyId, status: 'placed', position }
    const train = state.trainInventory.trains.find(
        (entry) => entry.definitionId === definitionId && entry.status === 'depot'
    )
    assertExists(train, `A ${definitionId} is on sale`)
    Object.assign(train, { status: 'owned', owner: { kind: 'company', companyId } })
    return train.id
}

function evaluate(game: Table, companyId: string, trainId: string, hexes: readonly string[]) {
    const state = atRunningStep(game.hydrated, companyId)
    const start = { locationId: hexes[0], nodeId: hexes[0] === 'G4' ? 'town' : 'city' }
    const route = kit.route(state, trainId, start, hexes.slice(1))
    return new RouteEvaluation(state, RouteRules1839).evaluateRoute(companyId, route)
}

const DenHaag = { locationId: 'H5', nodeId: 'city', slot: 0 }

describe('routes (§16)', () => {
    it('calls at an off-board without using the train’s distance, in its phase’s value', () => {
        const game = opened(4, 7)
        let trainId = ''
        edit(game, (state) => {
            trainId = equip(state, 'ZHESM', '2', DenHaag)
        })
        // Den Haag 20, Hoek van Holland 40 and Overzeesch 30.
        const run = evaluate(game, 'ZHESM', trainId, ['H5', 'I4', 'J3', 'K2', 'L1'])
        expect(run.reason).toBeUndefined()
        expect(run.result?.revenue).toBe(90)
        edit(game, (state) => {
            state.phaseId = 'light-brown'
        })
        expect(
            evaluate(game, 'ZHESM', trainId, ['H5', 'I4', 'J3', 'K2', 'L1']).result?.revenue
        ).toBe(60)
        edit(game, (state) => {
            state.phaseId = 'gray'
        })
        expect(
            evaluate(game, 'ZHESM', trainId, ['H5', 'I4', 'J3', 'K2', 'L1']).result?.revenue
        ).toBe(160)
    })

    it('refuses a local an off-board', () => {
        const game = opened(4, 7)
        let trainId = ''
        edit(game, (state) => {
            trainId = equip(state, 'L1', '2', DenHaag)
        })
        expect(evaluate(game, 'L1', trainId, ['H5', 'I4', 'J3', 'K2']).result?.revenue).toBe(60)
        expect(
            evaluate(game, 'L1', trainId, ['H5', 'I4', 'J3', 'K2', 'L1']).result?.revenue
        ).not.toBe(90)
    })

    it('lets no company swap its only station on the map (§8.3.2.3)', () => {
        const pairs = (table: Table) => {
            const state = table.hydrated
            const companyId = state.stationStep?.companyId
            if (!companyId) return []
            return state.stations
                .filter((own) => own.companyId === companyId && own.status === 'placed')
                .flatMap((own) =>
                    swappableStations(state, companyId)
                        .filter((other) => canSwapStations(state, companyId, own.id, other.id))
                        .map((other) => ({ companyId, own, other }))
                )
        }
        const game = playUntil(4, 14, (table) => pairs(table).length > 0, { seeds: 1 })
        const [{ companyId, own, other }] = pairs(game)
        // The company's other stations leave the map, the one it would swap left alone.
        game.state.stations = game.state.stations.map((station) =>
            station.companyId === companyId && station.status === 'placed' && station.id !== own.id
                ? { id: station.id, companyId, status: 'available' }
                : station
        )
        expect(canSwapStations(game.hydrated, companyId, own.id, other.id)).toBe(false)
    })

    it('neither anchors a route nor opens a full city with a station swapped this turn', () => {
        const game = opened(4, 7)
        edit(game, (state) => {
            equip(state, 'L1', '2', { locationId: 'E10', nodeId: 'city', slot: 0 })
        })
        const state = game.hydrated
        const evaluation = () => new RouteEvaluation(atRunningStep(state, 'L1'), RouteRules1839)
        const hoorn = { locationId: 'E10', nodeId: 'city' }
        const [node] = kitNodes('E10')
        expect(evaluation().passageBlocked('L1', hoorn, node)).toBe(false)
        expect(evaluation().passageBlocked('L2', hoorn, node)).toBe(true)
        const station = state.stations.find(
            (entry) => entry.companyId === 'L1' && entry.status === 'placed'
        )
        assertExists(station, 'The local’s station is placed')
        markTurn(state, swappedMark(station.id))
        expect(evaluation().passageBlocked('L1', hoorn, node)).toBe(true)
    })
})

function kitNodes(locationId: string) {
    return RouteRules1839.map.location(locationId).preprintedTile.nodes
}

describe('the operating order (§8.2)', () => {
    it('moves a company whose shares are sold and not redeemed down the order at once', () => {
        const game = position('sold')
        const set = game.state.operatingSet
        assertExists(set, 'A round is under way')
        const pending = set.companyOrder.filter((id) => !set.completedCompanyIds.includes(id))
        const order = companyOrder1839(game.hydrated).filter((id) => pending.slice(1).includes(id))
        expect(pending.slice(1)).toEqual(order)
    })
})

describe('emergency money (§8.4.1)', () => {
    it('keeps the directorship of the local whose home fee is being raised (§7.5)', () => {
        const state = kit.table(4, 1).hydrated
        const local = state.companies.find(({ id }) => isLocal(id))?.id
        const other = state.companies.find(({ id }) => isPublicCompany(id) && id !== local)?.id
        assertExists(local, 'A local')
        assertExists(other, 'Another company')
        const debt = { playerId: state.players[0].playerId, amount: 40 }
        const protects = (companyId: string) =>
            CashCrisisRules1839.protectsPresidency?.(companyId, debt, state)
        expect(protects(local)).toBe(false)
        state.companyFee = {
            kind: 'homes',
            companyId: local,
            amount: 120,
            paid: true,
            continuation: 'StockRound',
            resumePlayerIds: []
        }
        expect(protects(local)).toBe(true)
        expect(protects(other)).toBe(false)
    })

    it('lets a director in debt go bankrupt only with nothing left to sell', () => {
        const game = position('indebted')
        expect(game.valid()).toContain('SellSharesToPay')
        expect(game.valid()).not.toContain('GoBankrupt')
        expect(() => game.act('GoBankrupt')).toThrow()
    })

    it('takes a debt being raised away with the director who concedes', () => {
        const game = position('fee')
        const fee = game.state.companyFee
        assertExists(fee, 'A fee is due')
        const director = game.player
        edit(game, (state) => {
            const account = state.cash.find(
                ({ owner }) => owner.kind === 'player' && owner.playerId === director
            )
            assertExists(account, 'The director has cash')
            account.amount = 0
        })
        game.act('PayFee', { companyId: fee.companyId })
        expect(game.state.machineState).toBe('RaisingCash')
        game.act('Concede', {}, director)
        expect(game.state.cashCrisis).toBeUndefined()
        expect(game.state.machineState).not.toBe('RaisingCash')
        expect(game.state.activePlayerIds).not.toContain(director)
        // Play goes on from wherever the debt was to resume.
        const random = new Random(1)
        for (let move = 0; move < 30 && game.state.machineState !== 'GameOver'; move++) {
            const next = botMove(game, random)
            game.act(next.type, next.fields, next.playerId)
        }
    })

    it('sells the company’s treasury shares toward what its director still owes', () => {
        const game = position('fee')
        const fee = game.state.companyFee
        assertExists(fee, 'A fee is due')
        const director = { kind: 'player' as const, playerId: game.player }
        edit(game, (state) => {
            const account = state.cash.find(
                ({ owner }) => owner.kind === 'player' && owner.playerId === director.playerId
            )
            assertExists(account, 'The director has cash')
            account.amount = 0
        })
        game.act('PayFee', { companyId: fee.companyId })
        expect(game.state.machineState).toBe('RaisingCash')
        expect(game.valid()).toContain('SellTreasuryShares')
        const owed = game.state.cashCrisis?.debts[0].amount ?? 0
        const [sale] = treasurySales(game.hydrated)
        game.act('SellTreasuryShares', {
            companyId: fee.companyId,
            shares: sale.sales[0].shares,
            expectedProceeds: sale.proceeds
        })
        const left = game.state.cashCrisis?.debts[0].amount ?? 0
        expect(left).toBe(Math.max(0, owed - sale.proceeds))
    })

    it('issues treasury shares for a train once its director has nothing left, and only then', () => {
        const game = position('issued')
        const issued = game.actions.findLast(({ type }) => type === 'IssueTreasuryShares')
        assertExists(issued?.playerId, 'A director’s company issued shares')
        expect(finiteCashOwnedBy(game.state, { kind: 'player', playerId: issued.playerId })).toBe(0)
    })
})

function step(game: Table): { companyId: string } {
    const companyId = game.state.trackStep?.companyId ?? game.state.stationStep?.companyId
    assertExists(companyId, 'A company is operating')
    return { companyId }
}

describe('the Roosendaal - Vlissingen (§14.2.2.1.2)', { timeout: 60_000 }, () => {
    it('closes with the station step after its tile, whether a station went there or not', () => {
        const game = playUntil(
            4,
            15,
            (table) => {
                const action = table.actions.at(-1)
                return (
                    action?.type === 'LayPrivateTile' &&
                    'privateCompanyId' in action &&
                    action.privateCompanyId === RoosendaalId
                )
            },
            { seeds: 1 }
        )
        expect(getCompany(game.state, RoosendaalId).closed).toBeUndefined()
        if (game.state.machineState === 'LayingTrack') game.act('FinishTrack', step(game))
        if (game.state.machineState === 'PlacingStation') game.act('FinishStations', step(game))
        expect(getCompany(game.state, RoosendaalId).closed).toBe(true)
    })
})

describe('the Kabinet-Rochussen (§14.2.3.2.1)', { timeout: 60_000 }, () => {
    const owner = (game: Table) => kabinetOwnerId(game.hydrated)
    /** Another director's company in its station step, where the owner could move a station. */
    let found: { state: Table['state']; actions: Table['actions'] } | undefined
    const search = () =>
        playUntil(
            4,
            11,
            (table) => {
                const id = owner(table)
                const companyId = table.state.stationStep?.companyId
                return (
                    table.state.machineState === 'PlacingStation' &&
                    !!id &&
                    !!companyId &&
                    table.player !== id &&
                    kabinetRequestable(table.hydrated, id, companyId) &&
                    kabinetStations(table.hydrated, companyId).length > 0
                )
            },
            { seeds: 60 }
        )
    const othersStep = (): Table => {
        if (!found) {
            const game = search()
            found = { state: game.state, actions: [...game.actions] }
        }
        const table = kit.table(4, 11)
        table.state = structuredClone(found.state)
        table.actions.push(...found.actions)
        return table
    }
    const request = (game: Table, playerId: string, companyId?: string) =>
        game.act(
            'RequestKabinet',
            { ...(companyId ? { companyId } : {}), outOfTurn: true, supersedable: true },
            playerId
        )

    it('pauses another director’s station step for its owner, who moves with their agreement', () => {
        const game = othersStep()
        const kabinetOwner = owner(game)
        const companyId = game.state.stationStep?.companyId
        assertExists(kabinetOwner, 'A player owns the Kabinet-Rochussen')
        assertExists(companyId, 'A company is in its station step')
        const director = game.player
        expect(game.valid(kabinetOwner)).not.toContain('MoveStation')
        expect(game.valid(kabinetOwner)).toContain('RequestKabinet')
        request(game, kabinetOwner, companyId)
        expect(game.state.activePlayerIds).toEqual([kabinetOwner])
        expect(game.valid(kabinetOwner)).toEqual(
            expect.arrayContaining(['MoveStation', 'PassKabinet'])
        )
        expect(game.valid(director)).not.toContain('PlaceStation')
        const [station] = kabinetStations(game.hydrated, companyId)
        const [position] = kabinetPositions(game.hydrated, station.id)
        game.act('MoveStation', { companyId, stationId: station.id, position }, kabinetOwner)
        expect(game.state.kabinetRequest).toBeUndefined()
        expect(game.state.machineState).toBe('AnsweringStation')
        expect(game.player).toBe(director)
        game.act('AnswerStation', { accept: true }, director)
        // The move was the step's station: the director goes on, or the step ends.
        expect(game.state.machineState === 'PlacingStation' ? game.player : director).toBe(director)
        const moved = game.state.stations.find((entry) => entry.id === station.id)
        expect(moved?.status === 'placed' && moved.position).toEqual(position)
    })

    it('ends the request when its owner passes, the director going on', () => {
        const game = othersStep()
        const kabinetOwner = owner(game)
        const companyId = game.state.stationStep?.companyId
        assertExists(kabinetOwner, 'A player owns the Kabinet-Rochussen')
        assertExists(companyId, 'A company is in its station step')
        const director = game.player
        request(game, kabinetOwner, companyId)
        game.act('PassKabinet', { companyId }, kabinetOwner)
        expect(game.state.kabinetRequest).toBeUndefined()
        expect(game.state.activePlayerIds).toEqual([director])
        expect(game.state.machineState).toBe('PlacingStation')
    })

    it('waits for the named company’s next station step, and may be withdrawn', () => {
        const game = othersStep()
        const kabinetOwner = owner(game)
        const companyId = game.state.stationStep?.companyId
        assertExists(kabinetOwner, 'A player owns the Kabinet-Rochussen')
        assertExists(companyId, 'A company is in its station step')
        const director = game.player
        game.act('FinishStations', { companyId }, director)
        request(game, kabinetOwner, companyId)
        expect(game.state.kabinetRequest).toEqual({ playerId: kabinetOwner, companyId })
        expect(game.state.activePlayerIds).not.toContain(kabinetOwner)
        request(game, kabinetOwner)
        expect(game.state.kabinetRequest).toBeUndefined()
        request(game, kabinetOwner, companyId)
        const random = new Random(5)
        const paused = () =>
            game.state.machineState === 'PlacingStation' &&
            game.state.stationStep?.companyId === companyId &&
            game.state.activePlayerIds[0] === kabinetOwner
        while (game.state.kabinetRequest && !paused()) {
            const next = botMove(game, random)
            game.act(next.type, next.fields, next.playerId)
        }
        if (paused()) {
            expect(game.valid(kabinetOwner)).toContain('PassKabinet')
            expect(game.valid(director)).not.toContain('PlaceStation')
        } else {
            // Its owner could not move a station there: the request ended unused.
            const drop = game.actions.findLast(({ type }) => type === 'DropKabinetRequest')
            expect(drop).toMatchObject({ requesterId: kabinetOwner, companyId })
        }
    })
})

describe('nationalization (§14.3.4)', () => {
    it('gives the company’s places to the government, and its director starts nothing next round', () => {
        const game = position('nationalizing')
        const decision = nationalizationDecision(game.hydrated)
        assertExists(decision, 'A director decides')
        const { companyId, playerId } = decision
        const places = game.state.stations.flatMap((station) =>
            station.companyId === companyId && station.status === 'placed'
                ? [station.position.locationId]
                : []
        )
        game.act('DecideNationalization', { companyId, nationalize: true })
        const government = game.state.stations.flatMap((station) =>
            isGovernmentStation(station) && station.status === 'placed'
                ? [station.position.locationId]
                : []
        )
        expect(government).toEqual(expect.arrayContaining(places))
        expect(game.state.nationalizerIds).toContain(playerId)
        expect(
            game.state.players.every(
                (entry) =>
                    sharesOwned(game.state, companyId, {
                        kind: 'player',
                        playerId: entry.playerId
                    }) === 0
            )
        ).toBe(true)
        expect(finiteCashOwnedBy(game.state, { kind: 'company', companyId })).toBe(0)
    })

    it('lets Diepenbrock’s train be given as companies decide, so another’s company qualifies', () => {
        const game = position('nationalizing')
        const deciding = nationalizationDecision(game.hydrated)
        assertExists(deciding, 'A director decides')
        const queue = game.state.nationalizing ?? []
        // A company of another director, its trains gone with the rust, waits for none.
        const companyId = companyOrder1839(game.hydrated).find((id) => {
            const director = controllingOwner(game.hydrated, id)?.playerId
            return id !== deciding.companyId && !!director && director !== deciding.playerId
        })
        assertExists(companyId, 'Another director’s company runs')
        const director = controllingOwner(game.hydrated, companyId)?.playerId
        const owner = game.state.turnManager.turnOrder.find(
            (id) => id !== deciding.playerId && id !== director
        )
        assertExists(director, 'The company has a director')
        assertExists(owner, 'A third player holds the train')
        edit(game, (state) => {
            state.nationalizing = queue.filter((id) => id !== companyId)
            state.trainInventory.trains = state.trainInventory.trains.filter(
                (train) =>
                    !(
                        train.status === 'owned' &&
                        train.owner.kind === 'company' &&
                        train.owner.companyId === companyId
                    )
            )
            state.diepenbrockOwnerId = owner
            state.trainInventory.trains.push({
                ...DiepenbrockTrain1839,
                status: 'owned',
                owner: { kind: 'player', playerId: owner }
            })
        })
        expect(game.valid(owner)).toContain('GiveTrainOutOfTurn')
        game.act('GiveTrainOutOfTurn', { outOfTurn: true, sequenced: true, companyId }, owner)
        expect(game.state.machineState).toBe('AnsweringTrain')
        game.act('AnswerTrain', { accept: true }, director)
        expect(game.state.machineState).toBe('Nationalizing')
        expect(trainsOwnedBy(game.hydrated, { kind: 'company', companyId })).toHaveLength(1)
        expect(nationalizationDecision(game.hydrated)).toEqual(deciding)
        // It decides in its place in the order, or next where that has passed.
        const order = companyOrder1839(game.hydrated)
        const waiting = (game.state.nationalizing ?? []).slice(1)
        const passed = order.indexOf(companyId) < order.indexOf(deciding.companyId)
        if (passed) expect(waiting[0]).toBe(companyId)
        else
            expect(waiting).toEqual(
                [...waiting].sort((a, b) => order.indexOf(a) - order.indexOf(b))
            )
        expect(waiting).toContain(companyId)
    })

    it('keeps the government’s stations with no company of its own to run them', () => {
        const game = opened(4, 7)
        expect(getCompany(game.state, GovernmentId1839).kind).toBe('government')
        expect(CompanyRules1839.startMarketSpaces(game.hydrated, GovernmentId1839)).toEqual([])
    })
})

describe('a half-dividend (§8.3.4)', () => {
    it('keeps half the revenue in tens and pays a twentieth of it a share, rounded up', () => {
        const state = kit.table(4, 1).hydrated
        const halves = [130, 135, 145, 150].map((revenue) => {
            const retained = EarningsRules1839.retainedRevenue(state, 'NRS', 'half-pay', revenue)
            const perShare = EarningsRules1839.roundDividend(
                state,
                'NRS',
                (revenue - retained) / 10,
                { choice: 'half-pay', revenue }
            )
            return { revenue, retained, perShare }
        })
        expect(halves).toEqual([
            { revenue: 130, retained: 60, perShare: 7 },
            { revenue: 135, retained: 60, perShare: 7 },
            { revenue: 145, retained: 70, perShare: 8 },
            { revenue: 150, retained: 70, perShare: 8 }
        ])
    })
})

describe('a dividend’s price move (§13.2)', () => {
    it('compares ten times the dividend a share with the price, whoever holds the shares', () => {
        const state = position('sold').hydrated
        // A floated company with shares still in the IPO, so not every share is paid.
        const companyId = state.companies.find(
            ({ id, floated }) =>
                floated &&
                EarningsRules1839.entitlements(state, id).reduce(
                    (sum, { shares }) => sum + shares,
                    0
                ) < 10 &&
                Market1839.companyMove(state.stockMarket, id, 'right', 1).steps > 0
        )?.id
        assertExists(companyId, 'A floated company with shares in the IPO')
        const { price } = Market1839.companySpace(state.stockMarket, companyId)
        const effect = (baseDividendPerShare: number) =>
            EarningsRules1839.marketEffect(state, companyId, {
                choice: 'half-pay',
                revenue: 20 * baseDividendPerShare,
                retained: 10 * baseDividendPerShare,
                baseDividendPerShare
            }).move
        expect(effect(Math.ceil(price / 10))).toEqual(
            Market1839.companyMove(state.stockMarket, companyId, 'right', 1)
        )
        expect(effect(Math.ceil(price / 10) - 1)?.toMarketSpaceId).not.toBe(
            Market1839.companyMove(state.stockMarket, companyId, 'right', 1).toMarketSpaceId
        )
    })
})

describe('a company’s shares', () => {
    it('hold a treasury pool for each company, majors and locals alike', () => {
        const game = opened(4, 7)
        const pools = game.state.certificatePools.map(({ id }) => id)
        for (const { id } of game.state.companies.filter(({ kind }) => kind === 'major'))
            expect(pools).toContain(treasuryPoolId(id))
        expect(game.state.companies.filter(({ id }) => isLocal(id))).toHaveLength(8)
    })
})

describe('fewer city circles on an upgrade (§15.3.2)', () => {
    const Breda = 'K8'
    const Spaces = [0, 2, 3, 4, 5]
    let found: State1839 | undefined
    /**
     * A company laying track in the gray phase, Breda a brown B549 with its station first, then
     * the others' stations, and the homes still reserved there.
     */
    const breda = (others: readonly string[], reservedIds: readonly string[] = []) => {
        found ??= playUntil(4, 1, (table) => table.state.machineState === 'LayingTrack', {
            seeds: 10
        }).state
        const game = kit.table(4, 1)
        game.state = structuredClone(found)
        const companyId = game.state.trackStep?.companyId
        assertExists(companyId, 'A company lays track')
        const majors = game.state.companies
            .filter(({ id }) => isPublicCompany(id) && !isLocal(id) && id !== companyId)
            .map(({ id }) => id)
        edit(game, (state) => {
            const [piece] = TileSet1839.availablePieces(state.tileInventory, '1839:B549')
            state.phaseId = 'gray'
            state.tileInventory.placements[Breda] = {
                pieceId: piece.id,
                definitionId: '1839:B549',
                rotation: 0
            }
            state.cash = state.cash.map((cash) =>
                cash.owner.kind === 'company' && cash.owner.companyId === companyId
                    ? { ...cash, amount: 1000 }
                    : cash
            )
            state.stations = [
                ...state.stations.filter(
                    (station) =>
                        station.status !== 'placed' || station.position.locationId !== Breda
                ),
                ...[companyId, ...others].map((owner, slot) => ({
                    id: `breda-${slot}`,
                    companyId: owner === 'major' ? majors[slot] : owner,
                    status: 'placed' as const,
                    position: { locationId: Breda, nodeId: 'city', slot }
                }))
            ]
            state.hexReservations = [
                ...(state.hexReservations ?? []).filter(({ locationId }) => locationId !== Breda),
                ...reservedIds.map((id, index) => ({
                    companyId: id === 'major' ? majors[majors.length - 1 - index] : id,
                    locationId: Breda
                }))
            ]
        })
        return game
    }
    const upgrades = (game: Table) =>
        new TrackConstruction(game.hydrated, TrackRules1839)
            .choices(Breda)
            .map(({ definitionId }) => definitionId)
    const atBreda = (game: Table) =>
        game.state.stations.filter(
            (station) => station.status === 'placed' && station.position.locationId === Breda
        )

    it('keeps two companies’ stations on B370, and drops the government’s', () => {
        const game = breda(['major', GovernmentId1839])
        expect(upgrades(game)).toContain('1839:B370')
        // B549 prints the ƒ80 every upgrade of a big city costs (§15.3.2).
        expect(
            new TrackConstruction(game.hydrated, TrackRules1839)
                .choices(Breda)
                .find(({ definitionId }) => definitionId === '1839:B370')?.cost
        ).toBe(80)
        kit.lay(game, Breda, '1839:B370', Spaces)
        expect(atBreda(game).map(({ id }) => id)).toEqual(['breda-0', 'breda-1'])
        // The government's station goes back to the supply (§15.3.2 note).
        expect(game.state.stations.find(({ id }) => id === 'breda-2')?.status).not.toBe('placed')
    })

    it('refuses B370 for three companies’ stations, but not B445', () => {
        const game = breda(['major', 'major'])
        expect(upgrades(game)).not.toContain('1839:B370')
        expect(upgrades(game)).toContain('1839:B445')
    })

    it('refuses B370 where a home is still reserved beside two stations', () => {
        const game = breda(['major'], ['major'])
        expect(upgrades(game)).not.toContain('1839:B370')
        expect(upgrades(breda(['major'])).includes('1839:B370')).toBe(true)
    })

    it('keeps a space for NCS’s printed Amsterdam city beside two stations', () => {
        const Amsterdam = 'G10'
        const game = breda([])
        const companyId = game.state.trackStep?.companyId
        assertExists(companyId, 'A company lays track')
        const other = game.state.companies.find(
            ({ id }) => isPublicCompany(id) && !isLocal(id) && id !== 'NCS' && id !== companyId
        )
        assertExists(other, 'Another major')
        const owners = [companyId, other.id]
        edit(game, (state) => {
            const [piece] = TileSet1839.availablePieces(state.tileInventory, '1839:A62')
            state.tileInventory.placements[Amsterdam] = {
                pieceId: piece.id,
                definitionId: '1839:A62',
                rotation: 0
            }
            state.stations = [
                ...state.stations.filter(
                    (station) =>
                        station.status !== 'placed' || station.position.locationId !== Amsterdam
                ),
                ...['city-0', 'city-1'].map((nodeId, index) => ({
                    id: `amsterdam-${index}`,
                    companyId: owners[index],
                    status: 'placed' as const,
                    position: { locationId: Amsterdam, nodeId, slot: 0 }
                }))
            ]
        })
        expect(game.state.stationReservations).toContainEqual({
            companyId: 'NCS',
            locationId: Amsterdam,
            nodeId: 'city-1'
        })
        const choices = new TrackConstruction(game.hydrated, TrackRules1839)
            .choices(Amsterdam)
            .map(({ definitionId }) => definitionId)
        expect(choices).toContain('1839:A718')
        expect(choices).not.toContain('1839:A990')
    })
})
