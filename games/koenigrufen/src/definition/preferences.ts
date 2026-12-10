import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const KoenigrufenPreferences = Type.Object(
    {
        // Red pip cards marked 10 9 8 7 like the black suits, in place of 1 2 3 4.
        uniformPips: Type.Boolean(),
        // The Industrie und Glück Tarock art, as printed, in place of the indexed Tarot Nouveau.
        classicDeck: Type.Boolean(),
        // The Minimal pack: plain indices and one large symbol, trumps in blue. It takes the place of
        // either pack above.
        minimalDeck: Type.Boolean(),
        // Each suit and the trumps run from high to low, left to right, in place of low to high.
        handHighToLow: Type.Boolean(),
        // The card under the mouse in the player's hand rises, and the cards beside it part so more
        // of it shows.
        liftOnHover: Type.Boolean(),
        // One click or tap on a card plays it, in place of a click to pick it and another to play.
        playOnClick: Type.Boolean(),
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
            minimalDeck: false,
            handHighToLow: false,
            liftOnHover: false,
            playOnClick: false,
            keepTricks: false
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof KoenigrufenPreferences>
