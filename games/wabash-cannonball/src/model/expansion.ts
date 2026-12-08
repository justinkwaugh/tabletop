import {
    HexKind,
    isMapHex,
    mapHex,
    neighboringHexes,
    printedCost,
    type HexId
} from '../components/map.js'
import { MAX_TRACK_PER_EXPANSION, RailroadId } from '../components/railroads.js'
import { cubesLeft, findRailroad, occupants, type BoardState } from './network.js'

const SINGLE_RAILROAD_KINDS: readonly HexKind[] = [HexKind.Timber, HexKind.Mine]

// Expansion: a timber or mine is entered only when empty, so it costs what it prints.
export function buildCost(board: BoardState, railroadId: RailroadId, hexId: HexId): number {
    const others = occupants(board, hexId).filter((id) => id !== railroadId)
    return printedCost(hexId) * (others.length + 1)
}

// Expansion: where a railroad may place its next track (rulings: connection).
export function entryRefusal(
    board: BoardState,
    railroadId: RailroadId,
    hexId: HexId
): string | undefined {
    if (!isMapHex(hexId)) {
        return 'There is no such hex'
    }
    const track = findRailroad(board, railroadId).track
    if (track.includes(hexId)) {
        return 'The railroad is already there'
    }
    if (!neighboringHexes(hexId).some((id) => track.includes(id))) {
        return 'New track must be next to the railroad’s own track'
    }
    const kind = mapHex(hexId).kind
    if (kind === HexKind.StartCity) {
        return 'No railroad may enter another railroad’s start city'
    }
    if (SINGLE_RAILROAD_KINDS.includes(kind) && occupants(board, hexId).length > 0) {
        return 'Another railroad is already there'
    }
    return undefined
}

export function canEnter(board: BoardState, railroadId: RailroadId, hexId: HexId): boolean {
    return entryRefusal(board, railroadId, hexId) === undefined
}

// Expansion: up to three track, paid from the treasury, while cubes last.
export function buildRefusal(
    board: BoardState,
    railroadId: RailroadId,
    hexId: HexId,
    builtThisExpansion: number
): string | undefined {
    const railroad = findRailroad(board, railroadId)
    if (builtThisExpansion >= MAX_TRACK_PER_EXPANSION) {
        return 'An Expansion builds at most three track'
    }
    if (cubesLeft(railroad) === 0) {
        return 'The railroad has no track left to build'
    }
    const refusal = entryRefusal(board, railroadId, hexId)
    if (refusal !== undefined) {
        return refusal
    }
    const cost = buildCost(board, railroadId, hexId)
    return cost <= railroad.treasury ? undefined : 'The treasury cannot pay $' + cost
}

export function canBuild(
    board: BoardState,
    railroadId: RailroadId,
    hexId: HexId,
    builtThisExpansion: number
): boolean {
    return buildRefusal(board, railroadId, hexId, builtThisExpansion) === undefined
}

export function buildChoices(
    board: BoardState,
    railroadId: RailroadId,
    builtThisExpansion: number
): HexId[] {
    const track = findRailroad(board, railroadId).track
    const frontier = new Set(track.flatMap((hexId) => neighboringHexes(hexId)))
    return [...frontier].filter((hexId) => canBuild(board, railroadId, hexId, builtThisExpansion))
}

export function canExpand(board: BoardState, railroadId: RailroadId): boolean {
    return buildChoices(board, railroadId, 0).length > 0
}
