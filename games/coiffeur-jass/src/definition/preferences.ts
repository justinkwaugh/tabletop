import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const CoiffeurJassPreferences = Type.Object(
    {
        // Each suit runs from high to low, left to right, in place of low to high.
        handHighToLow: Type.Boolean(),
        // A won trick stays on the table until a card is led to the next, in place of clearing to
        // its winner's pile once it has been seen.
        keepTricks: Type.Boolean(),
        // Swiss suits and indices (acorns, shields, roses, bells; Ober, Under), or the French ones
        // familiar in North America (clubs, spades, hearts, diamonds; Queen, Jack).
        cardStyle: Type.Union([Type.Literal('swiss'), Type.Literal('french')]),
        // Scores chalked as sticks and potatoes, as on a Jass slate, or written as numbers.
        scoreStyle: Type.Union([Type.Literal('tally'), Type.Literal('numbers')])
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
            scoreStyle: 'tally'
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof CoiffeurJassPreferences>
