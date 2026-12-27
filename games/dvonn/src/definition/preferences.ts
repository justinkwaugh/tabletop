import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const DvonnPreferences = Type.Object(
    {
        graphBoard: Type.Boolean(),
        showCoordinates: Type.Boolean(),
        turned: Type.Boolean(),
        shrinkStacks: Type.Boolean(),
        heightBadges: Type.Boolean(),
        showLastTurn: Type.Boolean()
    },
    { additionalProperties: false }
)

export const DvonnPreferenceDefinition = {
    title: {
        schema: DvonnPreferences,
        defaults: {
            graphBoard: false,
            showCoordinates: true,
            turned: false,
            shrinkStacks: false,
            heightBadges: true,
            showLastTurn: true
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof DvonnPreferences>
