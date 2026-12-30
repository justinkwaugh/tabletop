// Points lost for each separate line a player has: the printed rule is 10, and the designer's
// variants page suggests 5 for a more aggressive game or 15 for one about building.
export enum LinePenalty {
    Lower = 'lower',
    Standard = 'standard',
    Higher = 'higher'
}

export const PENALTY_POINTS: Record<LinePenalty, number> = {
    [LinePenalty.Lower]: 5,
    [LinePenalty.Standard]: 10,
    [LinePenalty.Higher]: 15
}
