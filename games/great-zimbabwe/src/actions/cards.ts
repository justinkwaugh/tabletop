import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import {
    CRAFTSMAN_TYPES,
    CRAFTSMEN,
    Price,
    technologyCard,
    technologyCardId,
    type TechnologyCardId
} from '../components/craftsmen.js'
import {
    ANYANWU_LEVEL,
    EKWENSU_CATTLE,
    GODS,
    GU_TECHNOLOGY_REQUIREMENT,
    GodId
} from '../components/gods.js'
import { Resource, type CellId } from '../components/map.js'
import { MAX_REQUIREMENT, monumentVictoryPoints } from '../components/setup.js'
import { SPECIALISTS, SPECIALIST_IDS, SpecialistId } from '../components/specialists.js'
import { ActionType } from '../definition/actions.js'
import { pricedTechnologiesOf } from '../model/craftsmen.js'
import { MainAction, type HydratedZimbabweGameState, type Monument } from '../model/gameState.js'
import {
    countedRequirement,
    moveRequirementMarker,
    requirementAllows,
    requirementOrder,
    technologyRequirement,
    victoryRequirement
} from '../model/requirements.js'
import {
    paidForNothing,
    placementProblem,
    specialistBlock,
    useSpecialist
} from '../model/specialists.js'
import { PlayerAction, RequirementChange, hasTurn, turnOf } from './shared.js'

// The requirement a player would have with a god, counted in full: Gu first marks every
// technology down to 1.
export function requirementWithGod(
    state: HydratedZimbabweGameState,
    playerId: string,
    godId: GodId
): number {
    const current = countedRequirement(state, playerId)
    const rebate =
        godId === GodId.Gu
            ? technologyRequirement(state, playerId) -
              state.technologiesOf(playerId).length * GU_TECHNOLOGY_REQUIREMENT
            : 0
    return current - rebate + GODS[godId].requirement
}

export function godBlock(
    state: HydratedZimbabweGameState,
    playerId: string,
    godId: GodId
): string | undefined {
    if (!hasTurn(state, playerId)) return 'It is not your turn'
    if (state.cultureTurn().cardChosen) return 'You have taken a card this turn'
    if (state.godOf(playerId) !== undefined) return 'You already adore a god'
    if (!state.godsInPlay.includes(godId)) return 'That god is not in this game'
    if (state.adoredGod(godId)) return 'Another player adores that god'
    if (requirementWithGod(state, playerId, godId) > MAX_REQUIREMENT) {
        return `Your VR cannot pass ${MAX_REQUIREMENT}`
    }
    return undefined
}

export function grantedTechnology(godId: GodId): TechnologyCardId | undefined {
    const type = CRAFTSMAN_TYPES.find((candidate) => CRAFTSMEN[candidate].grantedBy === godId)
    return type === undefined ? undefined : technologyCardId(type, 1)
}

// The monuments Anyanwu may raise for a player: their own, below the level he raises one to.
export function sunMonuments(state: HydratedZimbabweGameState, playerId: string): Monument[] {
    return state.monuments.filter(
        (monument) => monument.playerId === playerId && monument.level < ANYANWU_LEVEL
    )
}

export type ChooseGodMetadata = Type.Static<typeof ChooseGodMetadata>
export const ChooseGodMetadata = Type.Object({
    requirement: RequirementChange,
    // Anyanwu's monument: the level it stood at and the points its rise brought.
    raised: Type.Optional(
        Type.Object({
            cell: Type.String(),
            from: Type.Integer(),
            victoryPoints: Type.Integer()
        })
    ),
    // The technology card Ogun brought.
    cardId: Type.Optional(Type.String()),
    // The requirements Alajire changed for the other players.
    others: Type.Optional(
        Type.Array(Type.Object({ playerId: Type.String(), ...RequirementChange.properties }))
    )
})

export type ChooseGod = Type.Static<typeof ChooseGod>
export const ChooseGod = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.ChooseGod),
            playerId: Type.String(),
            godId: Type.Enum(GodId),
            // The monument Anyanwu raises.
            cell: Type.Optional(Type.String()),
            // The price on Ogun's technology card, which older games set as it was taken.
            price: Type.Optional(Price),
            metadata: Type.Optional(ChooseGodMetadata)
        })
    ])
)

export const ChooseGodValidator = Compile(ChooseGod)

export function isChooseGod(action?: GameAction): action is ChooseGod {
    return action?.type === ActionType.ChooseGod
}

export class HydratedChooseGod extends HydratableAction<typeof ChooseGod> implements ChooseGod {
    declare type: ActionType.ChooseGod
    declare playerId: string
    declare godId: GodId
    declare cell?: CellId
    declare price?: Price
    declare metadata?: ChooseGodMetadata

    constructor(data: ChooseGod) {
        super(data, ChooseGodValidator)
    }

    apply(state: HydratedZimbabweGameState, _context?: MachineContext) {
        const block = godBlock(state, this.playerId, this.godId)
        assert(block === undefined, block)
        const turn = turnOf(state, this.playerId)
        const from = victoryRequirement(state, this.playerId)
        const order = requirementOrder(state)
        const before = order.map((playerId) => victoryRequirement(state, playerId))
        state.gods.push({ id: this.godId, playerId: this.playerId, cattle: 0 })
        const to = victoryRequirement(state, this.playerId)
        if (to !== from) moveRequirementMarker(state, this.playerId)
        turn.cardChosen = true
        turn.started = true
        const raised = this.raiseForTheSun(state)
        const cardId = this.takeTechnology(state)
        if (this.godId === GodId.Ekwensu) state.ekwensuPlaque = EKWENSU_CATTLE
        const others =
            this.godId === GodId.Alajire
                ? order.filter((playerId) => playerId !== this.playerId)
                : undefined
        if (others) {
            // Alajire's player's marker moves first and the others follow in the order they
            // stood in; a marker already at 40 does not move and stays underneath.
            const movers = [this.playerId, ...others].filter(
                (playerId) =>
                    victoryRequirement(state, playerId) !== before[order.indexOf(playerId)]
            )
            state.requirementMarkers = [
                ...state.requirementMarkers.filter((playerId) => !movers.includes(playerId)),
                ...movers
            ]
        }
        this.metadata = {
            requirement: { from, to },
            ...(raised ? { raised } : {}),
            ...(cardId !== undefined ? { cardId } : {}),
            ...(others
                ? {
                      others: others.map((playerId) => ({
                          playerId,
                          from: before[order.indexOf(playerId)],
                          to: victoryRequirement(state, playerId)
                      }))
                  }
                : {})
        }
    }

    private raiseForTheSun(state: HydratedZimbabweGameState) {
        const monuments = this.godId === GodId.Anyanwu ? sunMonuments(state, this.playerId) : []
        if (monuments.length === 0) {
            assert(this.cell === undefined, 'No monument rises with that god')
            return undefined
        }
        const monument = monuments.find((candidate) => candidate.cell === this.cell)
        assertExists(monument, `Anyanwu raises one of your monuments to level ${ANYANWU_LEVEL}`)
        const raised = {
            cell: monument.cell,
            from: monument.level,
            victoryPoints:
                monumentVictoryPoints(ANYANWU_LEVEL) - monumentVictoryPoints(monument.level)
        }
        monument.level = ANYANWU_LEVEL
        return raised
    }

    private takeTechnology(state: HydratedZimbabweGameState): TechnologyCardId | undefined {
        const cardId = grantedTechnology(this.godId)
        if (cardId === undefined) {
            assert(this.price === undefined, 'That god brings no technology to price')
            return undefined
        }
        state.technologies.push({
            cardId,
            playerId: this.playerId,
            ...(this.price !== undefined ? { price: this.price } : {}),
            cattle: 0
        })
        return cardId
    }

    static canChoose(state: HydratedZimbabweGameState, playerId: string): boolean {
        return state.godsInPlay.some((godId) => godBlock(state, playerId, godId) === undefined)
    }
}

const Placement = {
    cells: Type.Optional(Type.Array(Type.String(), { maxItems: 2 })),
    resource: Type.Optional(Type.Enum(Resource))
}

export function chooseSpecialistBlock(
    state: HydratedZimbabweGameState,
    playerId: string,
    id: SpecialistId
): string | undefined {
    if (!hasTurn(state, playerId)) return 'It is not your turn'
    if (state.cultureTurn().cardChosen) return 'You have taken a card this turn'
    if (state.specialist(id)) return 'That specialist is taken'
    if (!requirementAllows(state, playerId, SPECIALISTS[id].requirement)) {
        return `Your VR cannot pass ${MAX_REQUIREMENT}`
    }
    return specialistBlock(state, playerId, id)
}

export type ChooseSpecialistMetadata = Type.Static<typeof ChooseSpecialistMetadata>
export const ChooseSpecialistMetadata = Type.Object({ requirement: RequirementChange })

export type ChooseSpecialist = Type.Static<typeof ChooseSpecialist>
export const ChooseSpecialist = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.ChooseSpecialist),
            playerId: Type.String(),
            specialistId: Type.Enum(SpecialistId),
            ...Placement,
            metadata: Type.Optional(ChooseSpecialistMetadata)
        })
    ])
)

export const ChooseSpecialistValidator = Compile(ChooseSpecialist)

export function isChooseSpecialist(action?: GameAction): action is ChooseSpecialist {
    return action?.type === ActionType.ChooseSpecialist
}

export class HydratedChooseSpecialist
    extends HydratableAction<typeof ChooseSpecialist>
    implements ChooseSpecialist
{
    declare type: ActionType.ChooseSpecialist
    declare playerId: string
    declare specialistId: SpecialistId
    declare cells?: CellId[]
    declare resource?: Resource
    declare metadata?: ChooseSpecialistMetadata

    constructor(data: ChooseSpecialist) {
        super(data, ChooseSpecialistValidator)
    }

    // A specialist must be paid and used in the turn it is taken, so taking it does both.
    apply(state: HydratedZimbabweGameState, _context?: MachineContext) {
        const block = chooseSpecialistBlock(state, this.playerId, this.specialistId)
        assert(block === undefined, block)
        const placement = { cells: this.cells, resource: this.resource }
        const problem = placementProblem(state, this.specialistId, placement)
        assert(problem === undefined, problem)
        const turn = turnOf(state, this.playerId)
        const from = victoryRequirement(state, this.playerId)
        state.specialists.push({ id: this.specialistId, playerId: this.playerId, cattle: 0 })
        const to = victoryRequirement(state, this.playerId)
        moveRequirementMarker(state, this.playerId)
        turn.cardChosen = true
        useSpecialist(state, this.playerId, this.specialistId, placement)
        this.metadata = { requirement: { from, to } }
    }

    static canChoose(state: HydratedZimbabweGameState, playerId: string): boolean {
        return SPECIALIST_IDS.some((id) => chooseSpecialistBlock(state, playerId, id) === undefined)
    }
}

export function useSpecialistBlock(
    state: HydratedZimbabweGameState,
    playerId: string,
    id: SpecialistId
): string | undefined {
    if (!hasTurn(state, playerId)) return 'It is not your turn'
    if (state.specialist(id)?.playerId !== playerId) return 'That specialist is not yours'
    return specialistBlock(state, playerId, id)
}

export type UseSpecialist = Type.Static<typeof UseSpecialist>
export const UseSpecialist = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.UseSpecialist),
            playerId: Type.String(),
            specialistId: Type.Enum(SpecialistId),
            ...Placement
        })
    ])
)

export const UseSpecialistValidator = Compile(UseSpecialist)

export function isUseSpecialist(action?: GameAction): action is UseSpecialist {
    return action?.type === ActionType.UseSpecialist
}

export class HydratedUseSpecialist
    extends HydratableAction<typeof UseSpecialist>
    implements UseSpecialist
{
    declare type: ActionType.UseSpecialist
    declare playerId: string
    declare specialistId: SpecialistId
    declare cells?: CellId[]
    declare resource?: Resource

    constructor(data: UseSpecialist) {
        super(data, UseSpecialistValidator)
    }

    apply(state: HydratedZimbabweGameState, _context?: MachineContext) {
        const block = useSpecialistBlock(state, this.playerId, this.specialistId)
        assert(block === undefined, block)
        const placement = { cells: this.cells, resource: this.resource }
        const problem = placementProblem(state, this.specialistId, placement)
        assert(problem === undefined, problem)
        useSpecialist(state, this.playerId, this.specialistId, placement)
    }

    static canUse(state: HydratedZimbabweGameState, playerId: string): boolean {
        return SPECIALIST_IDS.some((id) => useSpecialistBlock(state, playerId, id) === undefined)
    }

    static canUseToEffect(state: HydratedZimbabweGameState, playerId: string): boolean {
        return SPECIALIST_IDS.some(
            (id) =>
                useSpecialistBlock(state, playerId, id) === undefined &&
                !paidForNothing(state, playerId, id)
        )
    }
}

export enum PricingRight {
    // Dziva's player, before anything else in the turn: prices may go either way.
    Any = 'any',
    // Part of placing craftsmen: prices may only go up.
    Raise = 'raise'
}

export function pricingRight(
    state: HydratedZimbabweGameState,
    playerId: string
): PricingRight | undefined {
    if (!hasTurn(state, playerId)) return undefined
    const priced = pricedTechnologiesOf(state, playerId)
    if (priced.length === 0) return undefined
    const turn = state.cultureTurn()
    if (!turn.started && state.adores(playerId, GodId.Dziva)) return PricingRight.Any
    if (turn.mainAction !== undefined && turn.mainAction !== MainAction.Craftsmen) return undefined
    const raisable = priced.some((technology) => technology.price < 3)
    return raisable ? PricingRight.Raise : undefined
}

const PriceChange = Type.Object({ cardId: Type.String(), price: Price })

export type SetPricesMetadata = Type.Static<typeof SetPricesMetadata>
export const SetPricesMetadata = Type.Object({
    dziva: Type.Boolean(),
    changes: Type.Array(Type.Object({ cardId: Type.String(), from: Price, to: Price }))
})

export type SetPrices = Type.Static<typeof SetPrices>
export const SetPrices = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.SetPrices),
            playerId: Type.String(),
            prices: Type.Array(PriceChange, { minItems: 1 }),
            metadata: Type.Optional(SetPricesMetadata)
        })
    ])
)

export const SetPricesValidator = Compile(SetPrices)

export function isSetPrices(action?: GameAction): action is SetPrices {
    return action?.type === ActionType.SetPrices
}

export class HydratedSetPrices extends HydratableAction<typeof SetPrices> implements SetPrices {
    declare type: ActionType.SetPrices
    declare playerId: string
    declare prices: { cardId: TechnologyCardId; price: Price }[]
    declare metadata?: SetPricesMetadata

    constructor(data: SetPrices) {
        super(data, SetPricesValidator)
    }

    // Raising prices is part of placing craftsmen, with or without a craftsman placed.
    apply(state: HydratedZimbabweGameState, _context?: MachineContext) {
        const turn = turnOf(state, this.playerId)
        const right = pricingRight(state, this.playerId)
        assert(right !== undefined, 'You cannot change prices now')
        const priced = pricedTechnologiesOf(state, this.playerId)
        const changes = this.prices.map(({ cardId, price }) => {
            const technology = priced.find((candidate) => candidate.cardId === cardId)
            assertExists(technology, 'You hold no priced card of that technology')
            assert(technology.price !== price, `${technologyCard(cardId).type} keeps its price`)
            assert(right === PricingRight.Any || price > technology.price, 'Prices only go up')
            const change = { cardId, from: technology.price, to: price }
            technology.price = price
            return change
        })
        if (right === PricingRight.Raise) turn.mainAction = MainAction.Craftsmen
        turn.started = true
        this.metadata = { dziva: right === PricingRight.Any, changes }
    }
}
