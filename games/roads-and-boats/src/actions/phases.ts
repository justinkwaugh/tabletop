import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, assert } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'
import { holdupOf } from '../model/conflicts.js'
import { crash, landingPlaces } from '../model/flight.js'
import { MachineState } from '../definition/states.js'
import {
    acceptOrder,
    announcesNext,
    answerPrayer,
    freeSlots,
    isPaused,
    nextToChoose,
    settingOf,
    takeSlot
} from '../model/order.js'
import { Phase } from '../model/phases.js'
import { endIdlePhases, skipPhase } from '../model/planning.js'
import { WonderChoice } from '../model/playerState.js'
import { Made, Wasted } from '../model/production.js'
import { isAloft } from '../model/transporter.js'
import { isPlanning, leavePhase } from '../model/turn.js'
import { PlayerAction, actingPlayer, actInPhase } from './shared.js'

export type EndPhaseDetails = Type.Static<typeof EndPhaseDetails>
export const EndPhaseDetails = Type.Object({
    made: Type.Array(Made),
    wasted: Type.Array(Wasted),
    crashed: Type.Optional(Type.Integer()),
    // The last phase that ended with this, if more than one did.
    through: Type.Optional(Type.Enum(Phase))
})

export type EndPhase = Type.Static<typeof EndPhase>
export const EndPhase = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.EndPhase),
            phase: Type.Enum(Phase),
            ...WonderChoice.properties,
            // Only in a plan, where no phase ends by itself: the last idle one that ends with this.
            through: Type.Optional(Type.Enum(Phase)),
            metadata: Type.Optional(EndPhaseDetails)
        })
    ])
)

const EndPhaseValidator = Compile(EndPhase)

export function isEndPhase(action?: GameAction): action is EndPhase {
    return action?.type === ActionType.EndPhase
}

// As far as it goes in a plan, and as far as it got once it has been played.
export function lastPhaseOf({ phase, through, metadata }: EndPhase): Phase {
    return (metadata ? metadata.through : through) ?? phase
}

export class HydratedEndPhase extends HydratableAction<typeof EndPhase> implements EndPhase {
    declare type: ActionType.EndPhase
    declare playerId: string
    declare phase: Phase
    declare skipWonder?: true
    declare letsOrderStand?: true
    declare through?: Phase
    declare metadata?: EndPhaseDetails

    constructor(data: EndPhase) {
        super(data, EndPhaseValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        const player = actInPhase(state, this.playerId, this.phase)
        const last = this.through ?? this.phase
        assert(last !== Phase.Wonder, 'The building phase is the last to end')
        const aloft = state.transportersOf(this.playerId).filter(isAloft)
        assert(
            aloft.length === 0 || landingPlaces(state).length === 0,
            'Your plane has to land first'
        )
        crash(state, aloft)
        assert(
            last === Phase.Building || !(this.skipWonder || this.letsOrderStand),
            'The wonder comes after the building phase'
        )
        assert(
            this.through === undefined || isPlanning(state, player),
            'Only a plan can end several phases at once'
        )
        const left = leavePhase(state, player)
        const through = endIdlePhases(state, player, last, this)
        this.metadata = {
            ...left,
            ...(aloft.length > 0 ? { crashed: aloft.length } : {}),
            ...(through ? { through } : {})
        }
    }
}

export type SkipPhase = Type.Static<typeof SkipPhase>
export const SkipPhase = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.SkipPhase),
            playerId: Type.String(),
            phase: Type.Enum(Phase),
            metadata: Type.Optional(EndPhaseDetails)
        })
    ])
)

const SkipPhaseValidator = Compile(SkipPhase)

export function isSkipPhase(action?: GameAction): action is SkipPhase {
    return action?.type === ActionType.SkipPhase
}

export class HydratedSkipPhase extends HydratableAction<typeof SkipPhase> implements SkipPhase {
    declare type: ActionType.SkipPhase
    declare playerId: string
    declare phase: Phase
    declare metadata?: EndPhaseDetails

    constructor(data: SkipPhase) {
        super(data, SkipPhaseValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        const player = state.getPlayerState(this.playerId)
        assert(player.phase === this.phase, 'That phase is over')
        this.metadata = skipPhase(state, player)
    }
}

function undeclaredPlayer(state: HydratedRoadsAndBoatsGameState, playerId: string) {
    const player = actingPlayer(state, playerId, MachineState.Working)
    assert(!state.solo, 'There is nobody to change the order with')
    assert(!player.acceptsOrder, 'You have let the order of play stand')
    assert(!isPaused(state, playerId), 'The order is about to be set already')
    return player
}

export type CallDetails = Type.Static<typeof CallDetails>
export const CallDetails = Type.Object({ phase: Type.Enum(Phase) })

export type CallForOrder = Type.Static<typeof CallForOrder>
export const CallForOrder = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.CallForOrder),
            metadata: Type.Optional(CallDetails)
        })
    ])
)

const CallForOrderValidator = Compile(CallForOrder)

export function isCallForOrder(action?: GameAction): action is CallForOrder {
    return action?.type === ActionType.CallForOrder
}

export class HydratedCallForOrder
    extends HydratableAction<typeof CallForOrder>
    implements CallForOrder
{
    declare type: ActionType.CallForOrder
    declare playerId: string
    declare metadata?: CallDetails

    constructor(data: CallForOrder) {
        super(data, CallForOrderValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        const player = undeclaredPlayer(state, this.playerId)
        state.calls.push({ callerId: this.playerId, phase: player.phase })
        this.metadata = { phase: player.phase }
    }
}

export type LetOrderStand = Type.Static<typeof LetOrderStand>
export const LetOrderStand = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.LetOrderStand),
            metadata: Type.Optional(CallDetails)
        })
    ])
)

const LetOrderStandValidator = Compile(LetOrderStand)

export function isLetOrderStand(action?: GameAction): action is LetOrderStand {
    return action?.type === ActionType.LetOrderStand
}

export class HydratedLetOrderStand
    extends HydratableAction<typeof LetOrderStand>
    implements LetOrderStand
{
    declare type: ActionType.LetOrderStand
    declare playerId: string
    declare metadata?: CallDetails

    constructor(data: LetOrderStand) {
        super(data, LetOrderStandValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        const player = undeclaredPlayer(state, this.playerId)
        acceptOrder(state, player)
        this.metadata = { phase: player.phase }
    }
}

export type WaitDetails = Type.Static<typeof WaitDetails>
export const WaitDetails = Type.Object({ forIds: Type.Array(Type.String()) })

export type Wait = Type.Static<typeof Wait>
export const Wait = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({ type: Type.Literal(ActionType.Wait), metadata: Type.Optional(WaitDetails) })
    ])
)

const WaitValidator = Compile(Wait)

export function isWait(action?: GameAction): action is Wait {
    return action?.type === ActionType.Wait
}

export class HydratedWait extends HydratableAction<typeof Wait> implements Wait {
    declare type: ActionType.Wait
    declare playerId: string
    declare metadata?: WaitDetails

    constructor(data: Wait) {
        super(data, WaitValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        const player = actInPhase(
            state,
            this.playerId,
            Phase.Production,
            Phase.Movement,
            Phase.Building
        )
        assert(!announcesNext(state, this.playerId), 'Say first whether your manager works there')
        const { playerIds, tiles: held } = holdupOf(state, this.playerId)
        assert(playerIds.length > 0, 'There is nobody to wait for')
        player.waitFor(playerIds, held)
        this.metadata = { forIds: playerIds }
    }
}

export type AnswerPrayer = Type.Static<typeof AnswerPrayer>
export const AnswerPrayer = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({ type: Type.Literal(ActionType.AnswerPrayer), stays: Type.Boolean() })
    ])
)

const AnswerPrayerValidator = Compile(AnswerPrayer)

export function isAnswerPrayer(action?: GameAction): action is AnswerPrayer {
    return action?.type === ActionType.AnswerPrayer
}

export class HydratedAnswerPrayer
    extends HydratableAction<typeof AnswerPrayer>
    implements AnswerPrayer
{
    declare type: ActionType.AnswerPrayer
    declare playerId: string
    declare stays: boolean

    constructor(data: AnswerPrayer) {
        super(data, AnswerPrayerValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.SettingOrder)
        answerPrayer(state, this.playerId, this.stays)
    }
}

export type OrderDetails = Type.Static<typeof OrderDetails>
export const OrderDetails = Type.Object({ order: Type.Array(Type.String()) })

export type ChooseSlot = Type.Static<typeof ChooseSlot>
export const ChooseSlot = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.ChooseSlot),
            slot: Type.Integer({ minimum: 0 }),
            metadata: Type.Optional(OrderDetails)
        })
    ])
)

const ChooseSlotValidator = Compile(ChooseSlot)

export function isChooseSlot(action?: GameAction): action is ChooseSlot {
    return action?.type === ActionType.ChooseSlot
}

export class HydratedChooseSlot extends HydratableAction<typeof ChooseSlot> implements ChooseSlot {
    declare type: ActionType.ChooseSlot
    declare playerId: string
    declare slot: number
    declare metadata?: OrderDetails

    constructor(data: ChooseSlot) {
        super(data, ChooseSlotValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.SettingOrder)
        takeSlot(state, this.playerId, this.slot)
        const [last] = freeSlots(state)
        const lastId = nextToChoose(state)
        if (freeSlots(state).length === 1 && lastId !== undefined) takeSlot(state, lastId, last)
        const order = settingOf(state).slots.flatMap((playerId) => playerId ?? [])
        if (order.length === state.players.length) this.metadata = { order }
    }
}
