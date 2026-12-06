import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

// A bird is drawn as a pebble pointing the way it last flew, or as the edition's plain disc.
export enum VoloLook {
    Pebbles = 'Pebbles',
    Discs = 'Discs'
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
            look: VoloLook.Pebbles
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof VoloPreferences>
