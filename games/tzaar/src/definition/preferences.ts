import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const TzaarPreferences = Type.Object(
    {
        showCoordinates: Type.Boolean(),
        rotatedBoard: Type.Boolean(),
        turned: Type.Boolean(),
        shrinkStacks: Type.Boolean(),
        heightBadges: Type.Boolean(),
        showLastTurn: Type.Boolean()
    },
    { additionalProperties: false }
)

export const TzaarPreferenceDefinition = {
    title: {
        schema: TzaarPreferences,
        defaults: {
            showCoordinates: true,
            rotatedBoard: false,
            turned: false,
            shrinkStacks: false,
            heightBadges: true,
            showLastTurn: true
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof TzaarPreferences>
