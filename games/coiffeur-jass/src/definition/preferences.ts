import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const CoiffeurJassPreferences = Type.Object(
    {
        // Each suit runs from high to low, left to right, in place of low to high.
        handHighToLow: Type.Boolean(),
        // A won trick stays on the table until a card is led to the next, in place of clearing to
        // its winner's pile once it has been seen.
        keepTricks: Type.Boolean(),
        // Swiss suits and indices (acorns, shields, roses, bells; Ober, Under), drawn or as printed
        // in a pack of 1850, or the French ones familiar in North America (clubs, spades, hearts,
        // diamonds; Queen, Jack).
        cardStyle: Type.Union([
            Type.Literal('swiss'),
            Type.Literal('swiss1850'),
            Type.Literal('french')
        ]),
        // The card under the mouse in the player's hand rises, and the cards beside it part so more
        // of it shows.
        liftOnHover: Type.Boolean(),
        // One click or tap on a card plays it, in place of a click to pick it and another to play.
        playOnClick: Type.Boolean()
    },
    { additionalProperties: false }
)

export type CoiffeurJassPreferences = Type.Static<typeof CoiffeurJassPreferences>

export const CoiffeurJassPreferenceDefinition = {
    title: {
        schema: CoiffeurJassPreferences,
        defaults: {
            handHighToLow: false,
            keepTricks: false,
            cardStyle: 'swiss',
            liftOnHover: false,
            playOnClick: false
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof CoiffeurJassPreferences>
