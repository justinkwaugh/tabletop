import * as Type from 'typebox'
import { Empire } from '../components/empires.js'
import { Capability, Headline } from '../components/khyberKnives.js'
import { UnitKind } from '../components/modes.js'
import { Region } from '../components/regions.js'
import { Unit } from './pieces.js'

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
    PlaceBought = 'placeBought',
    Debt = 'debt',
    Investment = 'investment',
    Overthrow = 'overthrow',
    Rupee = 'rupee',
    Keep = 'keep',
    Recall = 'recall',
    Shed = 'shed',
    Trim = 'trim',
    Answer = 'answer',
    Avenge = 'avenge',
    Headline = 'headline',
    Lapse = 'lapse',
    NewsOver = 'newsOver',
    Withdraw = 'withdraw',
    Drop = 'drop',
    Reinforce = 'reinforce',
    GiveUp = 'giveUp',
    Overhead = 'overhead',
    Interrupt = 'interrupt',
    Aftermath = 'aftermath'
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
    // A unit bought for one place, which has to come from elsewhere if none is left in the supply.
    Type.Object({
        kind: Type.Literal(TaskKind.PlaceBought),
        playerId: Type.String(),
        to: Unit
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
    Type.Object({
        kind: Type.Literal(TaskKind.Rupee),
        playerId: Type.String(),
        // The capability that brings it, where it is not for two discards.
        capability: Type.Optional(Type.Enum(Capability))
    }),
    Type.Object({ kind: Type.Literal(TaskKind.Keep), playerId: Type.String() }),
    Type.Object({ kind: Type.Literal(TaskKind.Recall), playerId: Type.String() }),
    Type.Object({ kind: Type.Literal(TaskKind.Shed), playerId: Type.String() }),
    Type.Object({ kind: Type.Literal(TaskKind.Trim), playerId: Type.String() }),
    Type.Object({
        kind: Type.Literal(TaskKind.Answer),
        playerId: Type.String(),
        ask: Ask
    }),
    // A Badal token due for a loss, from another player if the bank has none.
    Type.Object({ kind: Type.Literal(TaskKind.Avenge), playerId: Type.String() }),
    // A Headline that slipped off the market, and the end of them: what follows is the turn's again.
    Type.Object({ kind: Type.Literal(TaskKind.Headline), cardId: Type.Enum(Headline) }),
    // A Topple that slipped off below a Headline that comes first.
    Type.Object({ kind: Type.Literal(TaskKind.Lapse), cardId: Type.Integer() }),
    Type.Object({ kind: Type.Literal(TaskKind.NewsOver), playerId: Type.String() }),
    // Units to take off the map: an empire's, or whatever is in or beside a region.
    Type.Object({
        kind: Type.Literal(TaskKind.Withdraw),
        playerId: Type.String(),
        cardId: Type.Enum(Headline),
        count: Type.Integer({ minimum: 1 }),
        empire: Type.Optional(Type.Enum(Empire)),
        region: Type.Optional(Type.Enum(Region))
    }),
    // Cards to discard from the hand.
    Type.Object({
        kind: Type.Literal(TaskKind.Drop),
        playerId: Type.String(),
        count: Type.Integer({ minimum: 1 })
    }),
    // Armies a player may place in a region, up to a number.
    Type.Object({
        kind: Type.Literal(TaskKind.Reinforce),
        playerId: Type.String(),
        region: Type.Enum(Region),
        count: Type.Integer({ minimum: 1 })
    }),
    // A Patriot or a gift to lose.
    Type.Object({ kind: Type.Literal(TaskKind.GiveUp), playerId: Type.String() }),
    // A rupee to pay for each capability kept.
    Type.Object({ kind: Type.Literal(TaskKind.Overhead), playerId: Type.String() }),
    // Another player's plan to stop or let pass.
    Type.Object({
        kind: Type.Literal(TaskKind.Interrupt),
        playerId: Type.String(),
        capability: Type.Enum(Capability)
    }),
    // What lasted until this Topple is over.
    Type.Object({ kind: Type.Literal(TaskKind.Aftermath) })
])

export type TaskOf<Kind extends TaskKind> = Extract<Task, { kind: Kind }>
