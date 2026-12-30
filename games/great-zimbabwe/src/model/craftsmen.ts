import { assertExists } from '@tabletop/common'
import {
    CRAFTSMEN,
    CRAFTSMAN_TILES_PER_TYPE,
    CRAFTSMAN_TYPES,
    TECHNOLOGY_CARDS,
    resourceKindsOf,
    technologyCard,
    type CraftsmanType,
    type Price,
    type TechnologyCard
} from '../components/craftsmen.js'
import { GU_TECHNOLOGY_REQUIREMENT, GodId } from '../components/gods.js'
import type { CellId, Resource } from '../components/map.js'
import { BUILDER_REBATE, SpecialistId } from '../components/specialists.js'
import { canTurn, cellsOf, craftsmanCells } from './board.js'
import { MainAction, type HydratedZimbabweGameState, type Technology } from './gameState.js'
import { tableOf, type Table } from './range.js'
import { requirementAllows } from './requirements.js'

// A craftsman never moves or leaves the map, so it is named by its kind and the square its tile
// starts on: the same craftsman has the same name whatever order the tiles were laid in.
export function craftsmanIdAt(type: CraftsmanType, cell: CellId): string {
    return `${type}@${cell}`
}

export function heldTechnology(
    state: HydratedZimbabweGameState,
    playerId: string,
    type: CraftsmanType
): Technology | undefined {
    return state
        .technologiesOf(playerId)
        .find((technology) => technologyCard(technology.cardId).type === type)
}

// The price of a good is set with its seller's first craftsman of the type.
export function placementSetsPrice(
    state: HydratedZimbabweGameState,
    playerId: string,
    type: CraftsmanType
): boolean {
    return !state.craftsmen.some(
        (craftsman) => craftsman.playerId === playerId && craftsman.type === type
    )
}

export type PricedTechnology = Technology & { price: Price }

export function pricedTechnologiesOf(
    state: HydratedZimbabweGameState,
    playerId: string
): PricedTechnology[] {
    return state
        .technologiesOf(playerId)
        .filter((technology): technology is PricedTechnology => technology.price !== undefined)
}

export function listedPrice(technology: Technology): Price {
    assertExists(technology.price, 'A craftsman on the map has a price')
    return technology.price
}

// The card on top of a craftsman's stack: the cheaper one until it is taken. A card a god gives
// is never in a stack.
export function availableTechnologyCard(
    state: HydratedZimbabweGameState,
    type: CraftsmanType
): TechnologyCard | undefined {
    if (CRAFTSMEN[type].grantedBy !== undefined) return undefined
    return TECHNOLOGY_CARDS.find(
        (card) =>
            card.type === type &&
            !state.technologies.some((technology) => technology.cardId === card.id)
    )
}

export function technologyRequirementFor(
    state: HydratedZimbabweGameState,
    playerId: string,
    card: TechnologyCard
): number {
    return state.adores(playerId, GodId.Gu) ? GU_TECHNOLOGY_REQUIREMENT : card.requirement
}

export function tilesLeft(state: HydratedZimbabweGameState, type: CraftsmanType): number {
    const placed = state.craftsmen.filter((craftsman) => craftsman.type === type).length
    return CRAFTSMAN_TILES_PER_TYPE - placed
}

export function builderActive(state: HydratedZimbabweGameState): boolean {
    return state.turn?.specialistsUsed.includes(SpecialistId.Builder) ?? false
}

// Cattle of a craftsman's cost that go onto the Builder's card instead of to the stock.
export function builderShare(state: HydratedZimbabweGameState, type: CraftsmanType): number {
    return builderActive(state) ? Math.min(BUILDER_REBATE, CRAFTSMEN[type].cost) : 0
}

export enum CraftsmanBlock {
    OtherAction = 'otherAction',
    NoTiles = 'noTiles',
    NoTechnology = 'noTechnology',
    Requirement = 'requirement',
    Cattle = 'cattle',
    NoPrimary = 'noPrimary'
}

export function craftsmenOpen(state: HydratedZimbabweGameState, playerId: string): boolean {
    const turn = state.turn
    return (
        turn !== undefined &&
        state.turnPlayerId() === playerId &&
        (turn.mainAction === undefined || turn.mainAction === MainAction.Craftsmen)
    )
}

export function craftsmanBlock(
    state: HydratedZimbabweGameState,
    playerId: string,
    type: CraftsmanType
): CraftsmanBlock | undefined {
    if (!craftsmenOpen(state, playerId)) return CraftsmanBlock.OtherAction
    const turn = state.cultureTurn()
    if (tilesLeft(state, type) === 0) return CraftsmanBlock.NoTiles
    if (!heldTechnology(state, playerId, type)) {
        const card = availableTechnologyCard(state, type)
        if (!card) return CraftsmanBlock.NoTechnology
        if (!requirementAllows(state, playerId, technologyRequirementFor(state, playerId, card))) {
            return CraftsmanBlock.Requirement
        }
    }
    if (state.cattle(playerId) < CRAFTSMEN[type].cost) return CraftsmanBlock.Cattle
    const input = CRAFTSMEN[type].input
    if (input !== undefined) {
        // The first primary craftsman and its secondary cannot both come in one turn.
        const stood = state.craftsmen.some(
            (craftsman) => craftsman.type === input && !turn.craftsmenPlaced.includes(craftsman.id)
        )
        if (!stood) return CraftsmanBlock.NoPrimary
    }
    return undefined
}

export enum SiteBlock {
    NotEmpty = 'notEmpty',
    NoResource = 'noResource',
    NoPrimary = 'noPrimary'
}

export type ReachedResource = {
    cell: CellId
    resource: Resource
    // Another craftsman of the same type reaches it too.
    shared: boolean
}

export function reachedResources(
    state: HydratedZimbabweGameState,
    table: Table,
    type: CraftsmanType,
    cells: readonly CellId[]
): ReachedResource[] {
    const { board, transport, range } = table
    const others = state.craftsmen.filter((craftsman) => craftsman.type === type).map(cellsOf)
    return resourceKindsOf(type).flatMap((resource) =>
        transport.cellsInRange(cells, board.resourceCells(resource), range).map((cell) => ({
            cell,
            resource,
            shared: others.some((other) => transport.inRange(other, [cell], range))
        }))
    )
}

// A craftsman needs a resource of its own within range that no other craftsman of its type
// already reaches; one that works two resources needs two such, of different kinds.
function reachesFreeResource(
    state: HydratedZimbabweGameState,
    table: Table,
    type: CraftsmanType,
    cells: readonly CellId[]
): boolean {
    const free = reachedResources(state, table, type, cells).filter((resource) => !resource.shared)
    const kinds = new Set(free.map((resource) => resource.resource))
    return kinds.size >= (CRAFTSMEN[type].pair === undefined ? 1 : 2)
}

export function siteBlock(
    state: HydratedZimbabweGameState,
    type: CraftsmanType,
    cell: CellId,
    turned: boolean,
    table: Table = tableOf(state)
): SiteBlock | undefined {
    const cells = craftsmanCells(type, cell, turned)
    if (!cells.every((covered) => table.board.isEmptyLand(covered))) return SiteBlock.NotEmpty
    if (!reachesFreeResource(state, table, type, cells)) return SiteBlock.NoResource
    const input = CRAFTSMEN[type].input
    if (input !== undefined) {
        const reachable = state.craftsmen.some(
            (craftsman) =>
                craftsman.type === input &&
                table.transport.hubRoute(cells, cellsOf(craftsman), table.range) !== undefined
        )
        if (!reachable) return SiteBlock.NoPrimary
    }
    return undefined
}

export type CraftsmanSite = {
    cell: CellId
    turned: boolean
}

export function craftsmanSites(
    state: HydratedZimbabweGameState,
    type: CraftsmanType,
    table: Table = tableOf(state)
): CraftsmanSite[] {
    const turns = canTurn(type) ? [false, true] : [false]
    return [...table.board.squares.keys()].flatMap((cell) =>
        turns
            .filter((turned) => siteBlock(state, type, cell, turned, table) === undefined)
            .map((turned) => ({ cell, turned }))
    )
}

export function placeableTypes(
    state: HydratedZimbabweGameState,
    playerId: string
): CraftsmanType[] {
    return CRAFTSMAN_TYPES.filter((type) => craftsmanBlock(state, playerId, type) === undefined)
}
