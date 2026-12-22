import * as Type from 'typebox'

// What a hand is played as: by the Queens of Clubs, or as a player's reservation made it.
export enum GameKind {
    Normal = 'normal',
    Hochzeit = 'hochzeit',
    Armut = 'armut',
    // Not a game: the hand is dealt again.
    NeuGeben = 'neuGeben',
    Queens = 'queens',
    Jacks = 'jacks',
    Clubs = 'clubs',
    Spades = 'spades',
    Hearts = 'hearts',
    Diamonds = 'diamonds',
    Fleischlos = 'fleischlos'
}

export type Reservation = Exclude<GameKind, GameKind.Normal>
export type Solo = Exclude<Reservation, GameKind.Hochzeit | GameKind.Armut | GameKind.NeuGeben>

// TSR 2.3.3
export const Solos: readonly Solo[] = [
    GameKind.Queens,
    GameKind.Jacks,
    GameKind.Clubs,
    GameKind.Spades,
    GameKind.Hearts,
    GameKind.Diamonds,
    GameKind.Fleischlos
]

export const ReservationSchema = Type.Union([
    Type.Literal(GameKind.Hochzeit),
    Type.Literal(GameKind.Armut),
    Type.Literal(GameKind.NeuGeben),
    Type.Literal(GameKind.Queens),
    Type.Literal(GameKind.Jacks),
    Type.Literal(GameKind.Clubs),
    Type.Literal(GameKind.Spades),
    Type.Literal(GameKind.Hearts),
    Type.Literal(GameKind.Diamonds),
    Type.Literal(GameKind.Fleischlos)
])

export function isSolo(kind: GameKind): kind is Solo {
    return Solos.some((solo) => solo === kind)
}

export type Contract = Type.Static<typeof Contract>
export const Contract = Type.Object({
    kind: Type.Enum(GameKind),
    // Whose reservation it is; nobody's in a normal game.
    playerId: Type.Optional(Type.String()),
    // Who took an Armut.
    partnerId: Type.Optional(Type.String()),
    // A solo its player owed (TSR 4.2), and whether the hands left made them play it.
    compulsory: Type.Optional(Type.Boolean()),
    forced: Type.Optional(Type.Boolean())
})

export const NormalGame: Contract = { kind: GameKind.Normal }
