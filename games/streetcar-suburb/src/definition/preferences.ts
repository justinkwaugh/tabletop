import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const BoardStyle = Type.Union([Type.Literal('town'), Type.Literal('abstract')])
export type BoardStyle = Type.Static<typeof BoardStyle>

export const StreetcarPreferences = Type.Object(
    {
        showCoordinates: Type.Boolean(),
        // The board seen straight down rather than from the near side of the table.
        topDownView: Type.Boolean(),
        // Streets, houses and apartment blocks, or the designer's discs and cubes.
        boardStyle: BoardStyle,
        // The lines behind a building shown faintly through it.
        linesThroughBuildings: Type.Boolean(),
        // Among discs and cubes, three cubes in a pyramid rather than one on another.
        pyramids: Type.Boolean(),
        // Among discs and cubes seen from above, each building's height written on its top.
        numbersOnBuildings: Type.Boolean()
    },
    { additionalProperties: false }
)

export const StreetcarPreferenceDefinition = {
    title: {
        schema: StreetcarPreferences,
        defaults: {
            showCoordinates: false,
            topDownView: false,
            boardStyle: 'abstract',
            linesThroughBuildings: false,
            pyramids: false,
            numbersOnBuildings: true
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof StreetcarPreferences>
