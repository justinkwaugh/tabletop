import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const TakPreferences = Type.Object(
    {
        flatBoard: Type.Boolean(),
        showCoordinates: Type.Boolean(),
        turned: Type.Boolean(),
        quarterTurn: Type.Boolean(),
        shrinkStacks: Type.Boolean(),
        squarePieces: Type.Boolean(),
        takWarning: Type.Boolean()
    },
    { additionalProperties: false }
)

export const TakPreferenceDefinition = {
    title: {
        schema: TakPreferences,
        defaults: {
            flatBoard: false,
            showCoordinates: true,
            turned: false,
            quarterTurn: false,
            shrinkStacks: false,
            squarePieces: false,
            takWarning: false
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof TakPreferences>
