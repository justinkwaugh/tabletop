import type { TitlePreferenceDefinition } from '@tabletop/common'
import * as Type from 'typebox'

export const DoppelkopfPreferences = Type.Object(
    {
        // Each suit and the trumps run from low to high, left to right, in place of high to low.
        handLowToHigh: Type.Boolean(),
        // The card under the mouse in the player's hand rises, and the cards beside it part so more
        // of it shows.
        liftOnHover: Type.Boolean(),
        // One click or tap on a card plays it, in place of a click to pick it and another to play.
        playOnClick: Type.Boolean(),
        // A won trick stays on the table until a card is led to the next, in place of clearing to
        // its winner's pile once it has been seen.
        keepTricks: Type.Boolean(),
        // Trumps are tinted blue.
        highlightTrumps: Type.Boolean()
    },
    { additionalProperties: false }
)

export type DoppelkopfPreferences = Type.Static<typeof DoppelkopfPreferences>

export const DoppelkopfPreferenceDefinition = {
    title: {
        schema: DoppelkopfPreferences,
        defaults: {
            handLowToHigh: false,
            liftOnHover: false,
            playOnClick: false,
            keepTricks: false,
            highlightTrumps: false
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof DoppelkopfPreferences>
