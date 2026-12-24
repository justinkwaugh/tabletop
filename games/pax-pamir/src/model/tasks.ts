import * as Type from 'typebox'
import { UnitKind } from '../components/modes.js'
import { Region } from '../components/regions.js'

export enum AskKind {
    Card = 'card',
    Toll = 'toll',
    Intel = 'intel'
}

// What a player may ask of another on their own turn: to sell a card, to take less than a rupee a
// tribe for a card played among their tribes, or to share what a spy knows in a campaign.
export type Ask = Type.Static<typeof Ask>
export const Ask = Type.Union([
    Type.Object({
        kind: Type.Literal(AskKind.Card),
        playerId: Type.String(),
        cardId: Type.Integer(),
        rupees: Type.Integer({ minimum: 0 })
    }),
    Type.Object({
        kind: Type.Literal(AskKind.Toll),
        playerId: Type.String(),
        region: Type.Enum(Region),
        rupees: Type.Integer({ minimum: 0 })
    }),
    Type.Object({
        kind: Type.Literal(AskKind.Intel),
        playerId: Type.String(),
        region: Type.Enum(Region)
    })
])

export enum TaskKind {
    Place = 'place',
    PlaceGift = 'placeGift',
    Debt = 'debt',
    Investment = 'investment',
    Overthrow = 'overthrow',
    Rupee = 'rupee',
    Keep = 'keep',
    Recall = 'recall',
    Shed = 'shed',
    Trim = 'trim',
    Answer = 'answer'
}

// What is left to settle before the turn goes on, the first one first. A task with a choice in it
// waits for its player; the others settle themselves.
export type Task = Type.Static<typeof Task>
export const Task = Type.Union([
    Type.Object({
        kind: Type.Literal(TaskKind.Place),
        playerId: Type.String(),
        unit: Type.Enum(UnitKind),
        count: Type.Integer({ minimum: 1 }),
        // The card whose region takes the units, or that spies stand on.
        cardId: Type.Integer()
    }),
    Type.Object({
        kind: Type.Literal(TaskKind.PlaceGift),
        playerId: Type.String(),
        gift: Type.Integer()
    }),
    Type.Object({
        kind: Type.Literal(TaskKind.Debt),
        playerId: Type.String(),
        cardId: Type.Integer(),
        rupees: Type.Integer({ minimum: 1 })
    }),
    Type.Object({
        kind: Type.Literal(TaskKind.Investment),
        cardId: Type.Integer()
    }),
    Type.Object({
        kind: Type.Literal(TaskKind.Overthrow),
        playerId: Type.String(),
        region: Type.Enum(Region)
    }),
    Type.Object({ kind: Type.Literal(TaskKind.Rupee), playerId: Type.String() }),
    Type.Object({ kind: Type.Literal(TaskKind.Keep), playerId: Type.String() }),
    Type.Object({ kind: Type.Literal(TaskKind.Recall), playerId: Type.String() }),
    Type.Object({ kind: Type.Literal(TaskKind.Shed), playerId: Type.String() }),
    Type.Object({ kind: Type.Literal(TaskKind.Trim), playerId: Type.String() }),
    Type.Object({
        kind: Type.Literal(TaskKind.Answer),
        playerId: Type.String(),
        ask: Ask
    })
])

export type TaskOf<Kind extends TaskKind> = Extract<Task, { kind: Kind }>
