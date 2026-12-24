import * as Type from 'typebox'
import { Empire } from '../components/empires.js'
import { Connection, Region } from '../components/regions.js'

export enum SpyPost {
    Card = 'card',
    Patriot = 'patriot',
    Prize = 'prize'
}

export type SpyPlace = Type.Static<typeof SpyPlace>
export const SpyPlace = Type.Object({
    cardId: Type.Integer(),
    post: Type.Enum(SpyPost)
})

// One spy of a player's, by the card it is on.
export type SpyRemoval = Type.Static<typeof SpyRemoval>
export const SpyRemoval = Type.Object({
    cardId: Type.Integer(),
    playerId: Type.String(),
    post: Type.Enum(SpyPost)
})

// The end of a tableau a card is added to.
export enum Side {
    Left = 'left',
    Right = 'right'
}

export enum PieceKind {
    Army = 'army',
    Road = 'road',
    Tribe = 'tribe',
    Spy = 'spy',
    Gift = 'gift',
    Card = 'card'
}

const ArmyPiece = Type.Object({
    kind: Type.Literal(PieceKind.Army),
    region: Type.Enum(Region)
})
const RoadPiece = Type.Object({
    kind: Type.Literal(PieceKind.Road),
    connection: Type.Enum(Connection)
})
const TribePiece = Type.Object({
    kind: Type.Literal(PieceKind.Tribe),
    region: Type.Enum(Region)
})
const SpyPiece = Type.Object({
    kind: Type.Literal(PieceKind.Spy),
    cardId: Type.Integer(),
    post: Type.Enum(SpyPost)
})

export type Unit = Type.Static<typeof Unit>
export const Unit = Type.Union([ArmyPiece, RoadPiece, TribePiece, SpyPiece])

// Something in play, by where it is. Whose it is follows from the choice being made: a cylinder is
// the empire's and a cube or card the player's.
export type Piece = Type.Static<typeof Piece>
export const Piece = Type.Union([
    ArmyPiece,
    RoadPiece,
    TribePiece,
    SpyPiece,
    Type.Object({ kind: Type.Literal(PieceKind.Gift), gift: Type.Integer() }),
    Type.Object({ kind: Type.Literal(PieceKind.Card), cardId: Type.Integer() })
])

// An army, road or tribe on the map, with whose it is.
export type MapUnit = Type.Static<typeof MapUnit>
export const MapUnit = Type.Union([
    Type.Object({
        kind: Type.Literal(PieceKind.Army),
        region: Type.Enum(Region),
        empire: Type.Enum(Empire)
    }),
    Type.Object({
        kind: Type.Literal(PieceKind.Road),
        connection: Type.Enum(Connection),
        empire: Type.Enum(Empire)
    }),
    Type.Object({
        kind: Type.Literal(PieceKind.Tribe),
        region: Type.Enum(Region),
        playerId: Type.String()
    })
])

export function sameMapUnit(a: MapUnit, b: MapUnit): boolean {
    switch (a.kind) {
        case PieceKind.Army:
            return a.kind === b.kind && a.region === b.region && a.empire === b.empire
        case PieceKind.Road:
            return a.kind === b.kind && a.connection === b.connection && a.empire === b.empire
        case PieceKind.Tribe:
            return a.kind === b.kind && a.region === b.region && a.playerId === b.playerId
    }
}

export function samePiece(a: Piece, b: Piece): boolean {
    switch (a.kind) {
        case PieceKind.Army:
        case PieceKind.Tribe:
            return a.kind === b.kind && a.region === b.region
        case PieceKind.Road:
            return a.kind === b.kind && a.connection === b.connection
        case PieceKind.Spy:
            return a.kind === b.kind && a.cardId === b.cardId && a.post === b.post
        case PieceKind.Gift:
            return a.kind === b.kind && a.gift === b.gift
        case PieceKind.Card:
            return a.kind === b.kind && a.cardId === b.cardId
    }
}
