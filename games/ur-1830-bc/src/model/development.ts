import { assert, assertExists } from '@tabletop/common'
import { CardUse, Era, WaterworkKind, cardPrice } from '../components/eras.js'
import { KINGDOMS, KingdomId } from '../components/kingdoms.js'
import { HEXES, LAND_TYPES, isRiver, landType, type HexId } from '../components/map.js'
import { NationId } from '../components/nations.js'
import { type DiggingBudget, crewBudget } from './canals.js'
import type { Crew, Development, HydratedUrGameState } from './gameState.js'
import { NationStatus } from './gameState.js'
import {
    heldLand,
    isNationLand,
    playerOwnedInKingdom,
    readyToActivate,
    saleBlock,
    salePrice,
    sellLand,
    type Sale
} from './land.js'
import {
    availableEra,
    crewPrice,
    dissolveNation,
    drawCard,
    hasMaintenance,
    hireCrew,
    tokensLeft,
    type EraDawn
} from './technology.js'

export function developmentOf(state: HydratedUrGameState): Development {
    const development = state.development
    assertExists(development, 'The development phase is under way')
    return development
}

// Order of development: the state with the fewest player-owned lands goes first, ties to the
// state with the lowest number.
export function developmentOrder(state: HydratedUrGameState): KingdomId[] {
    return orderOf(state, (kingdomId) => state.kingdom(kingdomId).active)
}

// The order as it stands before development begins: the active states and those with the
// colonized land to become active when settlement ends, in the order they would develop in.
// During development, the phase's own order.
export function upcomingDevelopmentOrder(state: HydratedUrGameState): KingdomId[] {
    if (state.development) return state.development.order
    return orderOf(
        state,
        (kingdomId) => state.kingdom(kingdomId).active || readyToActivate(state, kingdomId)
    )
}

function orderOf(
    state: HydratedUrGameState,
    included: (kingdomId: KingdomId) => boolean
): KingdomId[] {
    return state.kingdoms
        .filter((kingdom) => included(kingdom.id))
        .map((kingdom) => ({
            id: kingdom.id,
            held: playerOwnedInKingdom(state, kingdom.id).length,
            number: KINGDOMS[kingdom.id].number
        }))
        .toSorted((a, b) => a.held - b.held || a.number - b.number)
        .map((kingdom) => kingdom.id)
}

export function currentKingdomId(state: HydratedUrGameState): KingdomId | undefined {
    const development = developmentOf(state)
    return development.order.find((kingdomId) => !development.finished.includes(kingdomId))
}

export function turnKingdomId(state: HydratedUrGameState): KingdomId {
    const kingdomId = currentKingdomId(state)
    assertExists(kingdomId, 'A state is taking its turn')
    return kingdomId
}

export function monarchOf(state: HydratedUrGameState, kingdomId: KingdomId): string {
    const monarchId = state.kingdom(kingdomId).monarchId
    assertExists(monarchId, 'An active state has a monarch')
    return monarchId
}

export function eriduDiggerId(state: HydratedUrGameState): string | undefined {
    const eridu = state.nation(NationId.Eridu)
    if (eridu.status === NationStatus.Dissolved) return undefined
    if (eridu.ownerKingdomId !== undefined) return state.kingdom(eridu.ownerKingdomId).monarchId
    return eridu.ownerPlayerId
}

export function barahshumOwnerId(state: HydratedUrGameState): string | undefined {
    const barahshum = state.nation(NationId.Barahshum)
    return barahshum.status === NationStatus.Independent ? barahshum.ownerPlayerId : undefined
}

export function crewOf(state: HydratedUrGameState, kingdomId: KingdomId, crewId: string): Crew {
    const crew = state.kingdom(kingdomId).crews.find((candidate) => candidate.id === crewId)
    assertExists(crew, `${KINGDOMS[kingdomId].name} has no crew ${crewId}`)
    return crew
}

export function crewDiggingBudget(crew: Crew): DiggingBudget {
    return crewBudget(crew.era)
}

// Canal maintenance: a state without a crew must hire one, the monarch paying any shortfall.
export function needsCrew(state: HydratedUrGameState, kingdomId: KingdomId): boolean {
    return !hasMaintenance(state, kingdomId)
}

// How a state's crew would be paid for: the treasury first, the monarch's purse for the rest, and
// what the monarch would still have to raise by selling land.
export type CrewPayment = {
    price: number
    fromTreasury: number
    fromMonarch: number
    shortfall: number
}

export function crewPayment(state: HydratedUrGameState, kingdomId: KingdomId): CrewPayment {
    const price = crewPrice(state)
    const fromTreasury = Math.min(state.kingdom(kingdomId).treasury, price)
    const fromMonarch = price - fromTreasury
    const purse = state.money(monarchOf(state, kingdomId))
    return { price, fromTreasury, fromMonarch, shortfall: Math.max(0, fromMonarch - purse) }
}

export function crewShortfall(state: HydratedUrGameState, kingdomId: KingdomId): number {
    return crewPayment(state, kingdomId).shortfall
}

export enum CardBlock {
    Money = 'money',
    River = 'river',
    Land = 'land',
    Occupied = 'occupied',
    NationLand = 'nationLand',
    NoTokens = 'noTokens'
}

// Constructing waterworks: reservoirs on river areas, one an area; pumps on land without one,
// never on an independent nation's land; only tokens the state still has.
export function placementBlock(
    state: HydratedUrGameState,
    kingdomId: KingdomId,
    kind: WaterworkKind,
    hexId: HexId
): CardBlock | undefined {
    if (!(hexId in HEXES)) return CardBlock.Land
    if (kind === WaterworkKind.Reservoir && !isRiver(hexId)) return CardBlock.Land
    if (kind === WaterworkKind.Pump && isRiver(hexId)) return CardBlock.River
    if (state.waterworkAt(hexId) !== undefined) return CardBlock.Occupied
    if (isNationLand(state, hexId)) return CardBlock.NationLand
    if (tokensLeft(state, kingdomId, availableEra(state), kind) <= 0) return CardBlock.NoTokens
    return undefined
}

// Only a state that must hire its maintenance crew may draw on its monarch's own money.
export function canAffordCard(
    state: HydratedUrGameState,
    kingdomId: KingdomId,
    use: CardUse
): boolean {
    const price = cardPrice(availableEra(state), use)
    const treasury = state.kingdom(kingdomId).treasury
    if (use === CardUse.Crew && needsCrew(state, kingdomId)) {
        return treasury + state.money(monarchOf(state, kingdomId)) >= price
    }
    return treasury >= price
}

export type CardPayment = { era: Era; price: number; fromMonarch: number; dawn?: EraDawn }

export function payForCard(
    state: HydratedUrGameState,
    kingdomId: KingdomId,
    use: CardUse,
    { free }: { free: boolean } = { free: false }
): CardPayment {
    const era = availableEra(state)
    const price = free ? 0 : cardPrice(era, use)
    const kingdom = state.kingdom(kingdomId)
    const fromTreasury = Math.min(kingdom.treasury, price)
    const fromMonarch = price - fromTreasury
    kingdom.treasury -= fromTreasury
    if (fromMonarch > 0) {
        assert(use === CardUse.Crew, 'Only a maintenance crew draws on the monarch')
        state.getPlayerState(monarchOf(state, kingdomId)).money -= fromMonarch
    }
    const drawn = drawCard(state)
    return { era, price, fromMonarch, ...(drawn.dawn ? { dawn: drawn.dawn } : {}) }
}

export function build(
    state: HydratedUrGameState,
    kingdomId: KingdomId,
    kind: WaterworkKind,
    hexId: HexId,
    era: Era
) {
    state.waterworks.push({ hexId, kingdomId, kind, era })
}

// The First Akkadians dissolve when Akkad hires a digging crew.
export function hire(state: HydratedUrGameState, kingdomId: KingdomId, era: Era) {
    const crew = hireCrew(state, kingdomId, era)
    const akkadians = state.nation(NationId.FirstAkkadians)
    const dissolves = kingdomId === KingdomId.Akkad && akkadians.status !== NationStatus.Dissolved
    if (dissolves) dissolveNation(state, NationId.FirstAkkadians)
    return { crew, dissolved: dissolves ? [NationId.FirstAkkadians] : [] }
}

// Canal maintenance: a monarch forced to sell may not lose the revolting state's throne, and
// must stop once the crew is paid for: the cash left over is less than the cheapest land sold.
// Judged per selling action: every earlier action was made while the crew was still unpaid for,
// and judging the turn's sales together could leave a monarch unable to finish raising money.
export function forcedSaleBlock(
    state: HydratedUrGameState,
    kingdomId: KingdomId,
    hexIds: HexId[]
): string | undefined {
    const monarchId = monarchOf(state, kingdomId)
    const shortfall = crewShortfall(state, kingdomId)
    if (shortfall === 0) return 'The crew can be paid for without selling land'
    const block = saleBlock(state, monarchId, hexIds, kingdomId)
    if (block) return block
    const prices = hexIds.map((hexId) => salePrice(state, hexId))
    const raised = prices.reduce((total, price) => total + price, 0)
    if (raised - shortfall >= Math.min(...prices)) return 'Sell no more than the crew needs'
    return undefined
}

export function canRaiseMoney(state: HydratedUrGameState, kingdomId: KingdomId): boolean {
    const monarchId = monarchOf(state, kingdomId)
    return heldLand(state, monarchId).some(
        (hexId) => saleBlock(state, monarchId, [hexId], kingdomId) === undefined
    )
}

// Revolution: the monarch sells all the land they can and forfeits all their money.
export function revolt(state: HydratedUrGameState, kingdomId: KingdomId): Sale[] {
    const monarchId = monarchOf(state, kingdomId)
    const sales: Sale[] = []
    for (const type of LAND_TYPES) {
        const sellable: HexId[] = []
        for (const hexId of heldLand(state, monarchId).filter((id) => landType(id) === type)) {
            if (saleBlock(state, monarchId, [...sellable, hexId], kingdomId) === undefined) {
                sellable.push(hexId)
            }
        }
        if (sellable.length > 0) sales.push(...sellLand(state, monarchId, sellable))
    }
    state.getPlayerState(monarchId).money = 0
    if (!state.revolutions.includes(kingdomId)) state.revolutions.push(kingdomId)
    return sales
}

export function finishStateTurn(state: HydratedUrGameState) {
    const development = developmentOf(state)
    development.finished.push(turnKingdomId(state))
    development.building = false
    development.barahshumAsked = false
}
