import * as Type from 'typebox'
import { Dimension } from '../components/dimensions.js'
import { Axis, type HydratedHorselessGameState } from './gameState.js'

export type Innovation = Type.Static<typeof Innovation>
export const Innovation = Type.Object({
    dimension: Type.Enum(Dimension),
    points: Type.Integer(),
    // How far the most advanced marker is past the innovation indicator.
    lead: Type.Integer()
})

export type ExpectationsReport = Type.Static<typeof ExpectationsReport>
export const ExpectationsReport = Type.Object({
    axis: Type.Enum(Axis),
    scrapped: Type.Enum(Dimension),
    minimum: Type.Integer(),
    introduced: Type.Enum(Dimension),
    startsAt: Type.Integer(),
    innovations: Type.Array(Innovation)
})

export function innovationOf(state: HydratedHorselessGameState, dimension: Dimension): Innovation {
    const ahead = state.players.map((player) =>
        Math.max(0, player.level(dimension) - state.minimums[dimension])
    )
    return {
        dimension,
        points: ahead.reduce((sum, steps) => sum + steps, 0),
        lead: Math.max(...ahead)
    }
}

/** The off-board dimensions, the most innovative first. Ties stay in order, from the top down. */
export function innovationRanking(state: HydratedHorselessGameState): Innovation[] {
    return state.tracks.offBoard
        .map((dimension) => innovationOf(state, dimension))
        .toSorted((a, b) => b.points - a.points || b.lead - a.lead)
}

export function advanceExpectations(state: HydratedHorselessGameState): ExpectationsReport {
    const innovations = innovationRanking(state)
    const introduced = innovations[0].dimension
    const axis = state.tracks.obsolete
    const scrapped = state.tracks[axis]
    state.minimums[scrapped] += 1
    state.tracks = {
        ...state.tracks,
        [axis]: introduced,
        obsolete: axis === Axis.Bottom ? Axis.Left : Axis.Bottom,
        offBoard: [
            ...state.tracks.offBoard.filter((dimension) => dimension !== introduced),
            scrapped
        ]
    }
    return {
        axis,
        scrapped,
        minimum: state.minimums[scrapped],
        introduced,
        startsAt: state.minimums[introduced],
        innovations
    }
}
