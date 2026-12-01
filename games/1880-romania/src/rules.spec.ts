import { describe, expect, it } from 'vitest'
import { assert, assertExists } from '@tabletop/common'
import {
    SelectionAuctionModel,
    TrainPurchase,
    TrackConstruction,
    exceedsRouteDistance,
    getCompany,
    privateOwner,
    rotateTileFace,
    tileExits,
    trainsOwnedBy
} from '@tabletop/18xx'
import { botMove, Random } from '../test/bot.js'
import {
    auctionAtFaceValue,
    cashOf,
    chooseInvestors,
    edit,
    holderOf,
    kit,
    opened,
    placeTile,
    startMajor,
    type Table
} from '../test/kit.js'
import { P1Id, P2Id, P3Id, P4Id, P8Id, TrId } from './companies.js'
import { MapRomania } from './map.js'
import { AuctionRulesRomania } from './opening.js'
import { EndingRulesRomania } from './operating.js'
import { PrivatePowerRulesRomania, danubePort } from './privatePowers.js'
import { RouteRulesRomania } from './routes.js'
import {
    CompanyRulesRomania,
    PlayerLoanRulesRomania,
    StockRulesRomania,
    floatPercent
} from './stock.js'
import { TileSetRomania } from './tiles.js'
import { BorderCrossingPayment, TrackRulesRomania } from './track.js'
import { TrainRulesRomania } from './trainRules.js'
import { TenderId, TrainDepotRomania } from './trains.js'

/** Gives the private's certificate to the player. */
function givePrivate(game: Table, privateId: string, playerId: string): void {
    edit(game, (state) => {
        const charter = state.certificates.find(
            (certificate) => certificate.id === `${privateId}:charter`
        )
        assertExists(charter, `${privateId} has a charter`)
        charter.owner = { kind: 'player', playerId }
    })
}

/** Plays seeded bot moves until the condition holds. */
function until(game: Table, done: (game: Table) => boolean, seed = 3): void {
    const random = new Random(seed)
    for (let count = 0; count < 2000 && !done(game); count++) {
        const next = botMove(game, random)
        game.act(next.type, next.fields, next.playerId)
    }
    if (!done(game)) throw new Error('The position never came')
}

/** The TR, its par set at the auction, about to lay its first tile in phase A. */
function trLaying(): Table {
    const game = kit.table(4, 3)
    auctionAtFaceValue(game)
    chooseInvestors(game)
    while (game.state.machineState === 'StockRound') game.act('FinishStockTurn')
    until(
        game,
        (table) =>
            table.state.machineState === 'LayingTrack' && table.state.trackStep?.companyId === TrId
    )
    return game
}

/** The exits of each tile the company may lay in the hex now. */
function layExits(game: Table, locationId: string): number[][] {
    return new TrackConstruction(game.hydrated, TrackRulesRomania)
        .choices(locationId)
        .map((choice) => {
            const tile = TileSetRomania.definitions.find(
                (entry) => entry.id === choice.definitionId
            )
            assertExists(tile, 'A choice names a tile')
            return [...tileExits(rotateTileFace(tile.face, choice.rotation))].sort()
        })
}

describe('the private auction (§V.1)', () => {
    it('gives P1 free to a player drawn at random when all pass on it', () => {
        const game = kit.table(4, 3)
        const starter = game.player
        const before = Object.fromEntries(
            game.state.players.map((p) => [p.playerId, cashOf(game, p.playerId)])
        )
        for (let pass = 0; pass < 4; pass++) game.act('PassSelectionAuction')
        const owner = privateOwner(game.hydrated, P1Id)
        expect(owner?.kind).toBe('player')
        const playerId = owner?.kind === 'player' ? owner.playerId : ''
        expect(cashOf(game, playerId)).toBe(before[playerId])
        const order = game.state.turnManager.turnOrder
        // The next private is started by the player after the one who started P1's.
        expect(game.state.selectionAuction?.nominatorId).toBe(
            order[(order.indexOf(starter) + 1) % order.length]
        )
        expect(game.state.selectionAuction?.remainingLotIds[0]).toBe('P2')
    })

    it('pays the privates’ income and offers a later private again when all pass on it', () => {
        const game = kit.table(4, 3)
        game.act('NominateLot', { lotId: P1Id, amount: 20 })
        for (let pass = 0; pass < 3; pass++) game.act('PassSelectionAuction')
        const owner = holderOf(game, `${P1Id}:charter`)
        assertExists(owner, 'P1 is sold')
        const cash = cashOf(game, owner)
        const starter = game.player
        for (let pass = 0; pass < 4; pass++) game.act('PassSelectionAuction')
        expect(cashOf(game, owner)).toBe(cash + 5)
        expect(game.state.selectionAuction?.remainingLotIds[0]).toBe(P2Id)
        expect(game.state.selectionAuction?.nominatorId).toBe(starter)
    })

    it('brings the TR’s 20% certificate with P8, its par set at once with ABC rights', () => {
        const game = kit.table(4, 3)
        while (!game.state.pendingPar) {
            const auction = new SelectionAuctionModel(game.hydrated, AuctionRulesRomania)
            const lotId = auction.nominationLotIds[0]
            if (auction.auction.bidding) game.act('PassSelectionAuction')
            else game.act('NominateLot', { lotId, amount: auction.minimumBid(lotId) })
        }
        const { companyId, playerId } = game.state.pendingPar
        expect(companyId).toBe(TrId)
        expect(holderOf(game, `${TrId}:president`)).toBe(playerId)
        expect(getCompany(game.hydrated, P8Id).closed).toBe(true)
        expect(CompanyRulesRomania.awardParSpaces?.(game.hydrated, TrId)).toEqual([
            '1:3',
            '3:3',
            '5:3',
            '7:3'
        ])
        const permits = CompanyRulesRomania.startChoices?.(game.hydrated, TrId, {
            marketSpaceId: '5:3',
            presidentShares: 2
        })?.find((choice) => choice.id === 'permits')
        expect(permits?.options.map((option) => option.id)).toEqual(['ABC'])
        game.act(
            'ParCompany',
            { companyId, marketSpaceId: '5:3', choices: { slot: '2', permits: 'ABC' } },
            playerId
        )
        expect(getCompany(game.hydrated, TrId).parPrice).toBe(80)
        expect(game.state.parSlots[TrId]).toBe(2)
    })
})

describe('stock rounds (§VI)', () => {
    it('sells nothing in the first stock round', () => {
        const game = opened(4, 3)
        startMajor(game, 'CR')
        expect(
            StockRulesRomania.saleTerms(game.hydrated, 'CR', 1, {
                kind: 'player',
                playerId: game.player
            })
        ).toBe('No shares are sold in the first stock round.')
    })

    it('holds another stock round while no company that buys trains has started', () => {
        // The Regatul has no P8, so no company starts at the auction.
        const game = kit.table(3, 1, { board: 'kingdom' })
        auctionAtFaceValue(game)
        chooseInvestors(game)
        expect(game.state.stockRound.number).toBe(1)
        while (game.state.stockRound.number === 1) game.act('FinishStockTurn')
        expect(game.state.machineState).toBe('StockRound')
        expect(game.state.stockRound).toMatchObject({ number: 2, completed: false })
        startMajor(game, 'CFR')
        while (game.state.machineState === 'StockRound') game.act('FinishStockTurn')
        expect(game.state.stockRound.number).toBe(2)
    })

    it('takes shares on sale out of the game for a larger director’s certificate (supplement §VII.6.1)', () => {
        const game = opened(4, 3)
        while (holderOf(game, `${TrId}:president`) === game.player) game.act('FinishStockTurn')
        startMajor(game, 'VRL', { presidentShares: 4, permits: 'B' })
        const shares = game.state.certificates.filter((c) => c.companyId === 'VRL')
        expect(shares).toHaveLength(7)
        expect(game.state.permits.VRL).toBe('B')
    })

    it('floats at 20, 30, 40 and 60% in phases A to D (§VI.6)', () => {
        expect(['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D4'].map(floatPercent)).toEqual([
            20, 20, 30, 30, 40, 40, 60, 60
        ])
    })

    it('adds half a loan again, rounded down (§VII.3.9)', () => {
        expect(PlayerLoanRulesRomania.interest(75)).toBe(37)
    })

    it('freezes prices and forbids a director’s sales in the Communist phase (§VIII.4)', () => {
        const game = opened(4, 3)
        const director = game.player
        startMajor(game, 'CR')
        edit(game, (state) => {
            state.phaseId = 'B2'
            state.stockRound.number = 2
            const company = state.companies.find((entry) => entry.id === 'CR')
            if (company) company.floated = true
            const share = state.certificates.find(
                (c) => c.companyId === 'CR' && !c.id.endsWith('president') && c.poolId === 'bank'
            )
            if (share) {
                share.owner = { kind: 'player', playerId: 'p4' }
                delete share.poolId
            }
        })
        expect(
            StockRulesRomania.saleTerms(game.hydrated, 'CR', 1, {
                kind: 'player',
                playerId: director
            })
        ).toBe('Under communism a director may not sell their own company’s shares.')
        expect(
            StockRulesRomania.saleTerms(game.hydrated, 'CR', 1, { kind: 'player', playerId: 'p4' })
        ).toMatchObject({ movement: 0, price: 95 })
    })
})

describe('building (§VII.3.1)', () => {
    it('takes a mountain symbol off for the TR, and two more for P3’s owner', () => {
        const game = trLaying()
        const request = { companyId: TrId, locationId: 'F12' } as const
        const full = (cost: number) =>
            TrackRulesRomania.terrainCost?.(
                game.hydrated,
                { ...request, definitionId: '', rotation: 0, nodeMapping: {} },
                cost
            )
        expect(full(20)).toBe(10)
        const director = holderOf(game, `${TrId}:president`)
        assertExists(director, 'The TR has a director')
        givePrivate(game, P3Id, director)
        expect(full(20)).toBe(0)
    })

    it('keeps track off the yellow border in phase A, unless the director owns P2', () => {
        const game = trLaying()
        // Sibiu's sides 0 and 5 lie on the border.
        expect(layExits(game, 'F12').some((exits) => exits.includes(0) || exits.includes(5))).toBe(
            false
        )
        const director = holderOf(game, `${TrId}:president`)
        assertExists(director, 'The TR has a director')
        givePrivate(game, P2Id, director)
        expect(layExits(game, 'F12').some((exits) => exits.includes(0) || exits.includes(5))).toBe(
            true
        )
    })

    it('pays P2’s owner Ł20 when a company completes a connection across the border', () => {
        const game = trLaying()
        const director = holderOf(game, `${TrId}:president`)
        assertExists(director, 'The TR has a director')
        givePrivate(game, P2Id, director)
        // Track already runs from the far side to Sibiu's side 0.
        const across = TrackRulesRomania.map.across('F12', 0)
        assertExists(across, 'Sibiu has a neighbor across side 0')
        placeTile(
            game,
            across.location.id,
            '18xx:9',
            kit.rotationFor('18xx:9', [across.edge, (across.edge + 3) % 6])
        )
        const cash = cashOf(game, director)
        const choice = new TrackConstruction(game.hydrated, TrackRulesRomania)
            .choices('F12')
            .find((entry) => {
                const tile = TileSetRomania.definitions.find(
                    (definition) => definition.id === entry.definitionId
                )
                return !!tile && tileExits(rotateTileFace(tile.face, entry.rotation)).has(0)
            })
        assertExists(choice, 'A tile in Sibiu reaches the border')
        game.act('LayTile', {
            companyId: TrId,
            locationId: 'F12',
            definitionId: choice.definitionId,
            rotation: choice.rotation,
            nodeMapping: choice.nodeMapping,
            expectedCost: choice.cost
        })
        expect(cashOf(game, director)).toBe(cash + BorderCrossingPayment)
    })
})

describe('routes (§II.3.1, §VII.3.5)', () => {
    it('adds Ł10 at P4’s token for its owner’s companies only', () => {
        const game = opened(4, 3)
        const owner = game.player
        givePrivate(game, P4Id, owner)
        const terms = PrivatePowerRulesRomania.markerTerms?.(game.hydrated, P4Id, owner)
        const stop = terms?.stops?.find((entry) => entry.locationId === 'H4')
        assertExists(stop, 'Oravița & Moldova Veche is a Danube harbor')
        game.act('PlacePrivateMarker', {
            privateCompanyId: P4Id,
            locationId: stop.locationId,
            nodeId: stop.nodeId
        })
        expect(danubePort(game.hydrated)).toEqual(stop)
        startMajor(game, 'CR')
        game.act('FinishStockTurn')
        startMajor(game, 'MR')
        const train = TrainDepotRomania.trainDefinition('2')
        expect(RouteRulesRomania.stopBonus?.(game.hydrated, train, 'CR', stop)).toBe(10)
        expect(RouteRulesRomania.stopBonus?.(game.hydrated, train, 'MR', stop)).toBe(0)
    })

    it('counts the Black Sea ports with a plus train’s towns (§VII.3.5.1)', () => {
        const plus = TrainDepotRomania.trainDefinition('2+2')
        const visit = (locationId: string) => {
            const [node] = MapRomania.location(locationId).preprintedTile.nodes
            assert(node !== undefined && node.kind !== 'junction', `${locationId} has a stop`)
            return { locationId, nodeId: node.id, node }
        }
        const visits = (ids: string[]) => ({ visits: ids.map(visit), crossings: 0, stretches: [] })
        // Two cities, the port and a town fit a 2+2; three cities and the port do not.
        expect(exceedsRouteDistance(plus, visits(['C5', 'J24', 'J26', 'D22']))).toBe(false)
        expect(exceedsRouteDistance(plus, visits(['C5', 'J24', 'J10', 'J26']))).toBe(true)
        expect(exceedsRouteDistance(plus, visits(['C5', 'J24', 'J10', 'D22']))).toBe(true)
    })

    it('lets a train with the tender visit one more town', () => {
        const game = opened(4, 3)
        const two = TrainDepotRomania.trainDefinition('2')
        const tender = TrainDepotRomania.trainDefinition(TenderId)
        const twoPlusOne = RouteRulesRomania.attachedDefinition?.(game.hydrated, two, [tender])
        expect(twoPlusOne).toMatchObject({ name: '2+1', distance: { maximum: 2, extraTowns: 1 } })
        const twoPlusTwo = TrainDepotRomania.trainDefinition('2+2')
        expect(
            RouteRulesRomania.attachedDefinition?.(game.hydrated, twoPlusTwo, [tender])
        ).toMatchObject({ distance: { maximum: 2, extraTowns: 3 } })
    })
})

describe('private powers (§II.3.1)', () => {
    it('closes P1 for Ł20 to its owner or Ł40 to one of their companies', () => {
        const game = opened(4, 3)
        const owner = game.player
        givePrivate(game, P1Id, owner)
        const cash = cashOf(game, owner)
        game.act('CloseBanater', { recipientId: owner })
        expect(cashOf(game, owner)).toBe(cash + 20)
        expect(getCompany(game.hydrated, P1Id).closed).toBe(true)
    })

    it('adds Malaxa’s two phases to a company’s building rights', () => {
        const game = opened(4, 3)
        while (holderOf(game, `${TrId}:president`) === game.player) game.act('FinishStockTurn')
        const owner = game.player
        startMajor(game, 'CR', { presidentShares: 4, permits: 'A' })
        edit(game, (state) => {
            const company = state.companies.find((entry) => entry.id === 'CR')
            if (company) company.floated = true
        })
        givePrivate(game, 'P6', owner)
        game.act('FinishStockTurn')
        while (game.player !== owner) game.act('FinishStockTurn')
        game.act('ExchangeMalaxa', { companyId: 'CR', permits: 'CD' })
        expect(game.state.permits.CR).toBe('ACD')
    })

    it('puts the tender on a company for good, outside its train limit', () => {
        const game = opened(4, 3)
        while (holderOf(game, `${TrId}:president`) === game.player) game.act('FinishStockTurn')
        const owner = game.player
        startMajor(game, 'CR')
        edit(game, (state) => {
            const company = state.companies.find((entry) => entry.id === 'CR')
            if (company) company.floated = true
        })
        givePrivate(game, 'P5', owner)
        while (game.player !== owner) game.act('FinishStockTurn')
        game.act('AssignTender', { companyId: 'CR' })
        const [tender] = trainsOwnedBy(game.hydrated, { kind: 'company', companyId: 'CR' })
        expect(tender?.definitionId).toBe(TenderId)
        expect(TrainRulesRomania.countsForLimit?.(game.hydrated, tender)).toBe(false)
        expect(game.valid()).not.toContain('AssignTender')
    })
})

describe('trains (§VII.3.8)', () => {
    it('puts trains over the limit in the train pool, for sale at face value', () => {
        const game = kit.table(4, 2)
        const pooled = () =>
            game.state.trainInventory.trains.find((train) => train.status === 'market')
        until(game, () => !!pooled(), 2)
        const train = pooled()
        assertExists(train, 'A train went to the pool')
        until(
            game,
            (table) =>
                table.state.machineState === 'BuyingTrains' &&
                new TrainPurchase(table.hydrated, TrainRulesRomania)
                    .marketOffers()
                    .some((offer) => offer.details?.trainId === train.id),
            2
        )
        const offer = new TrainPurchase(game.hydrated, TrainRulesRomania)
            .marketOffers()
            .find((entry) => entry.details?.trainId === train.id)
        expect(offer?.details?.price).toBe(
            TrainDepotRomania.trainDefinition(train.definitionId).price
        )
    })

    it('sells restored 2-trains only from phase C2', () => {
        const game = opened(4, 3)
        expect(TrainRulesRomania.availableDefinitions(game.hydrated)).not.toContain('2R')
        edit(game, (state) => {
            state.phaseId = 'C2'
        })
        expect(TrainRulesRomania.availableDefinitions(game.hydrated)).toContain('2R')
    })

    it('ends three rounds after the last 6E-train, after the marker company', () => {
        const game = opened(4, 3)
        edit(game, (state) => {
            state.operatingSet = {
                number: 1,
                roundNumber: 9,
                endless: true,
                companyOrder: ['CR'],
                completedCompanyIds: [],
                privateIncomePaid: true,
                completed: false
            }
            state.trainMarker = 'CR'
            state.finalTrainRound = 9
        })
        expect(EndingRulesRomania.trigger(game.hydrated)).toEqual({
            reason: 'The last 6E-train has left the bank',
            finalOperatingSet: 1,
            finalOperatingRound: 12,
            finalCompanyId: 'CR'
        })
    })
})
