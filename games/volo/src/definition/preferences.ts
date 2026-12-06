import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export enum VoloLook {
    Discs = 'Discs',
    Birds = 'Birds'
}

export const VoloPreferences = Type.Object(
    {
        showCoordinates: Type.Boolean(),
        turned: Type.Boolean(),
        flat: Type.Boolean(),
        look: Type.Enum(VoloLook)
    },
    { additionalProperties: false }
)

export const VoloPreferenceDefinition = {
    title: {
        schema: VoloPreferences,
        defaults: {
            showCoordinates: true,
            turned: false,
            flat: false,
            look: VoloLook.Discs
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof VoloPreferences>
