import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import {
    TrainPurchase,
    finiteCashOwnedBy,
    sharesOwned,
    trainsOwnedBy,
    type Owner
} from '@tabletop/18xx'
import { edit, kit, opened, setCash, type Table } from '../test/kit.js'
import { BankOfEnglandId1848, TasmanianRailwaysId } from './companies.js'
import { isCloseCorporation1848, isSettleReceivership } from './receivership.js'
import type { State1848 } from './state.js'
import { Market1848 } from './stockMarket.js'
import { TileSet1848 } from './tiles.js'
import { TrainRules1848, compulsoryPurchase } from './trainRules.js'
import { TrainDepot1848 } from './trains.js'

const VR: Owner = { kind: 'company', companyId: 'VR' }

/** Track from Melbourne to Albury & Wodonga, so the VR has a route. */
function melbourneTrack(state: State1848): void {
    const place = (locationId: string, definitionId: string, rotation: 0 | 1 | 2 | 3 | 4 | 5) => {
        const [piece] = TileSet1848.availablePieces(state.tileInventory, definitionId)
        assertExists(piece, 'The tile is left')
        state.tileInventory = TileSet1848.replace(state.tileInventory, {
            locationId,
            placement: { pieceId: piece.id, definitionId, rotation },
            returnPrevious: false
        })
    }
    // Melbourne's city faces north-east to G6, whose town runs back to it.
    place('H6', '18xx:57', 0)
    place('G6', '18xx:56', 0)
}

/**
 * The VR operating alone, its director the first player: the stock round passes and the VR's
 * turn begins.
 */
function vrTurn(seed: number, setup: (state: State1848, director: string) => void): Table {
    const game = opened(4, seed)
    const director = game.player
    edit(game, (state) => {
        kit.operated(state, 'VR', director, { price: 100, shares: 6, cash: 500 })
        setup(state, director)
    })
    kit.passStockRound(game)
    while (
        game.state.machineState === 'OperatingSet' ||
        game.state.machineState === 'StartingOperatingSet'
    )
        throw new Error(`The operating round did not start: ${game.state.machineState}`)
    return game
}

/** Moves the VR's turn on to its train step. */
function toTrains(game: Table): void {
    for (let step = 0; step < 6 && game.state.machineState !== 'BuyingTrains'; step++) {
        const valid = game.valid()
        if (valid.includes('FinishTrack')) game.act('FinishTrack', { companyId: 'VR' })
        else if (valid.includes('FinishStations')) game.act('FinishStations', { companyId: 'VR' })
        else if (valid.includes('RunTrains')) game.act('RunTrains', { companyId: 'VR', routes: [] })
        else if (valid.includes('DistributeEarnings'))
            game.act('DistributeEarnings', { companyId: 'VR', choice: 'pay' })
        else throw new Error(`Stuck in ${game.state.machineState}: ${valid.join()}`)
    }
    expect(game.state.machineState).toBe('BuyingTrains')
}

/** Buys the bank's next train of the definition at its printed price. */
function buyBankTrain(game: Table, companyId: string, definitionId: string): void {
    const train = TrainDepot1848.nextTrain(game.state.trainInventory, definitionId)
    assertExists(train, 'The bank has the train')
    game.act('BuyTrain', {
        companyId,
        trainId: train.id,
        definitionId,
        expectedPrice: TrainDepot1848.trainDefinition(definitionId).price
    })
}

function phase(state: State1848, phaseId: string, exhausted: readonly string[]): void {
    state.phaseId = phaseId
    for (const definitionId of exhausted)
        while (TrainDepot1848.remaining(state.trainInventory, definitionId) !== 0)
            TrainDepot1848.export(state.trainInventory, definitionId)
}

describe('loans (§5.6)', () => {
    it('lends £100 from the Bank of England, two spaces left, its price a space right, once a turn', () => {
        const game = vrTurn(11, (state) => phase(state, '3', ['2']))
        expect(game.state.machineState).toBe('LayingTrack')
        game.act('TakeLoan', { companyId: 'VR' })
        expect(Market1848.companySpace(game.state.stockMarket, 'VR').id).toBe('1:3')
        expect(Market1848.companySpace(game.state.stockMarket, BankOfEnglandId1848).price).toBe(80)
        expect(finiteCashOwnedBy(game.state, VR)).toBe(600)
        expect(finiteCashOwnedBy(game.state, { kind: 'company', companyId: 'BOE' })).toBe(1900)
        expect(game.valid()).not.toContain('TakeLoan')
    })

    it('offers no loan before the first 3-train', () => {
        const game = vrTurn(11, () => {})
        expect(game.valid()).not.toContain('TakeLoan')
    })

    it('has the director pay from their cash what the treasury lacks, selling nothing', () => {
        let other = ''
        const game = vrTurn(12, (state, director) => {
            phase(state, '3', ['2'])
            const found = state.turnManager.turnOrder.find((id) => id !== director)
            assertExists(found, 'Another player')
            other = found
            const shares = state.certificates.filter(
                (certificate) =>
                    certificate.companyId === 'VR' &&
                    certificate.kind === 'share' &&
                    !certificate.president &&
                    certificate.owner.kind === 'bank'
            )
            for (const share of shares.slice(0, 3)) {
                share.owner = { kind: 'player', playerId: other }
                delete share.poolId
            }
            Market1848.placeMarker(state.stockMarket, 'VR', '1:2')
            setCash(state, VR, 0)
            setCash(state, { kind: 'player', playerId: director }, 600)
        })
        const director = game.player
        game.act('TakeLoan', { companyId: 'VR' })
        // The loan's £100 and £200 of the director's cash pay the other holder's £300 (§5.5.3).
        expect(game.actions.map((action) => action.type)).not.toContain('SellSharesToPay')
        const closure = game.actions.find(isCloseCorporation1848)
        expect(closure?.metadata).toMatchObject({
            compensation: [
                { from: VR, to: { kind: 'player', playerId: other }, amount: 100 },
                {
                    from: { kind: 'player', playerId: director },
                    to: { kind: 'player', playerId: other },
                    amount: 200
                }
            ]
        })
        expect(closure?.metadata).not.toHaveProperty('owed')
    })

    it('sends a company whose loan reaches the left column into receivership', () => {
        const game = vrTurn(12, (state, director) => {
            phase(state, '3', ['2'])
            const other = state.turnManager.turnOrder.find((id) => id !== director)
            assertExists(other, 'Another player')
            const share = state.certificates.find(
                (certificate) =>
                    certificate.companyId === 'VR' &&
                    certificate.kind === 'share' &&
                    certificate.owner.kind === 'bank'
            )
            assertExists(share, 'An unsold share')
            share.owner = { kind: 'player', playerId: other }
            delete share.poolId
            Market1848.placeMarker(state.stockMarket, 'VR', '1:2')
            setCash(state, VR, 0)
        })
        const order = game.state.turnManager.turnOrder
        const other = order.find(
            (id) => sharesOwned(game.state, 'VR', { kind: 'player', playerId: id }) === 1
        )
        assertExists(other, 'The other shareholder')
        const before = finiteCashOwnedBy(game.state, { kind: 'player', playerId: other })
        game.act('TakeLoan', { companyId: 'VR' })
        const closure = game.actions.find(isCloseCorporation1848)
        const vr = game.state.companies.find((company) => company.id === 'VR')
        expect(vr?.closed).toBe(true)
        expect(game.state.receiverships.map((entry) => entry.companyId)).toEqual(['VR'])
        // The loan's £100 pays the other holder's par for their share (§5.5.2).
        expect(closure?.metadata).toMatchObject({
            compensation: [
                {
                    from: VR,
                    to: { kind: 'player', playerId: other },
                    amount: 100
                }
            ],
            bankStationIds: ['VR:home']
        })
        expect(finiteCashOwnedBy(game.state, { kind: 'player', playerId: other })).toBeGreaterThan(
            before
        )
        const melbourne = game.state.stations.find(
            (station) => station.status === 'placed' && station.position.locationId === 'H6'
        )
        expect(melbourne?.companyId).toBe(BankOfEnglandId1848)
        expect(vr?.loans).toBe(1)
    })
})

describe('compulsory train purchase (§8.4)', () => {
    it('borrows for the bank train its director chooses, three spaces for the second loan', () => {
        const game = vrTurn(13, (state) => {
            phase(state, '3', ['2'])
            melbourneTrack(state)
            Market1848.placeMarker(state.stockMarket, 'VR', '1:16')
            setCash(state, VR, 0)
        })
        toTrains(game)
        expect(compulsoryPurchase(game.state)).toBe(true)
        buyBankTrain(game, 'VR', '3')
        expect(trainsOwnedBy(game.state, VR).map((train) => train.definitionId)).toEqual(['3'])
        // A run earning nothing moved it one left before it borrowed (digest §10.1).
        expect(Market1848.companySpace(game.state.stockMarket, 'VR').id).toBe('1:10')
        expect(game.state.companies.find((company) => company.id === 'VR')?.loans).toBe(2)
    })

    it('buys nothing once its loans reach receivership', () => {
        const game = vrTurn(14, (state) => {
            phase(state, '3', ['2'])
            melbourneTrack(state)
            Market1848.placeMarker(state.stockMarket, 'VR', '1:5')
            setCash(state, VR, 0)
        })
        toTrains(game)
        expect(compulsoryPurchase(game.state)).toBe(true)
        buyBankTrain(game, 'VR', '3')
        expect(game.state.companies.find((company) => company.id === 'VR')?.closed).toBe(true)
        expect(TrainDepot1848.remaining(game.state.trainInventory, '3')).toBe(5)
    })

    it('does not borrow while its director’s other company can sell it a train (§8.3.7)', () => {
        const game = vrTurn(13, (state, director) => {
            phase(state, '3', ['2'])
            melbourneTrack(state)
            Market1848.placeMarker(state.stockMarket, 'VR', '1:16')
            setCash(state, VR, 1)
            kit.operated(state, 'SAR', director, { price: 80, shares: 6, cash: 0 })
            kit.giveTrain(state, 'SAR', '3')
        })
        toTrains(game)
        expect(compulsoryPurchase(game.state)).toBe(false)
        const train = TrainDepot1848.nextTrain(game.state.trainInventory, '3')
        assertExists(train, 'The bank has a 3')
        expect(() =>
            game.act('BuyTrain', {
                companyId: 'VR',
                trainId: train.id,
                definitionId: '3',
                expectedPrice: 200
            })
        ).toThrow()
    })
})

describe('trains (§8.2)', () => {
    it('lets a company at its limit buy one 2E, and only one', () => {
        const game = vrTurn(15, (state) => {
            phase(state, '5', ['2', '3', '4'])
            melbourneTrack(state)
            kit.giveTrain(state, 'VR', '5')
            kit.giveTrain(state, 'VR', '5')
            setCash(state, VR, 1000)
        })
        toTrains(game)
        const offered = () =>
            new TrainPurchase(game.hydrated, TrainRules1848)
                .offers()
                .flatMap((offer) => (offer.evaluation.details ? [offer.evaluation.details] : []))
                .map((details) => details.definitionId)
        expect(offered()).toEqual(['2E'])
        kit.buyTrain(game, '2E')
        expect(offered()).toEqual([])
    })

    it('trades a 4 for £300 off the first D', () => {
        const game = vrTurn(16, (state) => {
            kit.giveTrain(state, 'VR', '4')
            phase(state, '6', ['2', '3', '4', '5', '6'])
            melbourneTrack(state)
            setCash(state, VR, 800)
        })
        toTrains(game)
        const exchanges = new TrainPurchase(game.hydrated, TrainRules1848).exchanges()
        expect(exchanges.map((details) => [details.definitionId, details.price])).toEqual([
            ['D', 800]
        ])
    })
})

describe('the Tasmania tile (§4.4)', () => {
    it('must be placed by its holder once the first 5/5+ is bought', () => {
        const game = vrTurn(17, (state) => {
            kit.giveTrain(state, 'VR', '4')
            phase(state, '4', ['2', '3', '4'])
            melbourneTrack(state)
            setCash(state, VR, 1000)
        })
        const holder = game.state.certificates.find(
            (certificate) => certificate.companyId === TasmanianRailwaysId
        )?.owner
        assertExists(holder, 'Someone holds the Tasmanian Railways')
        toTrains(game)
        kit.buyTrain(game, '5')
        expect(game.state.machineState).toBe('PlacingTasmania')
        expect(holder.kind === 'player' && game.state.tasmaniaPlacerId).toBe(
            holder.kind === 'player' ? holder.playerId : false
        )
        game.act('PlaceTasmania', { locationId: 'I4', rotation: 1 }, game.state.tasmaniaPlacerId)
        expect(game.state.tileInventory.placements.I4?.definitionId).toBe('1848:241')
        expect(game.state.machineState).not.toBe('PlacingTasmania')
    })
})

describe('the COM’s homes (§5.3.6)', () => {
    it('go beside Sydney and Adelaide when their spaces are taken or held for a home', () => {
        const game = opened(4, 18)
        const director = game.player
        edit(game, (state) => {
            phase(state, '6', ['2', '3', '4', '5'])
            kit.operated(state, 'NSW', director, { price: 100, shares: 6, cash: 500 })
            const com = state.companies.find((company) => company.id === 'COM')
            assertExists(com, 'The COM exists')
            Object.assign(com, { started: true, floated: true, parPrice: 100 })
            Market1848.placeMarker(state.stockMarket, 'COM', '1:16')
            for (const certificate of state.certificates)
                if (
                    certificate.companyId === 'COM' &&
                    certificate.kind === 'share' &&
                    (certificate.president || certificate.id.endsWith(':1'))
                ) {
                    certificate.owner = { kind: 'player', playerId: director }
                    delete certificate.poolId
                }
        })
        kit.passStockRound(game)
        expect(game.state.operatingSet?.companyOrder[0]).toBe('COM')
        // Launched, the COM receives ten times its par before it first operates (§5.3.4).
        expect(game.actions.find((action) => action.type === 'LaunchCommonwealth')).toMatchObject({
            metadata: {
                payments: [
                    {
                        from: { kind: 'bank' },
                        to: { kind: 'company', companyId: 'COM' },
                        amount: 1000
                    }
                ]
            }
        })
        const homes = game.state.stations.filter(
            (station) => station.companyId === 'COM' && station.status === 'placed'
        )
        expect(
            homes.map((station) =>
                station.status === 'placed'
                    ? [station.position.locationId, station.position.slot]
                    : []
            )
        ).toEqual([
            ['F9', 1],
            ['G3', 1]
        ])
    })
})

describe('track (§7.4.2)', () => {
    it('lays two yellow tiles from the first 3-train, or one upgrade', () => {
        const game = vrTurn(19, (state) => phase(state, '3', ['2']))
        kit.lay(game, 'H6', '18xx:57', [1, 4])
        expect(game.valid()).toContain('LayTile')
        kit.lay(game, 'H5', '18xx:57', [1, 4])
        expect(game.valid()).not.toContain('LayTile')
    })
})

describe('exports (§5.4.4)', () => {
    it('remove the cheapest permanent train at the second receivership, starting its phase', () => {
        const game = vrTurn(20, (state) => {
            phase(state, '3', ['2'])
            const closed = state.companies.find((company) => company.id === 'WA')
            assertExists(closed, 'WA exists')
            closed.closed = true
            state.receiverships.push({ companyId: 'WA' })
            Market1848.placeMarker(state.stockMarket, 'VR', '1:2')
        })
        game.act('TakeLoan', { companyId: 'VR' })
        const settle = game.actions.find(isSettleReceivership)
        expect(settle?.metadata).toMatchObject({
            export: { trains: [{ definitionId: '5' }], toPhaseId: '5' }
        })
        expect(game.state.phaseId).toBe('5')
        expect(TrainDepot1848.remaining(game.state.trainInventory, '3')).toBe(5)
    })
})
