import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const VoloPreferences = Type.Object(
    {
        showCoordinates: Type.Boolean(),
        turned: Type.Boolean()
    },
    { additionalProperties: false }
)

export const VoloPreferenceDefinition = {
    title: {
        schema: VoloPreferences,
        defaults: {
            showCoordinates: true,
            turned: false
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof VoloPreferences>
