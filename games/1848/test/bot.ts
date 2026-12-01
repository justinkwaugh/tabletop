import {
    DescendingSaleModel,
    StationPlacement,
    TrackConstruction,
    TrainPurchase,
    crisisSales,
    currentDebt,
    evaluateCompanyStart,
    evaluateSharePurchase,
    evaluateShareSale,
    finiteCashOwnedBy,
    placeableStations,
    privateTrackConstruction,
    purchaseChoices,
    trainsOwnedBy,
    type Owner
} from '@tabletop/18xx'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { Autorouter } from '@tabletop/18xx-autorouter'
import { OodnadattaId } from '../src/companies.js'
import { TasmaniaHexIds1848 } from '../src/map.js'
import { DescendingSaleRules1848 } from '../src/opening.js'
import { TransferRules1848 } from '../src/operating.js'
import { PrivatePowerRules1848 } from '../src/privatePowers.js'
import { CashCrisisRules1848 } from '../src/receivership.js'
import { RouteRules1848 } from '../src/routes.js'
import { Market1848 } from '../src/stockMarket.js'
import { StationRules1848 } from '../src/stations.js'
import { CompanyRules1848, StockRules1848 } from '../src/stock.js'
import { tasmaniaRotations } from '../src/tasmania.js'
import { TrackRules1848 } from '../src/track.js'
import { TrainRules1848 } from '../src/trainRules.js'
import { isGhanTrain } from '../src/trains.js'
import type { Table } from './kit.js'

export const autorouter = await Autorouter.create(
    new Uint8Array(
        await readFile(
            createRequire(import.meta.url).resolve('@tabletop/18xx-autorouter/solver.wasm')
        )
    ).buffer
)

type Move = { type: string; fields: object; playerId: string }

/** A small seeded generator, so a game's moves repeat. */
export class Random {
    constructor(private seed: number) {}
    randInt(limit: number): number {
        this.seed = (this.seed * 1103515245 + 12345) % 2147483648
        return Math.floor((this.seed / 2147483648) * limit)
    }
}

/** A seeded player for whole-game tests, using the title's loans and powers now and then. */
export function botMove(game: Table, random: Random): Move {
    const state = game.hydrated
    const playerId = game.player
    if (!playerId) throw new Error(`No one acts in ${state.machineState}`)
    const valid = game.valid(playerId)
    const pick = <T>(items: readonly T[]): T => items[random.randInt(items.length)]
    const me: Owner = { kind: 'player', playerId }
    const move = (type: string, fields: object = {}): Move => ({ type, fields, playerId })

    if (valid.includes('RespondToPurchaseOffer') && state.purchaseOffer)
        return move('RespondToPurchaseOffer', {
            offerId: state.purchaseOffer.id,
            accept: random.randInt(2) === 0
        })
    const operating =
        state.trackStep?.companyId ??
        state.stationStep?.companyId ??
        state.routeStep?.companyId ??
        state.trainPurchaseStep?.companyId
    // Borrowing near the receivership column is left to the occasional reckless turn.
    const column = operating ? Market1848.companySpace(state.stockMarket, operating).column : 0
    if (valid.includes('TakeLoan') && operating && random.randInt(column > 4 ? 8 : 60) === 0)
        return move('TakeLoan', { companyId: operating })
    if (valid.includes('PlaceTasmania') && random.randInt(2) === 0) {
        const locationId = pick(TasmaniaHexIds1848)
        return move('PlaceTasmania', { locationId, rotation: tasmaniaRotations(locationId)[0] })
    }
    if (valid.includes('LayPrivateTile') && random.randInt(2) === 0) {
        const terms = PrivatePowerRules1848.trackTerms(state, OodnadattaId, playerId)
        if (terms) {
            const construction = privateTrackConstruction(state, terms, TrackRules1848)
            const choices = terms.locationIds.flatMap((id) => construction.choices(id))
            if (choices.length) {
                const choice = pick(choices)
                return move('LayPrivateTile', {
                    privateCompanyId: OodnadattaId,
                    companyId: choice.companyId,
                    locationId: choice.locationId,
                    definitionId: choice.definitionId,
                    rotation: choice.rotation,
                    nodeMapping: choice.nodeMapping,
                    expectedCost: choice.cost
                })
            }
        }
    }

    switch (state.machineState) {
        case 'DescendingSale': {
            const model = new DescendingSaleModel(state, DescendingSaleRules1848)
            const lots = model.remainingLotIds
            const buyable = lots.filter((lotId) => model.canBuy(playerId, lotId))
            if (buyable.length && random.randInt(4) === 0)
                return move('BuyLotAtPrice', { lotId: pick(buyable) })
            const lowerable = lots.filter((lotId) => model.canLower(playerId, lotId))
            if (valid.includes('PassDescendingSale') && random.randInt(3) === 0)
                return move('PassDescendingSale')
            if (lowerable.length) return move('LowerLotPrice', { lotId: pick(lowerable) })
            if (buyable.length) return move('BuyLotAtPrice', { lotId: pick(buyable) })
            return move('PassDescendingSale')
        }
        case 'PlacingTasmania': {
            const locationId = pick(TasmaniaHexIds1848)
            return move('PlaceTasmania', { locationId, rotation: tasmaniaRotations(locationId)[0] })
        }
        case 'RaisingCash': {
            const debt = currentDebt(state)
            const sales = debt ? crisisSales(state, CashCrisisRules1848, playerId) : []
            if (sales.length) {
                const { sale, proceeds } = pick(sales)
                return move('SellSharesToPay', { sale, expectedProceeds: proceeds })
            }
            return move('GoBankrupt')
        }
        case 'StockRound': {
            const mustSell = !valid.includes('FinishStockTurn')
            if (valid.includes('SellShares') && (mustSell || random.randInt(10) === 0)) {
                for (const company of state.companies) {
                    const sales = [{ companyId: company.id, shares: 1 }]
                    const sale = evaluateShareSale(
                        state,
                        { playerId, seller: me, sales },
                        StockRules1848
                    )
                    if (sale.details)
                        return move('SellShares', {
                            seller: me,
                            sales,
                            expectedProceeds: sale.details.proceeds
                        })
                }
            }
            if (valid.includes('StartCompany') && random.randInt(2) === 0) {
                for (const company of state.companies) {
                    const spaces = CompanyRules1848.startMarketSpaces(state, company.id)
                    const request = {
                        playerId,
                        buyer: me,
                        companyId: company.id,
                        marketSpaceId: pick(spaces)
                    }
                    const result = evaluateCompanyStart(
                        state,
                        request,
                        StockRules1848,
                        CompanyRules1848
                    )
                    if (result.details) {
                        const { playerId: _, ...fields } = request
                        return move('StartCompany', {
                            ...fields,
                            expectedPrice: result.details.price
                        })
                    }
                }
            }
            if (valid.includes('BuyShares') && random.randInt(5) > 0) {
                const offers = state.certificates.flatMap((certificate) => {
                    const result = evaluateSharePurchase(
                        state,
                        { playerId, buyer: me, certificateId: certificate.id },
                        StockRules1848
                    )
                    return result.details
                        ? [{ certificateId: certificate.id, price: result.details.price }]
                        : []
                })
                if (offers.length) {
                    const offer = pick(offers)
                    return move('BuyShares', {
                        buyer: me,
                        certificateId: offer.certificateId,
                        expectedPrice: offer.price
                    })
                }
            }
            return move('FinishStockTurn')
        }
        case 'LayingTrack': {
            const companyId = state.trackStep?.companyId ?? ''
            if (valid.includes('LayTile') && random.randInt(6) > 0) {
                const construction = new TrackConstruction(state, TrackRules1848)
                const locations = TrackRules1848.map.definition.locations.filter(
                    (location) => location.buildable
                )
                const start = random.randInt(locations.length)
                for (let offset = 0; offset < locations.length; offset++) {
                    const location = locations[(start + offset) % locations.length]
                    const choices = construction.choices(location.id)
                    if (!choices.length) continue
                    const choice = pick(choices)
                    return move('LayTile', {
                        companyId,
                        locationId: location.id,
                        definitionId: choice.definitionId,
                        rotation: choice.rotation,
                        nodeMapping: choice.nodeMapping,
                        expectedCost: choice.cost
                    })
                }
            }
            return move('FinishTrack', { companyId })
        }
        case 'PlacingStation': {
            const companyId = state.stationStep?.companyId ?? ''
            const stations = placeableStations(state, StationRules1848.map, companyId)
            if (valid.includes('PlaceStation') && stations.length && random.randInt(2) === 0) {
                const placement = new StationPlacement(state, StationRules1848)
                const choices = placement.choices(stations[0].id)
                if (choices.length) {
                    const { cost, ...request } = pick(choices)
                    return move('PlaceStation', { ...request, expectedCost: cost })
                }
            }
            return move('FinishStations', { companyId })
        }
        case 'RunningTrains': {
            const companyId = state.routeStep?.companyId ?? ''
            const { result } = autorouter.solve(state, RouteRules1848, companyId, {
                timeLimitMs: 150
            })
            return move('RunTrains', {
                companyId,
                routes: result.routes.map(({ trainId, start, paths, passedStops }) => ({
                    trainId,
                    start,
                    paths,
                    ...(passedStops ? { passedStops } : {})
                }))
            })
        }
        case 'DistributingEarnings': {
            const companyId = state.routeStep?.companyId ?? ''
            return move('DistributeEarnings', {
                companyId,
                choice: random.randInt(10) === 0 ? 'withhold' : 'pay'
            })
        }
        case 'BuyingTrains': {
            const companyId = state.trainPurchaseStep?.companyId ?? ''
            const owned = trainsOwnedBy(state, { kind: 'company', companyId })
            const treasury = finiteCashOwnedBy(state, { kind: 'company', companyId })
            const transfers = valid.includes('OfferPurchase')
                ? purchaseChoices(state, playerId, TransferRules1848, TrainRules1848)
                : []
            const mustBuy =
                !valid.includes('FinishTrains') && !valid.includes('FinishOperatingTurn')
            // A company that must buy and may not borrow buys from its director's other company.
            const trainTransfers = transfers.filter(
                (choice) => choice.request.asset.kind === 'train' && treasury >= choice.minimum
            )
            const purchase = new TrainPurchase(state, TrainRules1848)
            const offers = purchase
                .offers()
                .flatMap((offer) => (offer.evaluation.details ? [offer.evaluation.details] : []))
                .filter((offer) => !mustBuy || !isGhanTrain(offer.definitionId))
            if (mustBuy && !offers.length && trainTransfers.length) {
                const choice = pick(trainTransfers)
                return move('OfferPurchase', { ...choice.request, price: choice.minimum })
            }
            if (transfers.length && random.randInt(4) === 0) {
                const choice = pick(transfers)
                if (treasury >= choice.minimum)
                    return move('OfferPurchase', { ...choice.request, price: choice.minimum })
            }
            if (
                offers.length &&
                valid.includes('BuyTrain') &&
                (mustBuy || !owned.length || random.randInt(2) === 0)
            ) {
                const offer = pick(offers)
                return move('BuyTrain', {
                    companyId,
                    trainId: offer.trainId,
                    definitionId: offer.definitionId,
                    expectedPrice: offer.price
                })
            }
            return move(valid.includes('FinishTrains') ? 'FinishTrains' : 'FinishOperatingTurn', {
                companyId
            })
        }
        case 'DiscardingTrains': {
            const companyId = state.phaseChange?.discardCompanyIds[0] ?? ''
            const trains = trainsOwnedBy(state, { kind: 'company', companyId })
            return move('DiscardTrain', { companyId, trainId: pick(trains).id })
        }
        default:
            throw new Error(`The bot has no move in ${state.machineState}: ${valid.join()}`)
    }
}

/** Plays the table to its end, or to the action limit, returning the moves made. */
export function playOut(game: Table, seed: number, limit = 8000): number {
    const random = new Random(seed)
    let count = 0
    while (game.state.machineState !== 'GameOver' && count < limit) {
        if (!game.state.activePlayerIds.length)
            throw new Error(
                `No one acts in ${game.state.machineState} after move ${count}: ${JSON.stringify(
                    game.actions.slice(-4).map((action) => action.type)
                )}`
            )
        const next = botMove(game, random)
        try {
            game.act(next.type, next.fields, next.playerId)
        } catch (error) {
            throw new Error(
                `Move ${count} ${next.type} ${JSON.stringify(next.fields)} by ${next.playerId} in ${game.state.machineState} (valid ${game.valid(next.playerId).join()}) failed: ${String(error)}`,
                { cause: error }
            )
        }
        count++
    }
    return count
}
