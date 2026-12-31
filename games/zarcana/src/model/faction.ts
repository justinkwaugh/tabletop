import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { factionFields, HydratedCardFaction } from '@tabletop/card-territory'
import { assertExists, Color, Visibility } from '@tabletop/common'
import { STOCK } from './board.js'
import { CardId } from './cards.js'

// The colours in the order they are dealt, which is the order of their ids.
export const FACTION_COLORS = [
    Color.Red,
    Color.Blue,
    Color.Yellow,
    Color.Green,
    Color.Purple,
    Color.Black
] as const

export function factionColor(factionId: number): Color {
    const color = FACTION_COLORS[factionId]
    assertExists(color, `Colour ${factionId} is one of the title's`)
    return color
}

// One player's colour: their pyramids and their hand.
export type Faction = Type.Static<typeof Faction>
export const Faction = Type.Object({
    ...factionFields(STOCK, CardId),
    // What its cards shown so far in the bidding were worth, until the seats are settled.
    bidValues: Type.Optional(Type.Array(Type.Integer()))
})

export const ProjectedFaction = Visibility.createProjectionSchema(Faction)
export type ProjectedFaction = Type.Static<typeof ProjectedFaction>
const ProjectedFactionValidator = Compile(ProjectedFaction)

export class HydratedFaction
    extends HydratedCardFaction<typeof ProjectedFaction>
    implements ProjectedFaction
{
    declare bidValues?: number[]

    constructor(data: ProjectedFaction) {
        super(data, ProjectedFactionValidator)
    }

    get color(): Color {
        return factionColor(this.id)
    }
}
