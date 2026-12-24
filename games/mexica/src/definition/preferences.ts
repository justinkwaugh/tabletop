import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const MexicaPreferences = Type.Object(
    {
        flatBoard: Type.Boolean(),
        rotatedBoard: Type.Boolean(),
        farSide: Type.Boolean(),
        moveCosts: Type.Boolean()
    },
    { additionalProperties: false }
)

export const MexicaPreferenceDefinition = {
    title: {
        schema: MexicaPreferences,
        defaults: {
            flatBoard: false,
            rotatedBoard: false,
            farSide: false,
            moveCosts: false
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof MexicaPreferences>
