import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const KoenigrufenPreferences = Type.Object(
    {
        // Red pip cards marked 10 9 8 7 like the black suits, in place of 1 2 3 4.
        uniformPips: Type.Boolean(),
        // The Industrie und Glück Tarock art, as printed, in place of the indexed Tarot Nouveau.
        classicDeck: Type.Boolean(),
        // Each suit and the trumps run from high to low, left to right, in place of low to high.
        handHighToLow: Type.Boolean(),
        // A won trick stays on the table until a card is led to the next, in place of clearing to
        // its winner's pile once it has been seen.
        keepTricks: Type.Boolean()
    },
    { additionalProperties: false }
)

export type KoenigrufenPreferences = Type.Static<typeof KoenigrufenPreferences>

export const KoenigrufenPreferenceDefinition = {
    title: {
        schema: KoenigrufenPreferences,
        defaults: {
            uniformPips: false,
            classicDeck: false,
            handHighToLow: false,
            keepTricks: false
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof KoenigrufenPreferences>
