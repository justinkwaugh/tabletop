import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import {
    newFieldTurn,
    type FieldTurn,
    type HydratedAntiquityGameState
} from '../model/gameState.js'
import { Good, countGoods, removeGoods } from '../components/goods.js'
import { ProducerKind } from '../model/countryside.js'
import {
    cityPaymentProblem,
    cityProblem,
    cleanProblem,
    cleaned,
    innPaymentProblem,
    innProblem,
    producerProblem,
    sendCart,
    sendCartAndBack,
    settleCity
} from '../model/fieldwork.js'
import { HexId } from '../model/hexes.js'
import { hasFreeSeed, placeProducer, seedPayment } from '../model/producers.js'
import { PlayerAction, actingPlayer, assertNoProblem } from './shared.js'

export type BuiltProducer = Type.Static<typeof BuiltProducer>
export const BuiltProducer = Type.Object({
    producerId: Type.String(),
    stock: Type.Array(HexId),
    freeSeed: Type.Boolean()
})

export type BuiltCity = Type.Static<typeof BuiltCity>
export const BuiltCity = Type.Object({ cityId: Type.String(), cities: Type.Integer() })

export type CleanedLand = Type.Static<typeof CleanedLand>
export const CleanedLand = Type.Object({ hexes: Type.Array(HexId) })

function fieldWorker(state: HydratedAntiquityGameState, playerId: string) {
    return actingPlayer(state, playerId, MachineState.WorkingCountryside)
}

function fieldTurn(state: HydratedAntiquityGameState): FieldTurn {
    state.fieldTurn ??= newFieldTurn()
    return state.fieldTurn
}

export type BuildProducer = Type.Static<typeof BuildProducer>
export const BuildProducer = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BuildProducer),
            kind: Type.Enum(ProducerKind),
            good: Type.Enum(Good),
            hex: HexId,
            second: Type.Optional(HexId),
            metadata: Type.Optional(BuiltProducer)
        })
    ])
)

const BuildProducerValidator = Compile(BuildProducer)

export function isBuildProducer(action?: GameAction): action is BuildProducer {
    return action?.type === ActionType.BuildProducer
}

export class HydratedBuildProducer
    extends HydratableAction<typeof BuildProducer>
    implements BuildProducer
{
    declare type: ActionType.BuildProducer
    declare playerId: string
    declare kind: ProducerKind
    declare good: Good
    declare hex: HexId
    declare second?: HexId
    declare metadata?: BuiltProducer

    constructor(data: BuildProducer) {
        super(data, BuildProducerValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = fieldWorker(state, this.playerId)
        const turn = fieldTurn(state)
        assertNoProblem(producerProblem(state, player, this))
        const freeSeed =
            this.kind === ProducerKind.Farm && hasFreeSeed(player.estate, turn.seedUsed)
        const payment = seedPayment(this.kind, this.good, freeSeed)
        if (freeSeed) turn.seedUsed = true
        removeGoods(player.estate.goods, countGoods(payment))
        sendCart(player)
        const land = state.countryside.survey()
        const { id, stock } = placeProducer(state.countryside, land, this.playerId, this)
        this.metadata = { producerId: id, stock: [...stock], freeSeed }
    }
}

export type BuildInn = Type.Static<typeof BuildInn>
export const BuildInn = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BuildInn),
            hex: HexId,
            payment: Type.Array(Type.Enum(Good))
        })
    ])
)

const BuildInnValidator = Compile(BuildInn)

export function isBuildInn(action?: GameAction): action is BuildInn {
    return action?.type === ActionType.BuildInn
}

export class HydratedBuildInn extends HydratableAction<typeof BuildInn> implements BuildInn {
    declare type: ActionType.BuildInn
    declare playerId: string
    declare hex: HexId
    declare payment: Good[]

    constructor(data: BuildInn) {
        super(data, BuildInnValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = fieldWorker(state, this.playerId)
        assertNoProblem(innPaymentProblem(player, this.payment))
        assertNoProblem(innProblem(state, player, this.hex))
        removeGoods(player.estate.goods, countGoods(this.payment))
        sendCartAndBack(player, fieldTurn(state))
        state.countryside.inns.push({ playerId: this.playerId, hex: this.hex })
        state.countryside.cover([this.hex])
    }
}

export type BuildCity = Type.Static<typeof BuildCity>
export const BuildCity = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BuildCity),
            center: HexId,
            payment: Type.Array(Type.Enum(Good)),
            metadata: Type.Optional(BuiltCity)
        })
    ])
)

const BuildCityValidator = Compile(BuildCity)

export function isBuildCity(action?: GameAction): action is BuildCity {
    return action?.type === ActionType.BuildCity
}

export class HydratedBuildCity extends HydratableAction<typeof BuildCity> implements BuildCity {
    declare type: ActionType.BuildCity
    declare playerId: string
    declare center: HexId
    declare payment: Good[]
    declare metadata?: BuiltCity

    constructor(data: BuildCity) {
        super(data, BuildCityValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = fieldWorker(state, this.playerId)
        assertNoProblem(cityPaymentProblem(player, this.payment))
        assertNoProblem(cityProblem(state, player, this.center))
        removeGoods(player.estate.goods, countGoods(this.payment))
        sendCartAndBack(player, fieldTurn(state))
        const cityId = settleCity(state, player, this.center)
        this.metadata = { cityId, cities: player.estate.cityIds.length }
    }
}

export type CleanLand = Type.Static<typeof CleanLand>
export const CleanLand = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.CleanLand),
            center: HexId,
            metadata: Type.Optional(CleanedLand)
        })
    ])
)

const CleanLandValidator = Compile(CleanLand)

export function isCleanLand(action?: GameAction): action is CleanLand {
    return action?.type === ActionType.CleanLand
}

export class HydratedCleanLand extends HydratableAction<typeof CleanLand> implements CleanLand {
    declare type: ActionType.CleanLand
    declare playerId: string
    declare center: HexId
    declare metadata?: CleanedLand

    constructor(data: CleanLand) {
        super(data, CleanLandValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = fieldWorker(state, this.playerId)
        assertNoProblem(cleanProblem(state, player, this.center))
        const hexes = cleaned(state.countryside.survey(), this.center)
        state.countryside.clean(hexes)
        fieldTurn(state).cleaned = true
        this.metadata = { hexes }
    }
}

export type EndFieldTurn = Type.Static<typeof EndFieldTurn>
export const EndFieldTurn = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.EndFieldTurn)
        })
    ])
)

const EndFieldTurnValidator = Compile(EndFieldTurn)

export function isEndFieldTurn(action?: GameAction): action is EndFieldTurn {
    return action?.type === ActionType.EndFieldTurn
}

export class HydratedEndFieldTurn
    extends HydratableAction<typeof EndFieldTurn>
    implements EndFieldTurn
{
    declare type: ActionType.EndFieldTurn
    declare playerId: string

    constructor(data: EndFieldTurn) {
        super(data, EndFieldTurnValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const { estate } = fieldWorker(state, this.playerId)
        for (const id of fieldTurn(state).resting) estate.building(id).manned = true
        state.setIdle(this.playerId)
    }
}
