// Points lost for each separate line a player has: the printed rule is 10. The designer's variants
// page says it may be raised or lowered; 5 and 15 are the values Abstract Play offers.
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
