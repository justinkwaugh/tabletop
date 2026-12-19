import * as Type from 'typebox'
import { DateType } from '../../util/typebox.js'
import { GameState } from '../model/gameState.js'
import { Hydratable } from '../../util/hydration.js'
import { MachineContext } from './machineContext.js'
import * as Value from 'typebox/value'
import { Policy, protect } from '../visibility/visibilitySchema.js'

export enum ActionSource {
    User = 'user',
    System = 'system'
}

export type PatchOperation = Type.Static<typeof PatchOperation>
export const PatchOperation = Type.Union([
    Type.Object({
        op: Type.Literal('add'),
        path: Type.String(),
        value: Type.Any()
    }),
    Type.Object({
        op: Type.Literal('remove'),
        path: Type.String()
    }),
    Type.Object({
        op: Type.Literal('replace'),
        path: Type.String(),
        value: Type.Any()
    }),
    Type.Object({
        op: Type.Literal('move'),
        path: Type.String(),
        from: Type.String()
    }),
    Type.Object({
        op: Type.Literal('copy'),
        path: Type.String(),
        from: Type.String()
    }),
    Type.Object({
        op: Type.Literal('test'),
        path: Type.String(),
        value: Type.Any()
    }),
    Type.Object({
        op: Type.Literal('_get'),
        path: Type.String(),
        value: Type.Any()
    })
])

export type Patch = Type.Static<typeof Patch>
export const Patch = Type.Array(PatchOperation)

export type GameAction = Type.Static<typeof GameAction>
export const GameAction = Type.Object({
    id: Type.String(),
    gameId: Type.String(),
    source: Type.Enum(ActionSource),
    type: Type.String(),
    playerId: Type.Optional(Type.String()),
    undoPatch: protect(Type.Optional(Patch), { policy: Policy.HostOnly }),
    forwardPatch: protect(Type.Optional(Patch), { policy: Policy.HostOnly }),
    index: Type.Optional(Type.Number()),
    simultaneousGroupId: Type.Optional(Type.String()),
    revealsInfo: Type.Optional(Type.Boolean()),
    skipOptimisticExecution: Type.Optional(Type.Literal(true)),
    outOfTurn: Type.Optional(Type.Literal(true)),
    sequenced: Type.Optional(Type.Literal(true)),
    /**
     * Marks an Instructed Action. The title's key names the declaration and the turn it played,
     * so Undo takes that turn back together (ADR 0007).
     */
    instructedBy: Type.Optional(Type.String({ minLength: 1 })),
    supersedesActionId: Type.Optional(Type.String()),
    createdAt: Type.Optional(DateType()),
    updatedAt: Type.Optional(DateType())
})

export function omitActionPatches<T extends GameAction>(action: T): T {
    const shallow = { ...action }
    delete shallow.undoPatch
    delete shallow.forwardPatch
    return shallow
}

export function withoutActionPatches<T extends GameAction>(action: T): T {
    return structuredClone(omitActionPatches(action))
}

export type PlayerAction = Type.Static<typeof PlayerAction>
export const PlayerAction = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            playerId: Type.String()
        })
    ])
)

// Evaluating the intersection drops the Action's own additionalProperties, so carry it over
export const ToAPIAction = (schema: Type.TSchema) =>
    Type.Evaluate(
        Type.Intersect([
            Type.Omit(schema, ['createdAt', 'updatedAt']),
            Type.Object({
                createdAt: Type.Optional(Type.String({ format: 'date-time' })),
                updatedAt: Type.Optional(Type.String({ format: 'date-time' }))
            })
        ]),
        'additionalProperties' in schema
            ? { additionalProperties: schema.additionalProperties }
            : {}
    )

export interface HydratedAction extends GameAction {
    apply(state: GameState, context?: MachineContext): void
    dehydrate(): GameAction
}

export abstract class HydratableAction<T extends Type.TSchema>
    extends Hydratable<T>
    implements HydratedAction
{
    declare id: string
    declare gameId: string
    declare source: ActionSource
    declare index: number
    declare type: string
    declare playerId?: string
    declare undoPatch?: Patch
    declare forwardPatch?: Patch
    declare simultaneousGroupId?: string
    declare revealsInfo?: boolean
    declare skipOptimisticExecution?: true
    declare outOfTurn?: true
    declare sequenced?: true
    declare instructedBy?: string
    declare supersedesActionId?: string
    declare createdAt?: Date
    declare updatedAt?: Date

    abstract apply(state: GameState, context?: MachineContext): void
}

export function createAction<T extends Type.TSchema>(
    schema: T,
    data?: Partial<Type.Static<T>>
): Type.Static<T> {
    // Create a new action with dummy values/defaults
    const newAction = Value.Create(schema)

    if (data) {
        Object.assign(newAction, data)
    }

    // Validate the action
    Value.Assert(schema, newAction)
    return newAction
}
