import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    assert,
    assertExists,
    type MachineContext
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { Capability } from '../components/khyberKnives.js'
import { overheadPaid } from '../model/affairs.js'
import { EffectKind } from '../model/effects.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { sacrifices, withdrawable } from '../model/headlines.js'
import { paymentsOf, rightmostDue } from '../model/market.js'
import { MapUnit, Piece, PieceKind, sameMapUnit, samePiece } from '../model/pieces.js'
import { TaskKind } from '../model/tasks.js'
import { EffectsMetadata, PlayerAction, affairsOf } from './shared.js'
import { waitingTask } from './tasks.js'

// The choices that Headlines leave to players.

export type WithdrawUnitsMetadata = Type.Static<typeof WithdrawUnitsMetadata>
export const WithdrawUnitsMetadata = Type.Object({
    headline: Type.Integer(),
    effects: EffectsMetadata.properties.effects
})

export type WithdrawUnits = Type.Static<typeof WithdrawUnits>
export const WithdrawUnits = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.WithdrawUnits),
            playerId: Type.String(),
            units: Type.Array(MapUnit, { minItems: 1 }),
            metadata: Type.Optional(WithdrawUnitsMetadata)
        })
    ])
)

const WithdrawUnitsValidator = Compile(WithdrawUnits)

export function isWithdrawUnits(action?: GameAction): action is WithdrawUnits {
    return action?.type === ActionType.WithdrawUnits
}

export class HydratedWithdrawUnits
    extends HydratableAction<typeof WithdrawUnits>
    implements WithdrawUnits
{
    declare type: ActionType.WithdrawUnits
    declare playerId: string
    declare units: MapUnit[]
    declare metadata?: WithdrawUnitsMetadata

    constructor(data: WithdrawUnits) {
        super(data, WithdrawUnitsValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const task = waitingTask(state, this.playerId)
        assert(task.kind === TaskKind.Withdraw, 'You have no units to remove')
        assert(this.units.length === task.count, 'Choose as many units as have to go')
        const affairs = affairsOf(state, context)
        affairs.done(task)
        for (const { unit, count } of withdrawable(state, task)) {
            const chosen = this.units.filter((each) => sameMapUnit(each, unit)).length
            assert(chosen <= count, 'There are not that many units there')
            if (chosen > 0) affairs.removeUnit(unit, chosen)
        }
        const known = withdrawnCount(affairs.effects)
        assert(known === this.units.length, 'Those units do not have to go')
        this.metadata = { headline: task.cardId, effects: affairs.settle() }
    }
}

function withdrawnCount(effects: EffectsMetadata['effects']): number {
    return effects.reduce(
        (sum, effect) => sum + (effect.kind === EffectKind.Removed ? effect.count : 0),
        0
    )
}

export type Reinforce = Type.Static<typeof Reinforce>
export const Reinforce = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Reinforce),
            playerId: Type.String(),
            count: Type.Integer({ minimum: 0 }),
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const ReinforceValidator = Compile(Reinforce)

export function isReinforce(action?: GameAction): action is Reinforce {
    return action?.type === ActionType.Reinforce
}

// Persian Imperialism: the Wazir of Persia may place up to three armies there.
export class HydratedReinforce extends HydratableAction<typeof Reinforce> implements Reinforce {
    declare type: ActionType.Reinforce
    declare playerId: string
    declare count: number
    declare metadata?: EffectsMetadata

    constructor(data: Reinforce) {
        super(data, ReinforceValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const task = waitingTask(state, this.playerId)
        assert(task.kind === TaskKind.Reinforce, 'You have no armies to place')
        assert(this.count <= task.count, 'That is more armies than you may place')
        const affairs = affairsOf(state, context)
        affairs.done(task)
        const { playerId } = this
        const to = { kind: PieceKind.Army as const, region: task.region }
        state.tasks.unshift(
            ...Array.from({ length: this.count }, () => ({
                kind: TaskKind.PlaceBought as const,
                playerId,
                to
            }))
        )
        this.metadata = { effects: affairs.settle() }
    }
}

export type GiveUpPiece = Type.Static<typeof GiveUpPiece>
export const GiveUpPiece = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.GiveUpPiece),
            playerId: Type.String(),
            piece: Piece,
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const GiveUpPieceValidator = Compile(GiveUpPiece)

export function isGiveUpPiece(action?: GameAction): action is GiveUpPiece {
    return action?.type === ActionType.GiveUpPiece
}

// Europe Frustrated: a Patriot or a gift.
export class HydratedGiveUpPiece
    extends HydratableAction<typeof GiveUpPiece>
    implements GiveUpPiece
{
    declare type: ActionType.GiveUpPiece
    declare playerId: string
    declare piece: Piece
    declare metadata?: EffectsMetadata

    constructor(data: GiveUpPiece) {
        super(data, GiveUpPieceValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const task = waitingTask(state, this.playerId)
        assert(task.kind === TaskKind.GiveUp, 'You have nothing to give up')
        assert(
            sacrifices(state, this.playerId).some((option) => samePiece(option, this.piece)),
            'Give up a Patriot or a gift'
        )
        const affairs = affairsOf(state, context)
        affairs.done(task)
        affairs.giveUp(this.playerId, this.piece)
        this.metadata = { effects: affairs.settle().slice(1) }
    }
}

export type PayOverhead = Type.Static<typeof PayOverhead>
export const PayOverhead = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PayOverhead),
            playerId: Type.String(),
            // The capabilities paid for.
            kept: Type.Array(Type.Enum(Capability)),
            payeeId: Type.Optional(Type.Integer()),
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const PayOverheadValidator = Compile(PayOverhead)

export function isPayOverhead(action?: GameAction): action is PayOverhead {
    return action?.type === ActionType.PayOverhead
}

export class HydratedPayOverhead
    extends HydratableAction<typeof PayOverhead>
    implements PayOverhead
{
    declare type: ActionType.PayOverhead
    declare playerId: string
    declare kept: Capability[]
    declare payeeId?: number
    declare metadata?: EffectsMetadata

    constructor(data: PayOverhead) {
        super(data, PayOverheadValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const task = waitingTask(state, this.playerId)
        assert(task.kind === TaskKind.Overhead, 'You have no overheads to pay')
        const { capabilities } = state.getPlayerState(this.playerId)
        assertExists(capabilities, 'You have no capabilities')
        const kept = capabilities.filter(({ cardId }) => this.kept.includes(cardId))
        assert(
            kept.length === this.kept.length && kept.length === overheadPaid(state, this.playerId),
            'Pay for as many capabilities as you can'
        )
        const affairs = affairsOf(state, context)
        affairs.payOverhead(
            task,
            this.kept,
            paymentsOf(rightmostDue(state.market, this.kept.length), this.payeeId)
        )
        this.metadata = { effects: affairs.settle() }
    }
}
