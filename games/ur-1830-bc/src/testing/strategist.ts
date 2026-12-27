import type { GameAction, Prng } from '@tabletop/common'
import {
    CardUse,
    ERA_DEFINITIONS,
    Era,
    WaterworkKind,
    waterworkFigure
} from '../components/eras.js'
import type { KingdomId } from '../components/kingdoms.js'
import {
    HEX_IDS,
    LAND_HEX_IDS,
    Terrain,
    hex,
    isRiver,
    landType,
    neighbours,
    type HexId
} from '../components/map.js'
import { NATIONS, NationId } from '../components/nations.js'
import { COLONIZATION_PRICE } from '../components/prices.js'
import {
    assimilableNations,
    barahshumTargets,
    idleCrews,
    requestAnswererId,
    BARAHSHUM_SEAT
} from '../actions/development.js'
import { HydratedBidForNation, HydratedOfferForNation } from '../actions/nations.js'
import { harvestDeciderId } from '../actions/rain.js'
import { HydratedUseDer } from '../actions/settlement.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { canalConnections, pathBlock, ERIDU_BUDGET, type DiggingBudget } from '../model/canals.js'
import {
    canAffordCard,
    crewDiggingBudget,
    eriduDiggerId,
    forcedSaleBlock,
    monarchOf,
    needsCrew,
    placementBlock,
    turnKingdomId
} from '../model/development.js'
import { NationStatus, RequestKind, type HydratedUrGameState } from '../model/gameState.js'
import { pendingHarvest, removableWaterworks } from '../model/harvest.js'
import { forecastWith, invasionRisk, InvasionRisk } from '../model/invasion.js'
import {
    buyBlock,
    colonizedInKingdom,
    heldInKingdom,
    heldLand,
    landValue,
    markersLeft,
    playerOwnedInKingdom,
    purchasePrice,
    saleBlock
} from '../model/land.js'
import {
    assimilationRange,
    laterNationIds,
    minimumNationBid,
    minimumOffer,
    nationController,
    treatyNationId,
    treatyPrice
} from '../model/nations.js'
import { availableEra, crewPrice, currentCardPrice } from '../model/technology.js'
import { pendingFrame, waterTargets } from '../model/water.js'
import { act, botAction, fillWater } from './bot.js'

// A bot that plays with a plan, for positions that look like a real game: it settles land the
// water can reach, digs canals from the rivers to settled land, builds waterworks where they
// irrigate the most, keeps clear of the Southern Peoples, and sends water to its own land first.
// Choices it has no view on fall back to the random bot.

// What a nation is worth to a player in the opening division, against its treaty price.
const NATION_WORTH: Record<NationId, number> = {
    [NationId.Ashur]: 45,
    [NationId.Barahshum]: 75,
    [NationId.Calah]: 105,
    [NationId.Der]: 150,
    [NationId.Eridu]: 200,
    [NationId.FirstAkkadians]: 260
}

// The land water can reach now: on a canal from a reservoir, or within a fed pump's reach.
function wateredLand(state: HydratedUrGameState): Set<HexId> {
    const watered = new Set<HexId>()
    const fedPumps = new Set<HexId>()
    for (const waterwork of state.waterworks) {
        if (waterwork.kind !== WaterworkKind.Reservoir) continue
        for (const land of canalConnections(state, waterwork.hexId)) {
            if (isRiver(land)) continue
            watered.add(land)
            if (state.waterworkAt(land)?.kind === WaterworkKind.Pump) fedPumps.add(land)
        }
    }
    const spread = [...fedPumps]
    for (let pump = spread.shift(); pump !== undefined; pump = spread.shift()) {
        const waterwork = state.waterworkAt(pump)
        if (!waterwork) continue
        const figure = waterworkFigure(waterwork.era, waterwork.kind)
        const reach = figure === 'M' ? 99 : figure
        let ring = [pump]
        const seen = new Set(ring)
        for (let step = 0; step < reach; step++) {
            const next: HexId[] = []
            for (const at of ring) {
                for (const to of canalConnections(state, at)) {
                    if (seen.has(to) || isRiver(to)) continue
                    seen.add(to)
                    watered.add(to)
                    if (state.waterworkAt(to)?.kind === WaterworkKind.Pump) {
                        if (!fedPumps.has(to)) {
                            fedPumps.add(to)
                            spread.push(to)
                        }
                        continue
                    }
                    next.push(to)
                }
            }
            ring = next
        }
    }
    return watered
}

// How likely a land area is to be irrigated in the rounds ahead, from 0 to 1.
function prospect(state: HydratedUrGameState, watered: Set<HexId>, hexId: HexId): number {
    if (watered.has(hexId)) return 1
    const links = canalConnections(state, hexId)
    if (links.some(isRiver)) return 0.8
    if (links.length > 0) return 0.65
    const near = neighbours(hexId)
    if (near.some(isRiver)) return 0.55
    if (near.some((id) => canalConnections(state, id).length > 0)) return 0.4
    if (near.some((id) => neighbours(id).some(isRiver))) return 0.2
    return 0.08
}

const kingdomOf = (hexId: HexId) => hex(hexId).kingdom

function stateOutlook(state: HydratedUrGameState, kingdomId: KingdomId): number {
    if (state.kingdom(kingdomId).active) return 1
    return Math.min(1, 0.55 + 0.08 * colonizedInKingdom(state, kingdomId))
}

// --- Division of the nations ---------------------------------------------------------------

function nationsHeld(state: HydratedUrGameState, playerId: string): number {
    return state.nations.filter((nation) => nation.ownerPlayerId === playerId).length
}

function nations(state: HydratedUrGameState, playerId: string, random: Prng): GameAction {
    const money = state.money(playerId)
    const held = nationsHeld(state, playerId)
    const treaty = treatyNationId(state)
    if (treaty !== undefined && state.nation(treaty).offers.length === 0) {
        const price = treatyPrice(state, treaty)
        const worth = NATION_WORTH[treaty]
        if (held < 2 && price <= worth && money - price >= 230 && random.random() < 0.85) {
            return act(state, playerId, { type: ActionType.AcquireNation, nationId: treaty })
        }
    }
    if (held === 0 && HydratedOfferForNation.canOffer(state, playerId)) {
        const open = laterNationIds(state).filter((nationId) => {
            const offer = minimumOffer(state, nationId)
            return offer <= NATION_WORTH[nationId] * 0.8 && money - offer >= 230
        })
        const nationId = open.length > 0 && random.random() < 0.35 ? open.at(-1) : undefined
        if (nationId) {
            return act(state, playerId, {
                type: ActionType.OfferForNation,
                nationId,
                amount: minimumOffer(state, nationId)
            })
        }
    }
    return act(state, playerId, { type: ActionType.PassNations })
}

function nationAuction(state: HydratedUrGameState, playerId: string): GameAction {
    const nationId = state.division?.auction?.nationId
    const bid = minimumNationBid(state)
    const worth = nationId ? NATION_WORTH[nationId] : 0
    if (
        HydratedBidForNation.canBid(state, playerId) &&
        bid <= worth &&
        state.money(playerId) - bid >= 200
    ) {
        return act(state, playerId, { type: ActionType.BidForNation, amount: bid })
    }
    return act(state, playerId, { type: ActionType.DeclineNation })
}

// --- Settlement ----------------------------------------------------------------------------

// What a player makes of an area: its water prospects, doubled for a city, weighed by how soon
// its state plays, with a pull towards states the player already holds or could rule.
function landScore(
    state: HydratedUrGameState,
    watered: Set<HexId>,
    playerId: string,
    hexId: HexId
): number {
    const kingdomId = kingdomOf(hexId)
    const held = heldInKingdom(state, playerId, kingdomId)
    const kingdom = state.kingdom(kingdomId)
    const monarchId = kingdom.monarchId
    const monarchHeld = monarchId ? heldInKingdom(state, monarchId, kingdomId) : 0
    let score = prospect(state, watered, hexId) * (hex(hexId).city ? 1.7 : 1)
    score *= stateOutlook(state, kingdomId)
    score += 0.12 * Math.min(held, 3)
    if (monarchId === playerId) score += 0.1
    else if (held + 1 > monarchHeld) score += 0.25
    // A sound investment: land below its colonization price is cheap.
    const price = purchasePrice(state, hexId)
    score += (COLONIZATION_PRICE[landType(hexId)] - price) / 300
    return score
}

function settlement(state: HydratedUrGameState, playerId: string, random: Prng): GameAction {
    const turn = state.settlement?.turn
    const money = state.money(playerId)
    const watered = wateredLand(state)
    const crowns = state.kingdoms.filter((kingdom) => kingdom.monarchId === playerId).length
    const reserve = 25 + 15 * crowns

    if (HydratedUseDer.canUse(state, playerId)) {
        const forest = LAND_HEX_IDS.filter(
            (hexId) =>
                landType(hexId) === Terrain.Forest &&
                buyBlock(state, playerId, hexId, { free: true }) === undefined
        )
            .map((hexId) => ({ hexId, score: landScore(state, watered, playerId, hexId) }))
            .toSorted((a, b) => b.score - a.score)[0]
        if (forest && forest.score >= 0.9 && hex(forest.hexId).city) {
            return act(state, playerId, { type: ActionType.UseDer, hexId: forest.hexId })
        }
    }

    if (turn && !turn.bought && markersLeft(state, playerId) > 0) {
        const best = LAND_HEX_IDS.filter(
            (hexId) =>
                buyBlock(state, playerId, hexId) === undefined &&
                purchasePrice(state, hexId) <= money - reserve
        )
            .map((hexId) => ({
                hexId,
                score: landScore(state, watered, playerId, hexId) + random.random() * 0.15
            }))
            .toSorted((a, b) => b.score - a.score)[0]
        if (best && best.score >= 0.55 - Math.min(0.4, money / 1500)) {
            return act(state, playerId, { type: ActionType.BuyLand, hexId: best.hexId })
        }
    }

    // Cash in dry land that has risen well above its colonization price.
    if (turn && !turn.acted) {
        const dry = heldLand(state, playerId).filter(
            (hexId) =>
                prospect(state, watered, hexId) <= 0.2 &&
                purchasePrice(state, hexId) >= COLONIZATION_PRICE[landType(hexId)] * 1.4 &&
                saleBlock(state, playerId, [hexId]) === undefined
        )
        if (dry.length > 0 && random.random() < 0.5) {
            return act(state, playerId, { type: ActionType.SellLand, hexIds: [dry[0]] })
        }
    }
    if (turn?.acted) return act(state, playerId, { type: ActionType.EndSettlementTurn })
    return act(state, playerId, { type: ActionType.PassSettlement })
}

// --- Digging -------------------------------------------------------------------------------

function budgetCanals(budget: DiggingBudget): number {
    if (budget.kind === 'unlimited') return 4
    if (budget.kind === 'points') return budget.points
    return 1
}

// The paths a crew could dig: from an area holding water, through dry land.
function candidatePaths(state: HydratedUrGameState, budget: DiggingBudget): HexId[][] {
    const longest = budgetCanals(budget)
    const paths: HexId[][] = []
    const holdsWater = (hexId: HexId) => isRiver(hexId) || canalConnections(state, hexId).length > 0
    const extend = (path: HexId[]) => {
        if (path.length > 1 && pathBlock(state, path, budget) === undefined) paths.push(path)
        if (path.length > longest) return
        const last = path[path.length - 1]
        if (path.length > 1 && holdsWater(last)) return
        for (const next of neighbours(last)) {
            if (path.includes(next)) continue
            extend([...path, next])
        }
    }
    for (const start of HEX_IDS.filter(holdsWater)) extend([start])
    return paths
}

// What a land area being watered is worth to whoever digs for `playerId` and `kingdomId`.
function landWorth(
    state: HydratedUrGameState,
    playerId: string,
    kingdomId: KingdomId | undefined,
    hexId: HexId
): number {
    if (isRiver(hexId)) return 0
    const owner = state.ownerOf(hexId)
    let worth = owner === playerId ? 3 : owner !== undefined ? 1.6 : 0.4
    if (hex(hexId).city) worth *= 1.8
    if (kingdomId !== undefined && kingdomOf(hexId) === kingdomId) worth *= 1.25
    return worth
}

// A path is worth the dry land it brings onto the canals, most where a reservoir can feed it
// straight from the river.
function pathScore(
    state: HydratedUrGameState,
    playerId: string,
    kingdomId: KingdomId | undefined,
    path: HexId[]
): number {
    const ends = [path[0], path[path.length - 1]]
    const river = ends.find(isRiver)
    let score = 0
    path.forEach((hexId, index) => {
        if (isRiver(hexId) || canalConnections(state, hexId).length > 0) return
        const nextToRiver = river !== undefined && Math.abs(path.indexOf(river) - index) === 1
        score += landWorth(state, playerId, kingdomId, hexId) * (nextToRiver ? 1 : 0.55)
    })
    if (river !== undefined) {
        const reservoir = state.waterworkAt(river)
        if (reservoir && reservoir.kingdomId !== kingdomId) score *= 0.8
    }
    // Long stretches cost the crew's whole turn: a little less for each canal.
    return score - 0.15 * (path.length - 2)
}

function bestDig(
    state: HydratedUrGameState,
    playerId: string,
    kingdomId: KingdomId | undefined,
    budget: DiggingBudget
): HexId[] | undefined {
    const scored = candidatePaths(state, budget)
        .map((path) => ({ path, score: pathScore(state, playerId, kingdomId, path) }))
        .toSorted((a, b) => b.score - a.score)
    return scored[0] && scored[0].score >= 1 ? scored[0].path : undefined
}

// --- Waterworks ----------------------------------------------------------------------------

type Site = { use: CardUse; hexId: HexId; score: number }

function safe(state: HydratedUrGameState, kingdomId: KingdomId, kind: WaterworkKind, hexId: HexId) {
    const era = availableEra(state)
    return invasionRisk(forecastWith(state, { hexId, kingdomId, kind, era })) === InvasionRisk.None
}

function waterworkSites(state: HydratedUrGameState, kingdomId: KingdomId): Site[] {
    const playerId = monarchOf(state, kingdomId)
    const watered = wateredLand(state)
    const era = availableEra(state)
    const sites: Site[] = []
    for (const hexId of HEX_IDS) {
        if (isRiver(hexId)) {
            if (placementBlock(state, kingdomId, WaterworkKind.Reservoir, hexId)) continue
            const fields = canalConnections(state, hexId).filter((land) => !isRiver(land))
            const score = fields.reduce((sum, land) => {
                const pump = state.waterworkAt(land)?.kind === WaterworkKind.Pump ? 1.5 : 0
                const owned = state.ownerOf(land) !== undefined
                const fresh = watered.has(land) ? 0.3 : 1
                return (
                    sum + pump + (owned ? landWorth(state, playerId, kingdomId, land) * fresh : 0)
                )
            }, 0)
            if (score > 0) sites.push({ use: CardUse.Reservoir, hexId, score })
        } else {
            if (placementBlock(state, kingdomId, WaterworkKind.Pump, hexId)) continue
            if (canalConnections(state, hexId).length === 0) continue
            const fed =
                watered.has(hexId) ||
                canalConnections(state, hexId).some(
                    (id) => isRiver(id) && state.waterworkAt(id) !== undefined
                )
            if (!fed) continue
            const figure = ERA_DEFINITIONS[era].pump.reach
            const reach = figure === 'M' ? 6 : figure
            const reached = new Set<HexId>()
            let ring = [hexId]
            for (let step = 0; step < reach; step++) {
                ring = ring.flatMap((at) =>
                    canalConnections(state, at).filter(
                        (to) => !isRiver(to) && to !== hexId && !reached.has(to)
                    )
                )
                for (const at of ring) reached.add(at)
                ring = ring.filter((at) => state.waterworkAt(at) === undefined)
            }
            let score = state.ownerOf(hexId) ? landWorth(state, playerId, kingdomId, hexId) : 0
            for (const land of reached) {
                if (!state.ownerOf(land) || watered.has(land)) continue
                score += landWorth(state, playerId, kingdomId, land)
            }
            if (score > 0) sites.push({ use: CardUse.Pump, hexId, score })
        }
    }
    return sites.toSorted((a, b) => b.score - a.score)
}

const kindOf = (use: CardUse) =>
    use === CardUse.Pump ? WaterworkKind.Pump : WaterworkKind.Reservoir

// Money and land at today's prices: what wins the game.
function assets(state: HydratedUrGameState, playerId: string): number {
    return state.money(playerId) + landValue(state, playerId)
}

function leads(state: HydratedUrGameState, playerId: string): boolean {
    const rivals = state.players.filter((player) => player.playerId !== playerId)
    const best = Math.max(...rivals.map((player) => assets(state, player.playerId)))
    return assets(state, playerId) >= best * 1.12
}

function endingSite(
    state: HydratedUrGameState,
    kingdomId: KingdomId,
    playerId: string
): Site | undefined {
    if (availableEra(state) < Era.Four || state.rounds.series.length < 8) return undefined
    if (!leads(state, playerId)) return undefined
    const era = availableEra(state)
    return waterworkSites(state, kingdomId).find(
        (site) =>
            canAffordCard(state, kingdomId, site.use) &&
            invasionRisk(
                forecastWith(state, { hexId: site.hexId, kingdomId, kind: kindOf(site.use), era })
            ) === InvasionRisk.Certain
    )
}

// --- A state's turn ------------------------------------------------------------------------

function stateTurn(state: HydratedUrGameState, playerId: string, random: Prng): GameAction {
    const kingdomId = turnKingdomId(state)
    if (needsCrew(state, kingdomId)) {
        if (canAffordCard(state, kingdomId, CardUse.Crew)) {
            return act(state, playerId, { type: ActionType.BuyCard, use: CardUse.Crew })
        }
        const sale = heldLand(state, playerId)
            .filter((hexId) => forcedSaleBlock(state, kingdomId, [hexId]) === undefined)
            .toSorted((a, b) => purchasePrice(state, a) - purchasePrice(state, b))[0]
        if (sale) return act(state, playerId, { type: ActionType.SellLand, hexIds: [sale] })
        return act(state, playerId, { type: ActionType.Revolt })
    }
    for (const crew of idleCrews(state, kingdomId)) {
        const path = bestDig(state, playerId, kingdomId, crewDiggingBudget(crew))
        if (path) return act(state, playerId, { type: ActionType.DigCanal, crewId: crew.id, path })
    }

    const treasury = state.kingdom(kingdomId).treasury
    // Assimilating a nation pays its tribute to the treasury, once the third era has dawned.
    for (const nationId of assimilableNations(state, kingdomId)) {
        const { min, max } = assimilationRange(nationId)
        const owner = nationController(state, nationId)
        const price = owner === playerId ? max : Math.min(max, NATIONS[nationId].price)
        if (treasury - price >= crewPrice(state) && price >= min && random.random() < 0.5) {
            return act(state, playerId, { type: ActionType.ProposeAssimilation, nationId, price })
        }
    }

    // A monarch well ahead once the fourth era is near lets the Southern Peoples in to end it.
    const ending = endingSite(state, kingdomId, playerId)
    if (ending && !state.development?.request) {
        return act(state, playerId, {
            type: ActionType.BuyCard,
            use: ending.use,
            hexId: ending.hexId
        })
    }

    // A waterwork where it irrigates the most: one a turn, a second only from a full treasury.
    const building = state.development?.building ?? false
    const sites = waterworkSites(state, kingdomId).filter(
        (site) =>
            canAffordCard(state, kingdomId, site.use) &&
            site.score >= (building ? 5 : 3) &&
            (!building || treasury >= 200) &&
            safe(state, kingdomId, kindOf(site.use), site.hexId)
    )
    const site = sites[0]
    if (site && !state.development?.request) {
        return act(state, playerId, { type: ActionType.BuyCard, use: site.use, hexId: site.hexId })
    }
    return act(state, playerId, { type: ActionType.EndStateTurn })
}

// --- The rainy season ----------------------------------------------------------------------

// Water to the monarch's own land first, then cities, then everyone else's; pumps of the
// monarch's states before others'.
function distribute(state: HydratedUrGameState, playerId: string): GameAction {
    const { frame } = pendingFrame(state)
    const targets = waterTargets(state, frame)
    const rank = (hexId: HexId) =>
        (state.ownerOf(hexId) === playerId ? 4 : 0) + (hex(hexId).city ? 2 : 0)
    const lands = targets.lands.toSorted((a, b) => rank(b) - rank(a))
    const ownPump = (hexId: HexId) => {
        const waterwork = state.waterworkAt(hexId)
        return waterwork && state.kingdom(waterwork.kingdomId).monarchId === playerId ? 1 : 0
    }
    const pumps = targets.pumps.toSorted((a, b) => ownPump(b) - ownPump(a))
    return act(state, playerId, {
        type: ActionType.DistributeWater,
        hexId: frame.hexId,
        ...fillWater(state, frame, targets.own ? [targets.own, ...lands] : lands, pumps)
    })
}

// A monarch shares the harvest out unless the state needs it for its next crew and the
// monarch holds little of the land it would go to.
function useHarvest(state: HydratedUrGameState, playerId: string): GameAction {
    const harvest = pendingHarvest(state)
    let store = false
    let removeHexId: HexId | undefined
    if (harvest && harvestDeciderId(state) === playerId && harvest.amount > 0) {
        const { kingdomId } = harvest
        const owned = playerOwnedInKingdom(state, kingdomId).length
        const share = owned === 0 ? 0 : heldInKingdom(state, playerId, kingdomId) / owned
        const treasury = state.kingdom(kingdomId).treasury
        const poor = treasury < crewPrice(state)
        // A leader saving up for the waterwork that lets the Southern Peoples in.
        const reservoir = currentCardPrice(state, CardUse.Reservoir)
        const saving =
            leads(state, playerId) &&
            availableEra(state) >= Era.Four &&
            treasury < reservoir &&
            treasury + harvest.amount >= reservoir
        const removable = removableWaterworks(state, kingdomId)
        if ((saving || (poor && share < 0.4)) && removable.length > 0) {
            store = true
            removeHexId = removable[0].hexId
        }
    }
    return act(state, playerId, { type: ActionType.UseHarvest, store, removeHexId })
}

function answer(state: HydratedUrGameState, playerId: string): GameAction {
    const request = state.development?.request
    let accept = requestAnswererId(state) === playerId
    if (accept && request?.kind === RequestKind.Assimilation) {
        accept =
            request.price >= NATIONS[request.nationId].price ||
            state.kingdom(request.kingdomId).monarchId === playerId
    }
    return act(state, playerId, { type: ActionType.AnswerRequest, accept })
}

// Barahshum's owner dissolves it when its canal waters the owner's land.
function barahshum(state: HydratedUrGameState, playerId: string): GameAction {
    const best = barahshumTargets(state)
        .map((hexId) => ({
            hexId,
            score: pathScore(state, playerId, undefined, [BARAHSHUM_SEAT, hexId])
        }))
        .toSorted((a, b) => b.score - a.score)[0]
    return best && best.score >= 3
        ? act(state, playerId, { type: ActionType.DissolveBarahshum, hexId: best.hexId })
        : act(state, playerId, { type: ActionType.KeepBarahshum })
}

function eridu(state: HydratedUrGameState, playerId: string): GameAction {
    const owner = state.nation(NationId.Eridu)
    const kingdomId = owner.status === NationStatus.Assimilated ? owner.ownerKingdomId : undefined
    const digger = eriduDiggerId(state) ?? playerId
    const path = bestDig(state, digger, kingdomId, ERIDU_BUDGET)
    return path
        ? act(state, playerId, { type: ActionType.DigCanal, path })
        : act(state, playerId, { type: ActionType.SkipEridu })
}

// A reasonable action for the active player; `random` only breaks near ties.
export function strategistAction(
    state: HydratedUrGameState,
    playerId: string,
    random: Prng
): GameAction {
    switch (state.machineState) {
        case MachineState.DividingNations:
            return nations(state, playerId, random)
        case MachineState.NationAuction:
            return nationAuction(state, playerId)
        case MachineState.Settlement:
            return settlement(state, playerId, random)
        case MachineState.EriduDigging:
            return eridu(state, playerId)
        case MachineState.BarahshumWindow:
            return barahshum(state, playerId)
        case MachineState.StateTurn:
            return stateTurn(state, playerId, random)
        case MachineState.AnsweringRequest:
            return answer(state, playerId)
        case MachineState.DistributingWater:
            return distribute(state, playerId)
        case MachineState.ChoosingHarvestUse:
            return useHarvest(state, playerId)
        default:
            return botAction(state, playerId, random)
    }
}
