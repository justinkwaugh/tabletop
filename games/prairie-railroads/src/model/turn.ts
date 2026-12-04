import * as Type from 'typebox'
import { RailroadId } from '../maps/types.js'
import { CardKind } from './cards.js'

// The action card being carried out, until its action ends.
export type CardInPlay = Type.Static<typeof CardInPlay>
export const CardInPlay = Type.Object({
    kind: Type.Enum(CardKind),
    drawn: Type.Boolean()
})

// Growth discovered for the Construct Track in play, and whether the card's player must now
// choose the city. The dice are the roll's record, in its metadata.
export type Growth = Type.Static<typeof Growth>
export const Growth = Type.Object({
    choiceOwed: Type.Boolean()
})

// A railroad chosen to build for a player who controls no railroad able to build.
export type Delegation = Type.Static<typeof Delegation>
export const Delegation = Type.Object({
    railroadId: Type.Enum(RailroadId),
    builderId: Type.String()
})

// The railroad whose new shareholder must make its free first segment.
export type FreeBuildDue = Type.Static<typeof FreeBuildDue>
export const FreeBuildDue = Type.Object({
    railroadId: Type.Enum(RailroadId),
    playerId: Type.String()
})
