import * as Type from 'typebox'

export enum GameVisibility {
    Public = 'public',
    Beta = 'beta',
    Alpha = 'alpha'
}

export enum TitleTag {
    Abstract = 'abstract',
    Card = 'card',
    CubeRail = 'cube-rail',
    Winsome = 'winsome',
    EighteenXX = '18xx',
    Wargame = 'wargame',
    General = 'general'
}

// Plain strings, so a backend still serving older code keeps loading a title with a newer tag.
export const TitleTags = Type.Array(Type.String({ minLength: 1 }), { minItems: 1 })

export const GameMetadata = Type.Object({
    name: Type.String(),
    bggId: Type.Optional(Type.Integer({ minimum: 1 })),
    hasScores: Type.Optional(Type.Boolean()),
    designer: Type.String(),
    publisher: Type.Optional(
        Type.Object({
            name: Type.String({ minLength: 1 }),
            url: Type.String({ pattern: '^https://' }),
            sellsGame: Type.Optional(Type.Boolean())
        })
    ),
    description: Type.String(),
    year: Type.String(),
    minPlayers: Type.Number(),
    maxPlayers: Type.Number(),
    defaultPlayerCount: Type.Number(),
    version: Type.String(),
    beta: Type.Boolean(),
    visibility: Type.Optional(Type.Enum(GameVisibility)),
    series: Type.Optional(Type.String({ minLength: 1 })),
    tags: Type.Optional(TitleTags)
})
export type GameMetadata = Type.Static<typeof GameMetadata>

export function tagsOfTitle(metadata: Pick<GameMetadata, 'tags'>): readonly string[] {
    return metadata.tags ?? [TitleTag.General]
}

export function descriptionParagraphs(metadata: Pick<GameMetadata, 'description'>): string[] {
    return metadata.description.split('\n').filter((line) => line.trim())
}
