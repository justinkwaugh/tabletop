import * as Type from 'typebox'

// Points lost for each separate line a player has: the printed rule is 10, and the designer's
// variants page suggests 5 for a more aggressive game or 15 for one about building.
export enum LinePenalty {
    Lower = 'lower',
    Standard = 'standard',
    Higher = 'higher'
}

export const PENALTY_POINTS: Record<LinePenalty, PenaltyPoints> = {
    [LinePenalty.Lower]: 5,
    [LinePenalty.Standard]: 10,
    [LinePenalty.Higher]: 15
}

export type PenaltyPoints = Type.Static<typeof PenaltyPoints>
export const PenaltyPoints = Type.Union([Type.Literal(5), Type.Literal(10), Type.Literal(15)])
