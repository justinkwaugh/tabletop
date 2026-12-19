import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    Point,
    assert,
    assertExists
} from '@tabletop/common'
import { CampaignKind, campaignTile } from '../components/campaigns.js'
import { Good, isAdvertised } from '../components/goods.js'
import { cellKey, rectCells } from '../components/map.js'
import { ActionType } from '../definition/actions.js'
import { Board, campaignFootprint, restaurantCells } from '../model/board.js'
import { BonusKind, type HydratedFoodChainGameState } from '../model/gameState.js'
import { campaignTilesLeft, placementProblem } from '../model/marketing.js'
import { MachineState } from '../definition/states.js'
import { PIZZA_RADIO_TURNS } from '../components/setup.js'
import { PlayerAction, assertNoProblem, isAtWork, takeBonus } from './shared.js'

export type SkipBonusMetadata = Type.Static<typeof SkipBonusMetadata>
export const SkipBonusMetadata = Type.Object({ kind: Type.Enum(BonusKind) })

// Leaves what a milestone would let the chain place unplaced: every such gift may be declined
// (the designer on the forum, 2022).
export type SkipBonus = Type.Static<typeof SkipBonus>
export const SkipBonus = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.SkipBonus),
            playerId: Type.String(),
            metadata: Type.Optional(SkipBonusMetadata)
        })
    ])
)

export const SkipBonusValidator = Compile(SkipBonus)

export function isSkipBonus(action?: GameAction): action is SkipBonus {
    return action?.type === ActionType.SkipBonus
}

export class HydratedSkipBonus extends HydratableAction<typeof SkipBonus> implements SkipBonus {
    declare type: ActionType.SkipBonus
    declare playerId: string
    declare metadata?: SkipBonusMetadata

    constructor(data: SkipBonus) {
        super(data, SkipBonusValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        assert(isAtWork(state, this.playerId), 'It is not your turn to work')
        const bonus = state.workTurn().bonus
        assertExists(bonus, 'Your milestones give you nothing to place')
        state.workTurn().bonus = undefined
        this.metadata = { kind: bonus.kind }
    }
}

export type MailboxPlacement = { tile: number; cell: Point; turned: boolean }

// The free mailbox of the first new restaurant lies in the block of that restaurant, beside a
// road (the designer on the forum, 2020).
export function freeMailboxProblem(
    state: HydratedFoodChainGameState,
    board: Board,
    restaurantId: string,
    placement: MailboxPlacement
): string | undefined {
    const tile = campaignTile(placement.tile)
    const anywhere = { kinds: [CampaignKind.Mailbox] }
    const problem = placementProblem(state, board, anywhere, new Map(), placement)
    if (problem) return problem
    const restaurant = state.restaurants.find((candidate) => candidate.id === restaurantId)
    assertExists(restaurant, 'The new restaurant stands on the map')
    const block = board.block(restaurantCells(restaurant.cell))
    const { width, height } = campaignFootprint(tile, placement.turned)
    return rectCells(placement.cell, width, height).every((cell) => block.has(cellKey(cell)))
        ? undefined
        : 'The mailbox must go in the block of your new restaurant'
}

export function freeMailboxSites(
    state: HydratedFoodChainGameState,
    board: Board,
    restaurantId: string
): MailboxPlacement[] {
    const sites: MailboxPlacement[] = []
    const tiles = campaignTilesLeft(state).filter((tile) => tile.kind === CampaignKind.Mailbox)
    for (const tile of tiles) {
        for (const turned of [false, true]) {
            for (const cell of board.cells()) {
                const placement = { tile: tile.number, cell, turned }
                if (!freeMailboxProblem(state, board, restaurantId, placement)) {
                    sites.push(placement)
                }
            }
        }
    }
    return sites
}

export type PlaceFreeMailbox = Type.Static<typeof PlaceFreeMailbox>
export const PlaceFreeMailbox = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceFreeMailbox),
            playerId: Type.String(),
            tile: Type.Integer(),
            good: Type.Enum(Good),
            cell: Point,
            turned: Type.Boolean()
        })
    ])
)

export const PlaceFreeMailboxValidator = Compile(PlaceFreeMailbox)

export function isPlaceFreeMailbox(action?: GameAction): action is PlaceFreeMailbox {
    return action?.type === ActionType.PlaceFreeMailbox
}

export class HydratedPlaceFreeMailbox
    extends HydratableAction<typeof PlaceFreeMailbox>
    implements PlaceFreeMailbox
{
    declare type: ActionType.PlaceFreeMailbox
    declare playerId: string
    declare tile: number
    declare good: Good
    declare cell: Point
    declare turned: boolean

    constructor(data: PlaceFreeMailbox) {
        super(data, PlaceFreeMailboxValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        assert(isAdvertised(this.good), 'That cannot be advertised')
        const restaurantId = state.turn?.bonus?.restaurantId
        assertExists(restaurantId, 'Your milestones give you no mailbox to place')
        assertNoProblem(freeMailboxProblem(state, new Board(state), restaurantId, this))
        takeBonus(state, this.playerId, BonusKind.Mailbox)
        state.campaigns.push({
            tile: this.tile,
            playerId: this.playerId,
            round: state.round(),
            good: this.good,
            free: true,
            cell: this.cell,
            turned: this.turned
        })
    }
}

export type RadioPlacement = { tile: number; cell: Point }

// A radio for the first pizza sold goes on the map tile of the house that bought it, beside a
// road, however far from the seller's restaurants (the designer on the forum, 2020).
export function pizzaRadioProblem(
    state: HydratedFoodChainGameState,
    board: Board,
    house: number,
    placement: RadioPlacement
): string | undefined {
    const anywhere = { kinds: [CampaignKind.Radio] }
    const problem = placementProblem(state, board, anywhere, new Map(), placement)
    if (problem) return problem
    const tiles = board.house(house).cells.map((cell) => cellKey(board.tileOf(cell)))
    return tiles.includes(cellKey(board.tileOf(placement.cell)))
        ? undefined
        : 'The radio must go on the map tile of the house'
}

export function pizzaRadioSites(
    state: HydratedFoodChainGameState,
    board: Board,
    house: number
): RadioPlacement[] {
    const sites: RadioPlacement[] = []
    const tiles = campaignTilesLeft(state).filter((tile) => tile.kind === CampaignKind.Radio)
    for (const tile of tiles) {
        for (const cell of board.cells()) {
            const placement = { tile: tile.number, cell }
            if (!pizzaRadioProblem(state, board, house, placement)) sites.push(placement)
        }
    }
    return sites
}

function nextPizzaRadio(state: HydratedFoodChainGameState, playerId: string) {
    assert(state.machineState === MachineState.PizzaRadios, 'There is no pizza radio to place')
    const [radio] = state.pizzaRadios
    assert(radio?.playerId === playerId, 'The radio is not yours to place')
    return radio
}

export type PlacePizzaRadioMetadata = Type.Static<typeof PlacePizzaRadioMetadata>
export const PlacePizzaRadioMetadata = Type.Object({ house: Type.Number() })

export type PlacePizzaRadio = Type.Static<typeof PlacePizzaRadio>
export const PlacePizzaRadio = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlacePizzaRadio),
            playerId: Type.String(),
            tile: Type.Integer(),
            cell: Point,
            metadata: Type.Optional(PlacePizzaRadioMetadata)
        })
    ])
)

export const PlacePizzaRadioValidator = Compile(PlacePizzaRadio)

export function isPlacePizzaRadio(action?: GameAction): action is PlacePizzaRadio {
    return action?.type === ActionType.PlacePizzaRadio
}

export class HydratedPlacePizzaRadio
    extends HydratableAction<typeof PlacePizzaRadio>
    implements PlacePizzaRadio
{
    declare type: ActionType.PlacePizzaRadio
    declare playerId: string
    declare tile: number
    declare cell: Point
    declare metadata?: PlacePizzaRadioMetadata

    constructor(data: PlacePizzaRadio) {
        super(data, PlacePizzaRadioValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        const radio = nextPizzaRadio(state, this.playerId)
        assertNoProblem(pizzaRadioProblem(state, new Board(state), radio.house, this))
        state.pizzaRadios.shift()
        state.campaigns.push({
            tile: this.tile,
            playerId: this.playerId,
            round: state.round(),
            good: Good.Pizza,
            free: true,
            turns: PIZZA_RADIO_TURNS,
            cell: this.cell,
            turned: false
        })
        this.metadata = { house: radio.house }
    }
}

// The radio that finds no room on its tile, or no radio tile left, is not placed.
export type SkipPizzaRadio = Type.Static<typeof SkipPizzaRadio>
export const SkipPizzaRadio = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.SkipPizzaRadio),
            playerId: Type.String(),
            metadata: Type.Optional(PlacePizzaRadioMetadata)
        })
    ])
)

export const SkipPizzaRadioValidator = Compile(SkipPizzaRadio)

export function isSkipPizzaRadio(action?: GameAction): action is SkipPizzaRadio {
    return action?.type === ActionType.SkipPizzaRadio
}

export class HydratedSkipPizzaRadio
    extends HydratableAction<typeof SkipPizzaRadio>
    implements SkipPizzaRadio
{
    declare type: ActionType.SkipPizzaRadio
    declare playerId: string
    declare metadata?: PlacePizzaRadioMetadata

    constructor(data: SkipPizzaRadio) {
        super(data, SkipPizzaRadioValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        const radio = nextPizzaRadio(state, this.playerId)
        const sites = pizzaRadioSites(state, new Board(state), radio.house)
        assert(sites.length === 0, 'The radio can be placed, so it cannot be skipped')
        state.pizzaRadios.shift()
        this.metadata = { house: radio.house }
    }
}
