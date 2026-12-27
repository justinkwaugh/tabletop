import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const PunctPreferences = Type.Object(
    {
        showCoordinates: Type.Boolean(),
        showLevels: Type.Boolean(),
        rotatedBoard: Type.Boolean(),
        turned: Type.Boolean(),
        showLastTurn: Type.Boolean()
    },
    { additionalProperties: false }
)

export const PunctPreferenceDefinition = {
    title: {
        schema: PunctPreferences,
        defaults: {
            showCoordinates: true,
            showLevels: false,
            rotatedBoard: false,
            turned: false,
            showLastTurn: true
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof PunctPreferences>
