import * as Type from 'typebox'
import { Empire } from '../components/empires.js'
import { Mode, UnitKind } from '../components/modes.js'
import { Region } from '../components/regions.js'
import { Piece } from './pieces.js'

export enum EffectKind {
    Rupees = 'rupees',
    MarketRupees = 'marketRupees',
    Regime = 'regime',
    Loyalty = 'loyalty',
    CardLost = 'cardLost',
    CardTakenBack = 'cardTakenBack',
    PieceLost = 'pieceLost',
    Placed = 'placed',
    Coup = 'coup',
    Excused = 'excused'
}

export enum RupeeReason {
    Toll = 'toll',
    Leveraged = 'leveraged',
    Debt = 'debt',
    Investment = 'investment',
    Bargain = 'bargain'
}

export enum LossReason {
    Loyalty = 'loyalty',
    Overthrow = 'overthrow',
    Debt = 'debt'
}

// What followed from an action by itself, in order, for the history and the table's animation.
export type Effect = Type.Static<typeof Effect>
export const Effect = Type.Union([
    Type.Object({
        kind: Type.Literal(EffectKind.Rupees),
        playerId: Type.String(),
        amount: Type.Integer(),
        reason: Type.Enum(RupeeReason)
    }),
    Type.Object({
        kind: Type.Literal(EffectKind.MarketRupees),
        cardId: Type.Integer(),
        amount: Type.Integer()
    }),
    Type.Object({ kind: Type.Literal(EffectKind.Regime), regime: Type.Enum(Mode) }),
    Type.Object({
        kind: Type.Literal(EffectKind.Loyalty),
        playerId: Type.String(),
        empire: Type.Enum(Empire)
    }),
    Type.Object({
        kind: Type.Literal(EffectKind.CardLost),
        playerId: Type.String(),
        cardId: Type.Integer(),
        reason: Type.Enum(LossReason)
    }),
    Type.Object({
        kind: Type.Literal(EffectKind.CardTakenBack),
        playerId: Type.String(),
        cardId: Type.Integer()
    }),
    Type.Object({
        kind: Type.Literal(EffectKind.PieceLost),
        playerId: Type.String(),
        piece: Piece,
        reason: Type.Enum(LossReason)
    }),
    Type.Object({
        kind: Type.Literal(EffectKind.Placed),
        playerId: Type.String(),
        unit: Type.Enum(UnitKind),
        count: Type.Integer(),
        region: Type.Enum(Region),
        cardId: Type.Integer(),
        empire: Type.Enum(Empire)
    }),
    Type.Object({
        kind: Type.Literal(EffectKind.Coup),
        playerId: Type.String(),
        victimId: Type.String(),
        region: Type.Enum(Region),
        count: Type.Integer()
    }),
    Type.Object({
        kind: Type.Literal(EffectKind.Excused),
        playerId: Type.String(),
        rupees: Type.Integer()
    })
])

export const Effects = Type.Array(Effect)
