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

// Expansion: where a railroad may place its next track.
export function canEnter(board: BoardState, railroadId: RailroadId, hexId: HexId): boolean {
    if (!isMapHex(hexId)) {
        return false
    }
    const track = findRailroad(board, railroadId).track
    if (track.includes(hexId) || !neighboringHexes(hexId).some((id) => track.includes(id))) {
        return false
    }
    const kind = mapHex(hexId).kind
    if (kind === HexKind.StartCity) {
        return false
    }
    return !SINGLE_RAILROAD_KINDS.includes(kind) || occupants(board, hexId).length === 0
}

// Expansion: up to three track, paid from the treasury, while cubes last.
export function canBuild(
    board: BoardState,
    railroadId: RailroadId,
    hexId: HexId,
    builtThisExpansion: number
): boolean {
    const railroad = findRailroad(board, railroadId)
    if (builtThisExpansion >= MAX_TRACK_PER_EXPANSION || cubesLeft(railroad) === 0) {
        return false
    }
    return (
        canEnter(board, railroadId, hexId) &&
        buildCost(board, railroadId, hexId) <= railroad.treasury
    )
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
