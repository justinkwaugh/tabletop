import * as Type from 'typebox'
import type { TitlePreferenceDefinition } from '@tabletop/common'

export const ViraPreferences = Type.Object(
    {
        // Each suit runs from high to low, left to right, in place of low to high.
        handHighToLow: Type.Boolean(),
        // A won trick stays on the table until a card is led to the next, in place of clearing to
        // its winner's pile once it has been seen.
        keepTricks: Type.Boolean(),
        // The card under the mouse in the player's hand rises, and the cards beside it part so more
        // of it shows.
        liftOnHover: Type.Boolean(),
        // One click or tap on a card plays it, in place of a click to pick it and another to play.
        playOnClick: Type.Boolean(),
        // One click on the bid table bids, in place of a click to pick the bid and another to bid.
        bidOnClick: Type.Boolean(),
        // Cards show the faces and back of an 1894 pack, in place of plain modern ones.
        classicCards: Type.Boolean()
    },
    { additionalProperties: false }
)

export type ViraPreferences = Type.Static<typeof ViraPreferences>

export const ViraPreferenceDefinition = {
    title: {
        schema: ViraPreferences,
        defaults: {
            handHighToLow: false,
            keepTricks: false,
            liftOnHover: false,
            playOnClick: false,
            bidOnClick: false,
            classicCards: false
        },
        version: 1
    }
} satisfies TitlePreferenceDefinition<typeof ViraPreferences>
