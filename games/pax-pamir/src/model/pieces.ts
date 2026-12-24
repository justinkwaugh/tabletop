import * as Type from 'typebox'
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

export enum PieceKind {
    Army = 'army',
    Road = 'road',
    Tribe = 'tribe',
    Spy = 'spy',
    Gift = 'gift',
    Card = 'card'
}

// Something in play, by where it is. Whose it is follows from the choice being made: a cylinder is
// the empire's and a cube or card the player's.
export type Piece = Type.Static<typeof Piece>
export const Piece = Type.Union([
    Type.Object({ kind: Type.Literal(PieceKind.Army), region: Type.Enum(Region) }),
    Type.Object({ kind: Type.Literal(PieceKind.Road), connection: Type.Enum(Connection) }),
    Type.Object({ kind: Type.Literal(PieceKind.Tribe), region: Type.Enum(Region) }),
    Type.Object({
        kind: Type.Literal(PieceKind.Spy),
        cardId: Type.Integer(),
        post: Type.Enum(SpyPost)
    }),
    Type.Object({ kind: Type.Literal(PieceKind.Gift), gift: Type.Integer() }),
    Type.Object({ kind: Type.Literal(PieceKind.Card), cardId: Type.Integer() })
])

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
