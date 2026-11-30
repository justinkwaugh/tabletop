import type { PrairieMap } from '../maps/prairieMap.js'
import type { LinkDefinition, RailroadId } from '../maps/types.js'
import { CUBES_PER_RAILROAD } from './railroads.js'
import type { BuiltLink, BuiltWesternBuild } from './railroadState.js'
import { WESTERN_BUILD_VALUE } from './westernBuilds.js'

export const LINK_COST = 5
export const DOUBLE_LINK_COST = 15
export const LINK_VALUE = 5

export type TrackState = {
    map: PrairieMap
    track: readonly BuiltLink[]
    westernBuilds: readonly BuiltWesternBuild[]
}

export type DoubleBuild = readonly [string, string]

export function railroadLinkIds(state: TrackState, railroadId: RailroadId): string[] {
    return state.track
        .filter((built) => built.railroadId === railroadId)
        .map((built) => built.linkId)
}

export function railroadWesternBuildIds(state: TrackState, railroadId: RailroadId): string[] {
    return state.westernBuilds
        .filter((built) => built.railroadId === railroadId)
        .map((built) => built.boxId)
}

export function railroadCities(state: TrackState, railroadId: RailroadId): Set<string> {
    return new Set(
        railroadLinkIds(state, railroadId).flatMap((linkId) => state.map.link(linkId).ends)
    )
}

export function isLinkBuilt(state: TrackState, linkId: string): boolean {
    return state.track.some((built) => built.linkId === linkId)
}

export function linkOwner(state: TrackState, linkId: string): RailroadId | undefined {
    return state.track.find((built) => built.linkId === linkId)?.railroadId
}

// Every cube but the income marker goes on a segment or a Western Build.
export function cubesLeft(state: TrackState, railroadId: RailroadId): number {
    return (
        CUBES_PER_RAILROAD -
        railroadLinkIds(state, railroadId).length -
        railroadWesternBuildIds(state, railroadId).length
    )
}

// The start city a railroad's free first segment left: the end of its first segment that is one
// of its listed cities. Undefined while the railroad has no track.
export function startingCity(state: TrackState, railroadId: RailroadId): string | undefined {
    const first = state.track.find((built) => built.railroadId === railroadId)
    if (!first) {
        return undefined
    }
    const { originIds } = state.map.freeFirstBuild(railroadId)
    return state.map.link(first.linkId).ends.find((end) => originIds.includes(end))
}

// An open segment from the railroad's track, built from its tail if one way, and never a second
// segment at its starting city. Every paid build, the first of a double included, is one of these.
export function singleBuilds(state: TrackState, railroadId: RailroadId): string[] {
    const network = railroadCities(state, railroadId)
    const start = startingCity(state, railroadId)
    return state.map.links
        .filter(
            (candidate) =>
                !isLinkBuilt(state, candidate.id) &&
                (start === undefined || !candidate.ends.includes(start)) &&
                candidate.ends.some(
                    (end) => network.has(end) && state.map.isOneWayFrom(candidate, end)
                )
        )
        .map((candidate) => candidate.id)
}

// Two consecutive segments in one line, each into a city the railroad has not reached.
export function doubleBuilds(state: TrackState, railroadId: RailroadId): DoubleBuild[] {
    const network = railroadCities(state, railroadId)
    const builds: DoubleBuild[] = []
    for (const firstId of singleBuilds(state, railroadId)) {
        const first = state.map.link(firstId)
        for (const middle of first.ends) {
            if (network.has(middle)) {
                continue
            }
            for (const second of state.map.links) {
                if (isSecondOfDouble(state, network, first, middle, second)) {
                    builds.push([firstId, second.id])
                }
            }
        }
    }
    return builds
}

function isSecondOfDouble(
    state: TrackState,
    network: Set<string>,
    first: LinkDefinition,
    middle: string,
    second: LinkDefinition
): boolean {
    return (
        second.id !== first.id &&
        second.ends.includes(middle) &&
        !isLinkBuilt(state, second.id) &&
        state.map.isOneWayFrom(second, middle) &&
        !network.has(state.map.otherEnd(second, middle))
    )
}

export function isDoubleBuild(
    state: TrackState,
    railroadId: RailroadId,
    linkIds: readonly string[]
): boolean {
    return doubleBuilds(state, railroadId).some(
        ([first, second]) => first === linkIds[0] && second === linkIds[1]
    )
}

// The open segments a railroad's free first build may take: from one of its listed cities,
// built from that end of a one-way segment, and to a listed destination when it has any.
export function freeFirstLinks(state: TrackState, railroadId: RailroadId): string[] {
    const { originIds, destinationIds } = state.map.freeFirstBuild(railroadId)
    return state.map.links
        .filter(
            (candidate) =>
                !isLinkBuilt(state, candidate.id) &&
                originIds.some(
                    (origin) =>
                        candidate.ends.includes(origin) &&
                        state.map.isOneWayFrom(candidate, origin) &&
                        (destinationIds === undefined ||
                            destinationIds.includes(state.map.otherEnd(candidate, origin)))
                )
        )
        .map((candidate) => candidate.id)
}

// One railroad per box and one box per railroad, beside a segment the railroad has built.
// A Western Build is a whole build, so that segment was always built on an earlier turn.
export function westernBuildBoxRefusal(
    state: TrackState,
    railroadId: RailroadId,
    boxId: string
): string | undefined {
    if (railroadWesternBuildIds(state, railroadId).length > 0) {
        return 'The railroad already has a Western Build'
    }
    if (state.westernBuilds.some((built) => built.boxId === boxId)) {
        return 'That Western Build box is taken'
    }
    if (!railroadLinkIds(state, railroadId).includes(state.map.westernBuildBox(boxId).linkId)) {
        return 'The railroad has not built the segment beside that box'
    }
    return undefined
}

export function westernBuildBoxes(state: TrackState, railroadId: RailroadId): string[] {
    return state.map.westernBuildBoxes
        .map((box) => box.id)
        .filter((boxId) => westernBuildBoxRefusal(state, railroadId, boxId) === undefined)
}

export function trackValue(state: TrackState, railroadId: RailroadId): number {
    return (
        railroadLinkIds(state, railroadId).length * LINK_VALUE +
        railroadWesternBuildIds(state, railroadId).length * WESTERN_BUILD_VALUE
    )
}
