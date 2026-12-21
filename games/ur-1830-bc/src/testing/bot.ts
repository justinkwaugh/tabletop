import { ActionSource, type GameAction, type Prng } from '@tabletop/common'
import { CARD_USES, CardUse } from '../components/eras.js'
import { HEX_IDS, LAND_HEX_IDS, isRiver, neighbours, type HexId } from '../components/map.js'
import {
    assimilableNations,
    barahshumTargets,
    idleCrews,
    requestAnswererId
} from '../actions/development.js'
import { HydratedBidForNation, HydratedOfferForNation } from '../actions/nations.js'
import { harvestDeciderId } from '../actions/rain.js'
import { minimumPrimogenitureBid } from '../actions/settlement.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { pathBlock, ERIDU_BUDGET, type DiggingBudget } from '../model/canals.js'
import {
    canAffordCard,
    crewDiggingBudget,
    forcedSaleBlock,
    needsCrew,
    placementBlock,
    turnKingdomId
} from '../model/development.js'
import type { HydratedUrGameState } from '../model/gameState.js'
import { WaterworkKind } from '../components/eras.js'
import { pendingHarvest, removableWaterworks } from '../model/harvest.js'
import { buyBlock, heldLand, purchasePrice, saleBlock } from '../model/land.js'
import {
    laterNationIds,
    minimumNationBid,
    minimumOffer,
    treatyNationId,
    treatyPrice
} from '../model/nations.js'
import { assimilationRange } from '../model/nations.js'
import {
    pendingFrame,
    pumpRoom,
    usableWater,
    waterTargets,
    type WaterAllocation
} from '../model/water.js'
import type { WaterFrame } from '../model/gameState.js'

type ActionFields = Record<string, unknown> & { type: ActionType }

export function act(
    state: HydratedUrGameState,
    playerId: string,
    fields: ActionFields
): GameAction {
    const { type, ...rest } = fields
    const given = Object.entries(rest).filter(([, value]) => value !== undefined)
    return {
        id: `bot-${state.actionCount}`,
        gameId: state.gameId,
        source: ActionSource.User,
        playerId,
        type,
        ...Object.fromEntries(given)
    }
}

function pick<T>(random: Prng, choices: readonly T[]): T | undefined {
    return choices.length === 0 ? undefined : choices[random.randInt(choices.length)]
}

function digPaths(state: HydratedUrGameState, budget: DiggingBudget): HexId[][] {
    return HEX_IDS.flatMap((from) =>
        neighbours(from)
            .filter((to) => from < to)
            .map((to) => [from, to])
    ).filter((path) => pathBlock(state, path, budget) === undefined)
}

function nations(state: HydratedUrGameState, playerId: string, random: Prng): GameAction {
    const treaty = treatyNationId(state)
    if (
        treaty !== undefined &&
        state.nation(treaty).offers.length === 0 &&
        state.money(playerId) >= treatyPrice(state, treaty) &&
        random.random() < 0.6
    ) {
        return act(state, playerId, { type: ActionType.AcquireNation, nationId: treaty })
    }
    if (HydratedOfferForNation.canOffer(state, playerId) && random.random() < 0.2) {
        const nationId = pick(
            random,
            laterNationIds(state).filter((id) => state.money(playerId) >= minimumOffer(state, id))
        )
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

function settlement(state: HydratedUrGameState, playerId: string, random: Prng): GameAction {
    const turn = state.settlement?.turn
    if (turn && !turn.bought && random.random() < 0.8) {
        const affordable = LAND_HEX_IDS.filter(
            (hexId) =>
                buyBlock(state, playerId, hexId) === undefined &&
                purchasePrice(state, hexId) <= state.money(playerId) / 3
        )
        const hexId = pick(random, affordable)
        if (hexId) return act(state, playerId, { type: ActionType.BuyLand, hexId })
    }
    if (turn && random.random() < 0.05) {
        const hexId = pick(
            random,
            heldLand(state, playerId).filter((id) => saleBlock(state, playerId, [id]) === undefined)
        )
        if (hexId) return act(state, playerId, { type: ActionType.SellLand, hexIds: [hexId] })
    }
    if (turn?.acted) return act(state, playerId, { type: ActionType.EndSettlementTurn })
    if (random.random() < 0.05 && state.money(playerId) > minimumPrimogenitureBid(state) + 50) {
        return act(state, playerId, {
            type: ActionType.BidPrimogeniture,
            amount: minimumPrimogenitureBid(state)
        })
    }
    return act(state, playerId, { type: ActionType.PassSettlement })
}

function stateTurn(state: HydratedUrGameState, playerId: string, random: Prng): GameAction {
    const kingdomId = turnKingdomId(state)
    if (needsCrew(state, kingdomId)) {
        if (canAffordCard(state, kingdomId, CardUse.Crew)) {
            return act(state, playerId, { type: ActionType.BuyCard, use: CardUse.Crew })
        }
        const sale = heldLand(state, playerId).find(
            (hexId) => forcedSaleBlock(state, kingdomId, [hexId]) === undefined
        )
        if (sale) return act(state, playerId, { type: ActionType.SellLand, hexIds: [sale] })
        return act(state, playerId, { type: ActionType.Revolt })
    }
    const crew = idleCrews(state, kingdomId)[0]
    if (crew && random.random() < 0.9) {
        const path = pick(random, digPaths(state, crewDiggingBudget(crew)))
        if (path) return act(state, playerId, { type: ActionType.DigCanal, crewId: crew.id, path })
    }
    const nationId = assimilableNations(state, kingdomId)[0]
    if (nationId && random.random() < 0.2) {
        const { min } = assimilationRange(nationId)
        if (state.kingdom(kingdomId).treasury >= min) {
            return act(state, playerId, {
                type: ActionType.ProposeAssimilation,
                nationId,
                price: min
            })
        }
    }
    if (random.random() < 0.6) {
        const use = pick(
            random,
            CARD_USES.filter((candidate) => canAffordCard(state, kingdomId, candidate))
        )
        if (use === CardUse.Crew && state.kingdom(kingdomId).crews.length < 2) {
            return act(state, playerId, { type: ActionType.BuyCard, use })
        }
        if (use === CardUse.Reservoir || use === CardUse.Pump) {
            const kind = use === CardUse.Pump ? WaterworkKind.Pump : WaterworkKind.Reservoir
            const sites = HEX_IDS.filter(
                (hexId) =>
                    placementBlock(state, kingdomId, kind, hexId) === undefined &&
                    (kind === WaterworkKind.Reservoir) === isRiver(hexId) &&
                    neighbours(hexId).length > 0
            )
            const hexId = pick(random, sites)
            if (hexId) return act(state, playerId, { type: ActionType.BuyCard, use, hexId })
        }
    }
    return act(state, playerId, { type: ActionType.EndStateTurn })
}

// The water divided as the lands and pumps are listed: land first, then each pump as much as it
// can still use. Watering land in reach never leaves less water usable, as a pump would only
// have spent that water on land too.
export function fillWater(
    state: HydratedUrGameState,
    frame: WaterFrame,
    lands: readonly HexId[],
    pumps: readonly HexId[]
): WaterAllocation {
    const usable = usableWater(state, frame)
    const irrigate = lands.slice(0, usable)
    const forward: { hexId: HexId; amount: number }[] = []
    let rest = usable - irrigate.length
    for (const hexId of pumps) {
        if (rest === 0) break
        const amount = Math.min(rest, pumpRoom(state, frame, { irrigate, forward }, hexId))
        if (amount > 0) forward.push({ hexId, amount })
        rest -= amount
    }
    return { irrigate, forward }
}

function distribute(state: HydratedUrGameState, playerId: string): GameAction {
    const { frame } = pendingFrame(state)
    const targets = waterTargets(state, frame)
    const lands = targets.own ? [targets.own, ...targets.lands] : targets.lands
    return act(state, playerId, {
        type: ActionType.DistributeWater,
        hexId: frame.hexId,
        ...fillWater(state, frame, lands, targets.pumps)
    })
}

// A legal action for the active player, drawn from the bot's own seeded stream.
export function botAction(state: HydratedUrGameState, playerId: string, random: Prng): GameAction {
    switch (state.machineState) {
        case MachineState.DividingNations:
            return nations(state, playerId, random)
        case MachineState.NationAuction:
            return HydratedBidForNation.canBid(state, playerId) && random.random() < 0.4
                ? act(state, playerId, {
                      type: ActionType.BidForNation,
                      amount: minimumNationBid(state)
                  })
                : act(state, playerId, { type: ActionType.DeclineNation })
        case MachineState.Settlement:
            return settlement(state, playerId, random)
        case MachineState.EriduDigging: {
            const path = pick(random, digPaths(state, ERIDU_BUDGET))
            return path
                ? act(state, playerId, { type: ActionType.DigCanal, path })
                : act(state, playerId, { type: ActionType.SkipEridu })
        }
        case MachineState.BarahshumWindow: {
            const hexId = random.random() < 0.1 ? pick(random, barahshumTargets(state)) : undefined
            return hexId
                ? act(state, playerId, { type: ActionType.DissolveBarahshum, hexId })
                : act(state, playerId, { type: ActionType.KeepBarahshum })
        }
        case MachineState.StateTurn:
            return stateTurn(state, playerId, random)
        case MachineState.AnsweringRequest:
            return act(state, playerId, {
                type: ActionType.AnswerRequest,
                accept: requestAnswererId(state) === playerId && random.random() < 0.7
            })
        case MachineState.DistributingWater:
            return distribute(state, playerId)
        case MachineState.ChoosingHarvestUse: {
            const harvest = pendingHarvest(state)
            const store =
                harvest !== undefined &&
                harvestDeciderId(state) === playerId &&
                random.random() < 0.3
            const removable = harvest && store ? removableWaterworks(state, harvest.kingdomId) : []
            return act(state, playerId, {
                type: ActionType.UseHarvest,
                store,
                removeHexId: harvest && harvest.amount > 0 ? removable[0]?.hexId : undefined
            })
        }
        default:
            throw Error(`The bot cannot play in ${state.machineState}`)
    }
}
