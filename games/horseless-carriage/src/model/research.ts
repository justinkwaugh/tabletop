import * as Type from 'typebox'
import { DIMENSIONS, Dimension } from '../components/dimensions.js'
import { StationType } from '../components/stations.js'
import {
    LAST_ASSEMBLY,
    LAST_LEVEL,
    hasAssemblyClock,
    hasResearchClock
} from '../components/tracks.js'
import type { HydratedHorselessGameState } from './gameState.js'
import type { HydratedHorselessPlayerState } from './playerState.js'

export const ASSEMBLY = 'assembly'

export type ResearchTrack = Type.Static<typeof ResearchTrack>
export const ResearchTrack = Type.Union([Type.Enum(Dimension), Type.Literal(ASSEMBLY)])

/** The marker of a player on a track, moved up one level. */
export type ResearchMove = Type.Static<typeof ResearchMove>
export const ResearchMove = Type.Object({ ownerId: Type.String(), track: ResearchTrack })

export type ResearchReport = Type.Static<typeof ResearchReport>
export const ResearchReport = Type.Object({ level: Type.Integer(), clock: Type.Boolean() })

function levelOf(player: HydratedHorselessPlayerState, track: ResearchTrack): number {
    return track === ASSEMBLY ? player.assembly : player.level(track)
}

export function researchProblem(
    state: HydratedHorselessGameState,
    playerId: string,
    move: ResearchMove
): string | undefined {
    const owner = state.findPlayerState(move.ownerId)
    if (!owner) return 'Nobody has that marker'
    if (move.track === ASSEMBLY && move.ownerId !== playerId) {
        return 'You can only raise your own assembly capacity'
    }
    const isMoved = state.researched.some(
        ({ ownerId, track }) => ownerId === move.ownerId && track === move.track
    )
    if (isMoved) return 'You already moved that marker this year'
    const last = move.track === ASSEMBLY ? LAST_ASSEMBLY : LAST_LEVEL
    return levelOf(owner, move.track) < last ? undefined : 'That marker is at the end of its track'
}

export function researchMoves(state: HydratedHorselessGameState, playerId: string): ResearchMove[] {
    const moves: ResearchMove[] = [
        { ownerId: playerId, track: ASSEMBLY },
        ...state.players.flatMap((owner) =>
            DIMENSIONS.map((track) => ({ ownerId: owner.playerId, track }))
        )
    ]
    return moves.filter((move) => researchProblem(state, playerId, move) === undefined)
}

export function researchLeft(state: HydratedHorselessGameState, playerId: string): number {
    const departments = state.getPlayerState(playerId).countOf(StationType.Research)
    const left = departments - state.researched.length
    return Math.min(left, researchMoves(state, playerId).length)
}

export function advanceResearch(
    state: HydratedHorselessGameState,
    { ownerId, track }: ResearchMove
): ResearchReport {
    const owner = state.getPlayerState(ownerId)
    state.researched.push({ ownerId, track })
    if (track === ASSEMBLY) owner.assembly += 1
    else owner.research[track] += 1
    const level = levelOf(owner, track)
    const clock = track === ASSEMBLY ? hasAssemblyClock(level) : hasResearchClock(level)
    if (clock) state.tick(1)
    return { level, clock }
}
