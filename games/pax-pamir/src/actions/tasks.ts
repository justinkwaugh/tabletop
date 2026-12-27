import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    assert,
    assertExists,
    remove,
    type MachineContext
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { cardDefinition } from '../components/cards.js'
import { Capability } from '../components/khyberKnives.js'
import { UnitKind } from '../components/modes.js'
import { Connection, connectionsOf } from '../components/regions.js'
import {
    Destination,
    cardsByMode,
    debtOptions,
    overthrowOptions,
    rupeeSources,
    isWhereItGoes,
    sourcesFor,
    standUnit
} from '../model/affairs.js'
import { badalHolders } from '../model/badal.js'
import { slotOf } from '../model/market.js'
import { Piece, PieceKind, Unit, samePiece } from '../model/pieces.js'
import { TaskKind, type Task, type TaskOf } from '../model/tasks.js'
import { EffectsMetadata, PlayerAction, affairsOf } from './shared.js'

export function waitingTask(state: HydratedPaxGameState, playerId: string): Task {
    const [task] = state.tasks
    assertExists(task, 'There is nothing to settle')
    assert('playerId' in task && task.playerId === playerId, 'That is not yours to settle')
    return task
}

export type Placing =
    TaskOf<TaskKind.Place> | TaskOf<TaskKind.PlaceGift> | TaskOf<TaskKind.PlaceBought>

export function isPlacing(task: Task | undefined): task is Placing {
    switch (task?.kind) {
        case TaskKind.Place:
        case TaskKind.PlaceGift:
        case TaskKind.PlaceBought:
            return true
        default:
            return false
    }
}

export type PlaceUnitMetadata = Type.Static<typeof PlaceUnitMetadata>
export const PlaceUnitMetadata = Type.Object({
    placed: Type.Optional(Type.Object({ unit: Type.Enum(UnitKind), cardId: Type.Integer() })),
    // Where a bought unit stands.
    to: Type.Optional(Unit),
    effects: EffectsMetadata.properties.effects
})

export type PlaceUnit = Type.Static<typeof PlaceUnit>
export const PlaceUnit = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceUnit),
            playerId: Type.String(),
            // Where a road goes.
            connection: Type.Optional(Type.Enum(Connection)),
            // The unit moved here when none is left in the supply.
            moved: Type.Optional(Piece),
            metadata: Type.Optional(PlaceUnitMetadata)
        })
    ])
)

const PlaceUnitValidator = Compile(PlaceUnit)

export function isPlaceUnit(action?: GameAction): action is PlaceUnit {
    return action?.type === ActionType.PlaceUnit
}

// With none left in the supply a player may leave every unit where it is, by "moving" one to where it
// stands already. That settles all the card has left to place.
export function leavesUnits(
    { moved, connection }: Pick<PlaceUnit, 'moved' | 'connection'>,
    placed: Pick<TaskOf<TaskKind.Place>, 'unit' | 'cardId'>
): boolean {
    if (!moved || !isWhereItGoes(moved, placed)) return false
    return moved.kind !== PieceKind.Road || moved.connection === connection
}

export class HydratedPlaceUnit extends HydratableAction<typeof PlaceUnit> implements PlaceUnit {
    declare type: ActionType.PlaceUnit
    declare playerId: string
    declare connection?: Connection
    declare moved?: Piece
    declare metadata?: PlaceUnitMetadata

    constructor(data: PlaceUnit) {
        super(data, PlaceUnitValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const task = waitingTask(state, this.playerId)
        assert(isPlacing(task), 'You have nothing to place')
        const affairs = affairsOf(state, context)
        const sources = sourcesFor(state, task)
        const { moved } = this
        const player = state.getPlayerState(this.playerId)
        if (sources.length > 0) {
            assertExists(moved, 'Choose the unit to move here')
            assert(
                sources.some((option) => samePiece(option, moved)),
                'That unit cannot be moved here'
            )
        } else {
            assert(moved === undefined, 'There are units left in the supply')
        }
        if (task.kind === TaskKind.Place && task.unit === UnitKind.Road) {
            assertExists(this.connection, 'Choose the road')
            assert(
                connectionsOf(cardDefinition(task.cardId).region).includes(this.connection),
                'The road has to lead from the region on the card'
            )
        }
        this.metadata = {
            placed:
                task.kind === TaskKind.Place ? { unit: task.unit, cardId: task.cardId } : undefined,
            ...(task.kind === TaskKind.PlaceBought ? { to: task.to } : {}),
            effects: affairs.effects
        }
        if (task.kind === TaskKind.Place && leavesUnits(this, task)) {
            affairs.done(task)
            affairs.settle()
            return
        }
        if (moved) affairs.takeOff(this.playerId, player.empire(), moved)
        if (task.kind === TaskKind.PlaceGift) {
            player.gifts.push(task.gift)
            affairs.done(task)
            affairs.settle()
            return
        }
        if (task.kind === TaskKind.PlaceBought) {
            standUnit(state, this.playerId, task.to)
            affairs.done(task)
            affairs.settle()
            return
        }
        if (task.unit === UnitKind.Road) {
            assertExists(this.connection, 'Choose the road')
            state.addRoads(this.connection, player.empire(), 1)
        } else {
            affairs.put(task, 1)
        }
        if (task.count === 1) affairs.done(task)
        else task.count -= 1
        affairs.settle()
    }
}

export type PayDebt = Type.Static<typeof PayDebt>
export const PayDebt = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PayDebt),
            playerId: Type.String(),
            piece: Piece,
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const PayDebtValidator = Compile(PayDebt)

export function isPayDebt(action?: GameAction): action is PayDebt {
    return action?.type === ActionType.PayDebt
}

export class HydratedPayDebt extends HydratableAction<typeof PayDebt> implements PayDebt {
    declare type: ActionType.PayDebt
    declare playerId: string
    declare piece: Piece
    declare metadata?: EffectsMetadata

    constructor(data: PayDebt) {
        super(data, PayDebtValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const task = waitingTask(state, this.playerId)
        assert(task.kind === TaskKind.Debt, 'You owe nothing')
        assert(
            debtOptions(state, this.playerId).some((option) => samePiece(option, this.piece)),
            'You do not have that to give up'
        )
        const affairs = affairsOf(state, context)
        affairs.forfeit(task, this.piece)
        this.metadata = { effects: affairs.settle().slice(1) }
    }
}

export type LoseMinister = Type.Static<typeof LoseMinister>
export const LoseMinister = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.LoseMinister),
            playerId: Type.String(),
            cardId: Type.Integer(),
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const LoseMinisterValidator = Compile(LoseMinister)

export function isLoseMinister(action?: GameAction): action is LoseMinister {
    return action?.type === ActionType.LoseMinister
}

// Rule E13.3: the last tribe of a region takes one of its owner's political cards there with it.
export class HydratedLoseMinister
    extends HydratableAction<typeof LoseMinister>
    implements LoseMinister
{
    declare type: ActionType.LoseMinister
    declare playerId: string
    declare cardId: number
    declare metadata?: EffectsMetadata

    constructor(data: LoseMinister) {
        super(data, LoseMinisterValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const task = waitingTask(state, this.playerId)
        assert(task.kind === TaskKind.Overthrow, 'You have not been overthrown')
        assert(
            overthrowOptions(state, task).includes(this.cardId),
            'Choose a political card of that region'
        )
        const affairs = affairsOf(state, context)
        affairs.done(task)
        affairs.removeFromTableau(
            state.getPlayerState(this.playerId),
            this.cardId,
            Destination.Discards
        )
        this.metadata = { effects: affairs.settle() }
    }
}

export type TakeRupeeMetadata = Type.Static<typeof TakeRupeeMetadata>
export const TakeRupeeMetadata = Type.Object({
    // The capability that brought it.
    capability: Type.Optional(Type.Enum(Capability)),
    effects: EffectsMetadata.properties.effects
})

export type TakeRupee = Type.Static<typeof TakeRupee>
export const TakeRupee = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.TakeRupee),
            playerId: Type.String(),
            fromCardId: Type.Optional(Type.Integer()),
            fromPlayerId: Type.Optional(Type.String()),
            metadata: Type.Optional(TakeRupeeMetadata)
        })
    ])
)

const TakeRupeeValidator = Compile(TakeRupee)

export function isTakeRupee(action?: GameAction): action is TakeRupee {
    return action?.type === ActionType.TakeRupee
}

export class HydratedTakeRupee extends HydratableAction<typeof TakeRupee> implements TakeRupee {
    declare type: ActionType.TakeRupee
    declare playerId: string
    declare fromCardId?: number
    declare fromPlayerId?: string
    declare metadata?: TakeRupeeMetadata

    constructor(data: TakeRupee) {
        super(data, TakeRupeeValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const task = waitingTask(state, this.playerId)
        assert(task.kind === TaskKind.Rupee, 'You have no rupee to take')
        const { cardIds, playerIds } = rupeeSources(state, this.playerId)
        const { fromCardId, fromPlayerId } = this
        if (fromCardId !== undefined) {
            assert(cardIds.includes(fromCardId), 'There is no rupee on that card')
            const slot = slotOf(state.market, fromCardId)
            assertExists(slot, 'That card is not in the market')
            slot.card.rupees -= 1
        } else {
            assertExists(fromPlayerId, 'Choose where the rupee comes from')
            assert(playerIds.includes(fromPlayerId), 'That player has no rupee')
            state.getPlayerState(fromPlayerId).rupees -= 1
        }
        state.getPlayerState(this.playerId).rupees += 1
        const affairs = affairsOf(state, context)
        affairs.done(task)
        this.metadata = {
            ...(task.capability !== undefined ? { capability: task.capability } : {}),
            effects: affairs.settle()
        }
    }
}

export type KeepCards = Type.Static<typeof KeepCards>
export const KeepCards = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.KeepCards),
            playerId: Type.String(),
            // One card of each mode the player has.
            cardIds: Type.Array(Type.Integer()),
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const KeepCardsValidator = Compile(KeepCards)

export function isKeepCards(action?: GameAction): action is KeepCards {
    return action?.type === ActionType.KeepCards
}

// Rule H4.3: after a failed Topple a tableau keeps one card of each mode.
export class HydratedKeepCards extends HydratableAction<typeof KeepCards> implements KeepCards {
    declare type: ActionType.KeepCards
    declare playerId: string
    declare cardIds: number[]
    declare metadata?: EffectsMetadata

    constructor(data: KeepCards) {
        super(data, KeepCardsValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const task = waitingTask(state, this.playerId)
        assert(task.kind === TaskKind.Keep, 'You have no tableau to cull')
        const player = state.getPlayerState(this.playerId)
        for (const [, cards] of cardsByMode(player)) {
            const kept = cards.filter((cardId) => this.cardIds.includes(cardId))
            assert(kept.length === Math.min(1, cards.length), 'Keep one card of each mode')
        }
        const affairs = affairsOf(state, context)
        affairs.done(task)
        affairs.takeBack(
            player,
            player.tableau
                .map(({ cardId }) => cardId)
                .filter((cardId) => !this.cardIds.includes(cardId))
        )
        this.metadata = { effects: affairs.settle() }
    }
}

export type ShedHand = Type.Static<typeof ShedHand>
export const ShedHand = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.ShedHand),
            playerId: Type.String(),
            cardIds: Type.Array(Type.Integer()),
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const ShedHandValidator = Compile(ShedHand)

export function isShedHand(action?: GameAction): action is ShedHand {
    return action?.type === ActionType.ShedHand
}

export class HydratedShedHand extends HydratableAction<typeof ShedHand> implements ShedHand {
    declare type: ActionType.ShedHand
    declare playerId: string
    declare cardIds: number[]
    declare metadata?: EffectsMetadata

    constructor(data: ShedHand) {
        super(data, ShedHandValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const task = waitingTask(state, this.playerId)
        assert(
            task.kind === TaskKind.Shed || task.kind === TaskKind.Drop,
            'You cannot discard freely now'
        )
        assert(
            task.kind === TaskKind.Shed || this.cardIds.length === task.count,
            'Discard half your cards'
        )
        const player = state.getPlayerState(this.playerId)
        for (const cardId of this.cardIds) {
            assert(player.hand.includes(cardId), 'That card is not in your hand')
            remove(player.hand, cardId)
            state.discards.push(cardId)
        }
        const affairs = affairsOf(state, context)
        affairs.done(task)
        this.metadata = { effects: affairs.settle() }
    }
}

export type TrimTableau = Type.Static<typeof TrimTableau>
export const TrimTableau = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.TrimTableau),
            playerId: Type.String(),
            cardId: Type.Integer(),
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const TrimTableauValidator = Compile(TrimTableau)

export function isTrimTableau(action?: GameAction): action is TrimTableau {
    return action?.type === ActionType.TrimTableau
}

// Rule F2: cards over the tableau size are discarded one by one, as each may change the size.
export class HydratedTrimTableau
    extends HydratableAction<typeof TrimTableau>
    implements TrimTableau
{
    declare type: ActionType.TrimTableau
    declare playerId: string
    declare cardId: number
    declare metadata?: EffectsMetadata

    constructor(data: TrimTableau) {
        super(data, TrimTableauValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const task = waitingTask(state, this.playerId)
        assert(task.kind === TaskKind.Trim, 'Your tableau is within its size')
        const affairs = affairsOf(state, context)
        affairs.removeFromTableau(
            state.getPlayerState(this.playerId),
            this.cardId,
            Destination.Discards
        )
        this.metadata = { effects: affairs.settle() }
    }
}

export type TakeBadal = Type.Static<typeof TakeBadal>
export const TakeBadal = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.TakeBadal),
            playerId: Type.String(),
            // Whose token it is; nobody's when the player goes without.
            fromPlayerId: Type.Optional(Type.String()),
            metadata: Type.Optional(EffectsMetadata)
        })
    ])
)

const TakeBadalValidator = Compile(TakeBadal)

export function isTakeBadal(action?: GameAction): action is TakeBadal {
    return action?.type === ActionType.TakeBadal
}

// Rule I2.2: with none left in the bank, a victim may take a Badal token from any player.
export class HydratedTakeBadal extends HydratableAction<typeof TakeBadal> implements TakeBadal {
    declare type: ActionType.TakeBadal
    declare playerId: string
    declare fromPlayerId?: string
    declare metadata?: EffectsMetadata

    constructor(data: TakeBadal) {
        super(data, TakeBadalValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const task = waitingTask(state, this.playerId)
        assert(task.kind === TaskKind.Avenge, 'You have no Badal token to take')
        const affairs = affairsOf(state, context)
        affairs.done(task)
        if (this.fromPlayerId !== undefined) {
            const holder = badalHolders(state, this.playerId).find(
                ({ playerId }) => playerId === this.fromPlayerId
            )
            assertExists(holder?.badal, 'That player has no Badal token')
            holder.badal -= 1
            const player = state.getPlayerState(this.playerId)
            player.badal = (player.badal ?? 0) + 1
        }
        this.metadata = { effects: affairs.settle() }
    }
}
