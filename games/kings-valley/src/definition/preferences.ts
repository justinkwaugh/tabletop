import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const KingsValleyPreferences = Type.Object(
    {
        showCoordinates: Type.Boolean(),
        flatBoard: Type.Boolean(),
        // Seen from the far side: the dark side's first row nearest.
        turned: Type.Boolean(),
        showPaths: Type.Boolean()
    },
    { additionalProperties: false }
)

export const KingsValleyPreferenceDefinition = {
    title: {
        schema: KingsValleyPreferences,
        defaults: { showCoordinates: false, flatBoard: false, turned: false, showPaths: true },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof KingsValleyPreferences>
