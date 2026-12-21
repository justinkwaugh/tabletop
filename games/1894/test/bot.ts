import { assert, assertExists } from '@tabletop/common'
import {
    EmergencyTrainFunding,
    RailwayMapState,
    ReserveBidAuction,
    RouteEvaluation,
    TrackConstruction,
    TrainPurchase,
    controllingOwner,
    discardableTrains,
    displacedStations,
    evaluateCompanyStart,
    evaluateSharePurchase,
    evaluateShareSale,
    exceedsStockLimits,
    finiteCashOwnedBy,
    returnPositions,
    trainsOwnedBy,
    type TrainRoute
} from '@tabletop/18xx'
import type { ExamplePlay } from '@tabletop/18xx/scenarios'
import { EighteenNinetyFourAuctionRules } from '../src/openingAuction.js'
import { EighteenNinetyFourCompanyRules } from '../src/companyRules.js'
import { EighteenNinetyFourRouteRules } from '../src/routeRules.js'
import { EighteenNinetyFourStockRules } from '../src/stockRules.js'
import { EighteenNinetyFourTrackRules } from '../src/trackRules.js'
import { EighteenNinetyFourTrainFundingRules } from '../src/trainFundingRules.js'
import { EighteenNinetyFourTrainRules } from '../src/trainRules.js'
import type { EighteenNinetyFourState } from '../src/state.js'

type Play = ExamplePlay<EighteenNinetyFourState>

const FloatedTarget = 5

/** Plays the game to its result, or to the move limit. */
export function playOut(play: Play, limit = 2500): void {
    for (let move = 0; move < limit && !play.state.result; move++) botMove(play)
}

/**
 * A simple player for whole-game tests: it buys each private it can afford, takes the first par,
 * starts companies until five run and buys their shares, lays the first tile it finds, returns
 * set-aside stations to the first place offered, runs the best routes it finds and buys every
 * train it can. Companies withhold to afford their next train, which keeps prices under ₣450
 * while the trains run out.
 */
export function botMove(play: Play): void {
    const state = play.state
    const playerId = state.activePlayerIds[0]
    const valid = play.valid(playerId)
    if (valid.includes('ReturnStation')) return returnStation(play, playerId)
    if (valid.includes('ParCompany')) {
        const companyId = state.pendingPar?.companyId
        assertExists(companyId, 'A par choice names its company')
        const [marketSpaceId] = EighteenNinetyFourCompanyRules.startMarketSpaces(state, companyId)
        return play.act('ParCompany', { companyId, marketSpaceId })
    }
    switch (state.machineState) {
        case 'WaterfallAuction': {
            const auction = new ReserveBidAuction(state, EighteenNinetyFourAuctionRules)
            const lotId = auction.auction.remainingLotIds[0]
            if (auction.canPurchase(playerId, lotId))
                play.act('BuyAuctionLot', { lotId, expectedPrice: auction.price(lotId) })
            else play.act('PassAuction')
            return
        }
        case 'StockRound':
            return stockTurn(play, playerId)
        case 'LayingTrack':
            return layTrack(play)
        case 'PlacingStation': {
            const companyId = state.stationStep?.companyId
            return play.act('FinishStations', { companyId })
        }
        case 'RunningTrains': {
            const companyId = state.routeStep?.companyId
            assertExists(companyId, 'A company runs its trains')
            return play.act('RunTrains', { companyId, routes: bestRoutes(state, companyId) })
        }
        case 'DistributingEarnings': {
            const companyId = state.routeStep?.companyId
            assertExists(companyId, 'A company distributes its earnings')
            return play.act('DistributeEarnings', { companyId, choice: dividend(state, companyId) })
        }
        case 'BuyingTrains':
            return buyTrains(play, playerId)
        case 'FundingTrain':
            return fundTrain(play)
        case 'DiscardingTrains': {
            const companyId = state.phaseChange?.discardCompanyIds[0]
            assertExists(companyId, 'A company discards a train')
            const [train] = discardableTrains(state, companyId, EighteenNinetyFourTrainRules)
            return play.act('DiscardTrain', { companyId, trainId: train.id })
        }
        default:
            throw Error(`The bot has no move in ${state.machineState}: ${valid}`)
    }
}

function returnStation(play: Play, playerId: string): void {
    const state = play.state
    const station = displacedStations(state).find(
        ({ companyId }) => controllingOwner(state, companyId)?.playerId === playerId
    )
    assertExists(station, 'A set-aside station awaits its owner')
    const [position] = returnPositions(
        state,
        new RailwayMapState(
            EighteenNinetyFourTrackRules.map,
            EighteenNinetyFourTrackRules.tileSet,
            state.tileInventory
        ),
        station
    )
    play.act('ReturnStation', { stationId: station.id, position })
}

function stockTurn(play: Play, playerId: string): void {
    const state = play.state
    const player = { kind: 'player', playerId } as const
    if (exceedsStockLimits(state, player, EighteenNinetyFourStockRules))
        for (const company of state.companies) {
            const sales = [{ companyId: company.id, shares: 1 }]
            const sale = evaluateShareSale(
                state,
                { playerId, seller: player, sales },
                EighteenNinetyFourStockRules
            ).details
            if (sale)
                return play.act('SellShares', {
                    seller: player,
                    sales,
                    expectedProceeds: sale.proceeds
                })
        }
    if (!state.stockRound.turn.bought) {
        for (const certificate of state.certificates) {
            const company = state.companies.find(({ id }) => id === certificate.companyId)
            if (!company?.started || company.floated) continue
            const purchase = evaluateSharePurchase(
                state,
                { playerId, buyer: player, certificateId: certificate.id },
                EighteenNinetyFourStockRules
            ).details
            if (purchase)
                return play.act('BuyShares', {
                    buyer: player,
                    certificateId: certificate.id,
                    expectedPrice: purchase.price
                })
        }
        const running = state.companies.filter((company) => company.floated && !company.closed)
        if (running.length < FloatedTarget)
            for (const company of state.companies.filter(({ started }) => !started))
                for (const marketSpaceId of EighteenNinetyFourCompanyRules.startMarketSpaces(
                    state,
                    company.id
                )) {
                    const start = evaluateCompanyStart(
                        state,
                        { playerId, buyer: player, companyId: company.id, marketSpaceId },
                        EighteenNinetyFourStockRules,
                        EighteenNinetyFourCompanyRules
                    ).details
                    if (start)
                        return play.act('StartCompany', {
                            buyer: player,
                            companyId: company.id,
                            marketSpaceId,
                            expectedPrice: start.price
                        })
                }
    }
    play.act('FinishStockTurn')
}

function layTrack(play: Play): void {
    const state = play.state
    const step = state.trackStep
    assertExists(step, 'A company lays track')
    if (!step.lays.length) {
        const construction = new TrackConstruction(state, EighteenNinetyFourTrackRules)
        for (const location of EighteenNinetyFourTrackRules.map.definition.locations) {
            const choice = construction.choices(location.id)[0]
            if (choice)
                return play.act('LayTile', {
                    companyId: choice.companyId,
                    locationId: choice.locationId,
                    definitionId: choice.definitionId,
                    rotation: choice.rotation,
                    nodeMapping: choice.nodeMapping,
                    expectedCost: choice.cost
                })
        }
    }
    play.act('FinishTrack', { companyId: step.companyId })
}

/** Each train's best route of the first few hundred found, given the routes before it. */
function bestRoutes(state: EighteenNinetyFourState, companyId: string): TrainRoute[] {
    const running = new RouteEvaluation(state, EighteenNinetyFourRouteRules)
    const routes: TrainRoute[] = []
    for (const train of trainsOwnedBy(state, { kind: 'company', companyId })) {
        let best: TrainRoute | undefined
        let revenue = -1
        let count = 0
        for (const route of routeCandidates(running, companyId, train.id)) {
            const result = running.evaluate(companyId, [...routes, route]).result
            if (result && result.revenue > revenue) {
                best = route
                revenue = result.revenue
            }
            if (++count === 500) break
        }
        if (best) routes.push(best)
    }
    return routes
}

/** The train's legal routes, found depth first from each centre, visiting at most 100 routes. */
function* routeCandidates(
    running: RouteEvaluation,
    companyId: string,
    trainId: string
): Generator<TrainRoute> {
    let visited = 0
    for (const start of running.network.centers()) {
        const pending: TrainRoute[] = [{ trainId, start, paths: [] }]
        for (let route = pending.pop(); route; route = pending.pop()) {
            if (++visited > 100) return
            if (!running.evaluateRoute(companyId, route, false).result) continue
            if (running.evaluateRoute(companyId, route).result) yield route
            for (const path of running.network.extensions(route.start, route.paths))
                pending.push({ ...route, paths: [...route.paths, path] })
        }
    }
}

function dividend(state: EighteenNinetyFourState, companyId: string): 'pay' | 'withhold' {
    const [next] = EighteenNinetyFourTrainRules.availableDefinitions(state)
    const price = next ? EighteenNinetyFourTrainRules.depot.trainDefinition(next).price : Infinity
    return finiteCashOwnedBy(state, { kind: 'company', companyId }) < price ? 'withhold' : 'pay'
}

function buyTrains(play: Play, playerId: string): void {
    const state = play.state
    const companyId = state.trainPurchaseStep?.companyId
    assertExists(companyId, 'A company buys trains')
    const finishes = play.valid(playerId).includes('FinishOperatingTurn')
    const trains = new TrainPurchase(state, EighteenNinetyFourTrainRules)
    const purchase =
        trains.offers().find((offer) => offer.evaluation.details)?.evaluation.details ??
        trains.marketOffers().find((offer) => offer.details)?.details
    // Once the end is due it buys only a train the company must have.
    if (purchase && (!state.gameEnding || !finishes))
        return play.act('BuyTrain', {
            companyId,
            trainId: purchase.trainId,
            definitionId: purchase.definitionId,
            expectedPrice: purchase.price
        })
    if (finishes) return play.act('FinishOperatingTurn', { companyId })
    const [request] = emergencyFunding(state).purchases()
    assert(request, `${companyId} can neither buy a train nor finish`)
    play.act('FundTrain', {
        companyId,
        trainId: request.trainId,
        definitionId: request.definitionId,
        expectedPrice: request.price
    })
}

function fundTrain(play: Play): void {
    const choice = emergencyFunding(play.state).next()
    switch (choice.kind) {
        case 'issue':
            return play.act('IssueTreasuryShares', { expectedProceeds: choice.details.proceeds })
        case 'contribute':
            return play.act('ContributeTrainFunds', { owner: choice.owner, amount: choice.amount })
        case 'sell': {
            const sale = choice.sales.at(-1)
            assertExists(sale, 'A funding sale offers its shares')
            return play.act('SellFundingShares', {
                seller: choice.owner,
                companyId: sale.sales[0].companyId,
                shares: sale.sales[0].shares,
                expectedProceeds: sale.proceeds
            })
        }
        case 'buy':
            return play.act('BuyTrain', {
                companyId: choice.purchase.companyId,
                trainId: choice.purchase.trainId,
                definitionId: choice.purchase.definitionId,
                expectedPrice: choice.purchase.price
            })
        default:
            throw Error(`The bot has no funding move for ${choice.kind}`)
    }
}

function emergencyFunding(state: EighteenNinetyFourState): EmergencyTrainFunding {
    return new EmergencyTrainFunding(
        state,
        EighteenNinetyFourTrainFundingRules,
        EighteenNinetyFourStockRules,
        EighteenNinetyFourTrainRules
    )
}
