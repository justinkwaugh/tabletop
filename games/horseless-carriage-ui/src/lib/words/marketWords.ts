import {
    DIMENSION_NAMES,
    LAST_YEAR,
    MachineState,
    type ExpectationsReport,
    type HydratedHorselessGameState
} from '@tabletop/horseless-carriage'

/**
 * When the spec that has been in the market longest leaves it: after the sales of a year, unless
 * the game ends with them. By the time cards are played this year's has gone.
 */
export function yearOfLeaving({
    result,
    machineState,
    year,
    isLastYear
}: Pick<HydratedHorselessGameState, 'result' | 'machineState' | 'year' | 'isLastYear'>):
    'this year' | 'next year' | undefined {
    if (result) return undefined
    if (machineState === MachineState.PlayingCards) {
        return isLastYear || year + 1 >= LAST_YEAR ? undefined : 'next year'
    }
    return isLastYear ? undefined : 'this year'
}

/** How the spec that enters the market was chosen. */
export function entryWords({ innovations: [first, second] }: ExpectationsReport): string {
    const name = DIMENSION_NAMES[first.dimension]
    if (first.points !== second.points) {
        return 'One spec leaves the market. The one with the most research takes its place.'
    }
    return first.lead === second.lead
        ? `One spec leaves the market. ${name} wins the tie to replace it because its track is higher up.`
        : `One spec leaves the market. ${name} wins the tie to replace it because one player is further ahead on it.`
}
