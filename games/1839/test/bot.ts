import {
    crisisInsolvencyChoices,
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
    EmergencyTrainFunding,
    type Owner
} from '@tabletop/18xx'
import { assertExists } from '@tabletop/common'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { Autorouter } from '@tabletop/18xx-autorouter'
import { homePairs } from '../src/cities.js'
import { isLocal } from '../src/companies.js'
import { CashCrisisRules1839, TrainFundingRules1839 } from '../src/crises.js'
import { nextConversion, unparredLocalIds } from '../src/conversions.js'
import { trainGiftCompanyIds } from '../src/diepenbrock.js'
import { pendingHome } from '../src/homes.js'
import { GreenPrivateIds } from '../src/companies.js'
import { nationalizationDecision } from '../src/nationalization.js'
import { DescendingSaleRules1839 } from '../src/opening.js'
import { TransferRules1839 } from '../src/operating.js'
import { PrivatePowerRules1839 } from '../src/privatePowers.js'
import { Redemption1839 } from '../src/redemption.js'
import { RouteRules1839 } from '../src/routes.js'
import {
    StationRules1839,
    canSwapStations,
    kabinetPositions,
    kabinetStations,
    stationReturn,
    swappableStations
} from '../src/stations.js'
import { kabinetRequestCompanyIds } from '../src/kabinetRequest.js'
import { CompanyRules1839, StockRules1839, awardedParSpaceIds, homeChoice } from '../src/stock.js'
import { TrackRules1839 } from '../src/track.js'
import { TrainRules1839 } from '../src/trainRules.js'
import { treasurySales } from '../src/treasurySales.js'
import { kit, type Table } from './kit.js'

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

/** A seeded player for whole-game tests, using the title's powers now and then. */
/** Kabinet-Rochussen requests are left out unless asked for, so seeded positions stay put. */
export type BotOptions = { kabinetRequests?: boolean }

export function botMove(game: Table, random: Random, { kabinetRequests }: BotOptions = {}): Move {
    const state = game.hydrated
    const playerId = game.player
    if (!playerId) throw new Error(`No one acts in ${state.machineState}`)
    const valid = game.valid(playerId)
    const pick = <T>(items: readonly T[]): T => items[random.randInt(items.length)]
    const chance = (one: number) => random.randInt(one) === 0
    const me: Owner = { kind: 'player', playerId }
    const move = (type: string, fields: object = {}): Move => ({ type, fields, playerId })

    if (valid.includes('RespondToPurchaseOffer') && state.purchaseOffer)
        return move('RespondToPurchaseOffer', {
            offerId: state.purchaseOffer.id,
            accept: chance(2)
        })
    if (valid.includes('Concede') && chance(20_000)) return move('Concede')
    if (
        kabinetRequests &&
        valid.includes('RequestKabinet') &&
        !state.kabinetRequest &&
        chance(20)
    ) {
        const companyIds = kabinetRequestCompanyIds(state, playerId)
        if (companyIds.length)
            return move('RequestKabinet', {
                companyId: pick(companyIds),
                outOfTurn: true,
                supersedable: true
            })
    }
    // Gifts while companies decide on nationalization (§14.3.4) are left to the
    // specs: drawing for them here would move every captured position.
    if (valid.includes('GiveTrain') && state.machineState !== 'Nationalizing' && chance(4))
        return move('GiveTrain', { companyId: pick(trainGiftCompanyIds(state, playerId)) })
    if (valid.includes('LayPrivateTile') && chance(2)) {
        for (const privateCompanyId of GreenPrivateIds) {
            const terms = PrivatePowerRules1839.trackTerms(state, privateCompanyId, playerId)
            if (!terms) continue
            const construction = privateTrackConstruction(state, terms, TrackRules1839)
            const choices = terms.locationIds.flatMap((id) => construction.choices(id))
            if (!choices.length) continue
            const choice = pick(choices)
            return move('LayPrivateTile', {
                privateCompanyId,
                companyId: choice.companyId,
                locationId: choice.locationId,
                definitionId: choice.definitionId,
                rotation: choice.rotation,
                nodeMapping: choice.nodeMapping,
                expectedCost: choice.cost
            })
        }
    }
    if (valid.includes('OfferPurchase') && chance(5)) {
        const transfers = purchaseChoices(state, playerId, TransferRules1839, TrainRules1839)
        const affordable = transfers.filter(
            ({ request, minimum }) =>
                finiteCashOwnedBy(state, { kind: 'company', companyId: request.companyId }) >=
                minimum
        )
        if (affordable.length) {
            const choice = pick(affordable)
            return move('OfferPurchase', { ...choice.request, price: choice.minimum })
        }
    }

    switch (state.machineState) {
        case 'DescendingSale': {
            if (valid.includes('ParCompany') && state.pendingPar)
                return move('ParCompany', {
                    companyId: state.pendingPar.companyId,
                    marketSpaceId: pick(awardedParSpaceIds(state))
                })
            const model = new DescendingSaleModel(state, DescendingSaleRules1839)
            const lots = model.remainingLotIds
            const buyable = lots.filter((lotId) => model.canBuy(playerId, lotId))
            const lowerable = lots.filter((lotId) => model.canLower(playerId, lotId))
            if (buyable.length && (!lowerable.length || chance(4)))
                return move('BuyLotAtPrice', { lotId: pick(buyable) })
            return move('LowerLotPrice', { lotId: pick(lowerable) })
        }
        case 'RedeemingSoldShares': {
            const decision = Redemption1839.decision(state)
            return move(chance(2) ? 'RedeemSoldShares' : 'DeclineSoldShares', {
                companyId: decision?.sale.companyId
            })
        }
        case 'PlacingHomes': {
            const choice = pendingHome(state)
            return move('PlaceHome', {
                companyId: choice?.companyId,
                position: pick(choice?.positions ?? [])
            })
        }
        case 'PayingFee': {
            const sales = treasurySales(state)
            const companyId = state.companyFee?.companyId
            if (sales.length && chance(2)) {
                const sale = pick(sales)
                return move('SellTreasuryShares', {
                    companyId,
                    shares: sale.sales[0].shares,
                    expectedProceeds: sale.proceeds
                })
            }
            return move('PayFee', { companyId })
        }
        case 'Nationalizing':
            return move('DecideNationalization', {
                companyId: nationalizationDecision(state)?.companyId,
                nationalize: chance(6)
            })
        case 'TakingLocal':
            return move('TakeLocal', {
                privateId: nextConversion(state)?.privateId,
                companyId: pick(unparredLocalIds(state)),
                homes: pick(homePairs(state))
            })
        case 'AnsweringStation':
            return move('AnswerStation', { accept: chance(2) })
        case 'AnsweringTrain':
            return move('AnswerTrain', { accept: chance(2) })
        case 'ReturningStation': {
            const pending = stationReturn(state)
            return move('ReturnDoubledStation', {
                companyId: pending?.companyId,
                stationId: pick(pending?.stationIds ?? [])
            })
        }
        case 'RaisingCash': {
            const debt = currentDebt(state)
            const sales = debt ? crisisSales(state, CashCrisisRules1839, playerId) : []
            if (sales.length) {
                const { sale, proceeds } = pick(sales)
                return move('SellSharesToPay', { sale, expectedProceeds: proceeds })
            }
            const treasury = treasurySales(state)
            if (treasury.length) {
                const sale = pick(treasury)
                return move('SellTreasuryShares', {
                    companyId: debt?.companyId,
                    shares: sale.sales[0].shares,
                    expectedProceeds: sale.proceeds
                })
            }
            // Where the rules give the president a choice as they fail, take one.
            const choices = debt ? crisisInsolvencyChoices(state, CashCrisisRules1839, debt) : []
            return move('GoBankrupt', choices.length ? { choice: pick(choices) } : {})
        }
        case 'FundingTrain': {
            const funding = new EmergencyTrainFunding(
                state,
                TrainFundingRules1839,
                StockRules1839,
                TrainRules1839
            )
            const next = funding.next()
            if (next.kind !== 'sell') throw new Error(`Funding waits on ${next.kind}`)
            const details = pick(next.sales)
            return move('SellFundingShares', {
                seller: next.owner,
                companyId: details.sales[0].companyId,
                shares: details.sales[0].shares,
                expectedProceeds: details.proceeds
            })
        }
        case 'StockRound': {
            if (valid.includes('RedeemPoolShares') && chance(4)) {
                const companies = state.companies.filter(
                    ({ id }) => Redemption1839.poolShares(state, playerId, id) > 0
                )
                if (companies.length) {
                    const { id } = pick(companies)
                    const shares =
                        1 + random.randInt(Redemption1839.poolShares(state, playerId, id))
                    return move('RedeemPoolShares', {
                        companyId: id,
                        shares,
                        expectedPrice: shares * Redemption1839.price(state, id)
                    })
                }
            }
            if (valid.includes('SellShares') && chance(8)) {
                for (const company of state.companies) {
                    const sales = [{ companyId: company.id, shares: 1 }]
                    const sale = evaluateShareSale(
                        state,
                        { playerId, seller: me, sales },
                        StockRules1839
                    )
                    if (sale.details && chance(2))
                        return move('SellShares', {
                            seller: me,
                            sales,
                            expectedProceeds: sale.details.proceeds
                        })
                }
            }
            if (valid.includes('StartCompany') && chance(3)) {
                const pairs = homePairs(state)
                const unstarted = state.companies.filter(
                    ({ id, kind, started, closed }) =>
                        kind === 'major' && !started && !closed && (pairs.length || !isLocal(id))
                )
                const company = pick(unstarted)
                if (!company) return move('FinishStockTurn')
                const spaces = CompanyRules1839.startMarketSpaces(state, company.id)
                const request = {
                    playerId,
                    buyer: me,
                    companyId: company.id,
                    marketSpaceId: pick(spaces),
                    ...(isLocal(company.id) ? { choices: homeChoice(pick(pairs)) } : {})
                }
                const result = spaces.length
                    ? evaluateCompanyStart(state, request, StockRules1839, CompanyRules1839)
                    : undefined
                if (result?.details) {
                    const { playerId: _, ...fields } = request
                    return move('StartCompany', { ...fields, expectedPrice: result.details.price })
                }
            }
            if (valid.includes('BuyShares') && !chance(6)) {
                const offers = state.certificates.flatMap((certificate) => {
                    const result = evaluateSharePurchase(
                        state,
                        { playerId, buyer: me, certificateId: certificate.id },
                        StockRules1839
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
            if (valid.includes('LayTile') && !chance(6)) {
                const construction = new TrackConstruction(state, TrackRules1839)
                const locations = TrackRules1839.map.definition.locations.filter(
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
            const stations = placeableStations(state, StationRules1839.map, companyId)
            // Paused for the Kabinet-Rochussen's owner: they move a station or pass.
            const paused = valid.includes('PassKabinet')
            if (paused && (!valid.includes('MoveStation') || chance(2)))
                return move('PassKabinet', { companyId })
            if (valid.includes('MoveStation') && (paused || chance(4))) {
                const station = pick(kabinetStations(state, companyId))
                return move('MoveStation', {
                    companyId,
                    stationId: station.id,
                    position: pick(kabinetPositions(state, station.id))
                })
            }
            if (valid.includes('SwapStations') && chance(12)) {
                const own = state.stations.filter(
                    (station) => station.companyId === companyId && station.status === 'placed'
                )
                const pairs = own.flatMap(({ id }) =>
                    swappableStations(state, companyId)
                        .filter((other) => canSwapStations(state, companyId, id, other.id))
                        .map((other) => [id, other.id])
                )
                if (pairs.length) {
                    const [stationId, otherStationId] = pick(pairs)
                    return move('SwapStations', { companyId, stationId, otherStationId })
                }
            }
            if (valid.includes('PlaceStation') && stations.length && chance(2)) {
                const placement = new StationPlacement(state, StationRules1839)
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
            const { result } = autorouter.solve(state, RouteRules1839, companyId, {
                timeLimitMs: 250
            })
            return move('RunTrains', {
                companyId,
                routes: result.routes.map(({ trainId, start, paths }) => ({
                    trainId,
                    start,
                    paths
                }))
            })
        }
        case 'DistributingEarnings': {
            const companyId = state.routeStep?.companyId ?? ''
            const choices = payingChoice(state)
            return move('DistributeEarnings', {
                companyId,
                choice: chance(8) ? 'withhold' : choices
            })
        }
        case 'BuyingTrains': {
            const companyId = state.trainPurchaseStep?.companyId ?? ''
            const owned = trainsOwnedBy(state, { kind: 'company', companyId })
            const mustBuy =
                !valid.includes('FinishTrains') && !valid.includes('FinishOperatingTurn')
            if (valid.includes('SellTreasuryShares') && chance(2)) {
                const sale = pick(treasurySales(state))
                return move('SellTreasuryShares', {
                    companyId,
                    shares: sale.sales[0].shares,
                    expectedProceeds: sale.proceeds
                })
            }
            const offers = new TrainPurchase(state, TrainRules1839)
                .offers()
                .flatMap((offer) => (offer.evaluation.details ? [offer.evaluation.details] : []))
            if (
                offers.length &&
                valid.includes('BuyTrain') &&
                (mustBuy || !owned.length || chance(game.actions.length % 2 ? 2 : 8))
            ) {
                const offer = pick(offers)
                return move('BuyTrain', {
                    companyId,
                    trainId: offer.trainId,
                    definitionId: offer.definitionId,
                    expectedPrice: offer.price
                })
            }
            if (mustBuy && valid.includes('FundTrain')) {
                const [purchase] = new EmergencyTrainFunding(
                    state,
                    TrainFundingRules1839,
                    StockRules1839,
                    TrainRules1839
                ).purchases()
                assertExists(purchase, 'A forced purchase has its train')
                const { price, ...request } = purchase
                return move('FundTrain', { ...request, expectedPrice: price })
            }
            return move(valid.includes('FinishTrains') ? 'FinishTrains' : 'FinishOperatingTurn', {
                companyId
            })
        }
        default:
            throw new Error(`The bot cannot play ${state.machineState}: ${valid.join()}`)
    }
}

function payingChoice(state: Table['hydrated']): 'pay' | 'half-pay' {
    return state.phaseId === 'light-yellow' ||
        state.phaseId === 'dark-yellow' ||
        state.phaseId === 'light-green' ||
        state.phaseId === 'dark-green'
        ? 'half-pay'
        : 'pay'
}

/** Plays the table to its end, or to the action limit, returning the moves made. */
export function playOut(game: Table, seed: number, limit = 20_000): number {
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

/** The first of the seeded games to reach the position, as the bot plays. */
export function playUntil(
    players: number,
    seed: number,
    done: (game: Table) => boolean,
    { limit = 4000, seeds = 40 } = {}
): Table {
    for (let tried = seed; tried < seed + seeds; tried++) {
        const game = kit.table(players, tried)
        const random = new Random(tried)
        for (let count = 0; count < limit; count++) {
            if (game.state.machineState === 'GameOver') break
            const next = botMove(game, random)
            game.act(next.type, next.fields, next.playerId)
            if (done(game)) return game
        }
    }
    throw new Error('The position never came')
}

/** One bot game's first position at each of the stops, as tables to play on from. */
export function captured<Name extends string>(
    players: number,
    seed: number,
    stops: Readonly<Record<Name, (game: Table) => boolean>>
): (name: Name) => Table {
    const game = kit.table(players, seed)
    const random = new Random(seed)
    const positions = new Map<string, { state: Table['state']; actions: Table['actions'] }>()
    const entries = Object.entries<(game: Table) => boolean>(stops)
    while (game.state.machineState !== 'GameOver' && positions.size < entries.length) {
        const next = botMove(game, random)
        game.act(next.type, next.fields, next.playerId)
        for (const [name, reached] of entries)
            if (!positions.has(name) && reached(game))
                positions.set(name, { state: game.state, actions: [...game.actions] })
    }
    return (name) => {
        const position = positions.get(name)
        assertExists(position, `The game never reached ${name}`)
        const table = kit.table(players, seed)
        table.state = position.state
        table.actions.push(...position.actions)
        return table
    }
}
