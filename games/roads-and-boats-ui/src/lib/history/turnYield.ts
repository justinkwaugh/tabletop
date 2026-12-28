import { ActionSource, type GameAction } from '@tabletop/common'
import {
    Good,
    countIn,
    isStartTurn,
    tileOf,
    type PlaceId,
    type TurnReport
} from '@tabletop/roads-and-boats'

export type Yielded = (place: PlaceId, good: Good) => number

// What the land and the factories made as the turn began, until the player has done something.
// Without a player it is told until anybody has.
export function turnYield(
    actions: readonly GameAction[],
    playerId: string | undefined
): Yielded | undefined {
    const start = actions.findLastIndex(isStartTurn)
    const opening = actions.at(start)
    if (start < 0 || !isStartTurn(opening) || !opening.metadata) return undefined
    const hasActed = actions
        .slice(start + 1)
        .some(
            (action) =>
                action.source === ActionSource.User &&
                (playerId === undefined || action.playerId === playerId)
        )
    return hasActed ? undefined : yieldedIn(opening.metadata)
}

export function yieldedIn({ output, unattended, bred }: TurnReport): Yielded {
    const runs = [...output, ...unattended]
    return (place, good) => {
        const made = runs
            .filter((run) => run.place === place)
            .reduce((sum, { goods }) => sum + countIn(goods, good), 0)
        return good === Good.Goose && bred.includes(tileOf(place)) ? made + 1 : made
    }
}
