import * as Type from 'typebox'
import { KingdomId } from '../components/kingdoms.js'

// The record of a player's autopass in the settlement phase; its rules are in autopass.ts.

export enum AutopassStop {
    Outbid = 'outbid',
    // A rival ties them in a state they rule, or takes it.
    Monarchy = 'monarchy',
    LandSold = 'landSold',
    Barahshum = 'barahshum'
}

export const AUTOPASS_STOPS = [
    AutopassStop.Outbid,
    AutopassStop.Monarchy,
    AutopassStop.LandSold,
    AutopassStop.Barahshum
] as const

export const DEFAULT_AUTOPASS_STOPS = [AutopassStop.Outbid, AutopassStop.Monarchy]

export type AutopassStopReason = Type.Static<typeof AutopassStopReason>
export const AutopassStopReason = Type.Union([
    Type.Object({ code: Type.Literal(AutopassStop.Outbid), playerId: Type.String() }),
    Type.Object({
        code: Type.Literal(AutopassStop.Monarchy),
        kingdomId: Type.Enum(KingdomId),
        playerId: Type.String(),
        lost: Type.Boolean()
    }),
    Type.Object({ code: Type.Literal(AutopassStop.LandSold) }),
    Type.Object({ code: Type.Literal(AutopassStop.Barahshum) }),
    // Its player undid a pass it made, so they take that turn themselves.
    Type.Object({ code: Type.Literal('undone') })
])

// The position at the autopass's last look, its declaration or its last pass, which its stops
// compare against.
export type AutopassBaseline = Type.Static<typeof AutopassBaseline>
export const AutopassBaseline = Type.Object({
    primogeniture: Type.Boolean(),
    ruled: Type.Array(Type.Enum(KingdomId)),
    rivals: Type.Array(Type.Object({ kingdomId: Type.Enum(KingdomId), playerId: Type.String() })),
    sales: Type.Integer({ minimum: 0 }),
    barahshumDissolved: Type.Boolean()
})

export type Autopass = Type.Static<typeof Autopass>
export const Autopass = Type.Object({
    playerId: Type.String(),
    stops: Type.Array(Type.Enum(AutopassStop)),
    baseline: AutopassBaseline,
    stopped: Type.Optional(AutopassStopReason),
    // The start of the turn it stopped at, where its player is told why.
    stoppedAtTurn: Type.Optional(Type.Integer({ minimum: 0 }))
})
