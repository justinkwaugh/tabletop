import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const PontePreferences = Type.Object(
    {
        showCoordinates: Type.Boolean(),
        // The board seen straight down rather than from the near side of the table.
        flat: Type.Boolean(),
        // The board turned a quarter, each player's side to the left and right.
        quarterTurn: Type.Boolean(),
        // The board seen from the other player's side.
        farSide: Type.Boolean()
    },
    { additionalProperties: false }
)

export const PontePreferenceDefinition = {
    title: {
        schema: PontePreferences,
        defaults: {
            showCoordinates: true,
            flat: false,
            quarterTurn: false,
            farSide: false
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof PontePreferences>
