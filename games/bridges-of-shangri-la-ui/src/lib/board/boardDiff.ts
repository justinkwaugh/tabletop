import type { HydratedBridgesGameState } from '@tabletop/bridges-of-shangri-la'
import { villageCenter } from './geometry.js'
import {
    boardBridges,
    boardTokens,
    peacefulVillages,
    type BoardBridge,
    type BoardToken
} from './pieces.js'

export type TokenMove = { from: BoardToken; to: BoardToken }

type Change<T> = { added: T[]; removed: T[] }

export type BoardDiff = {
    moves: TokenMove[]
    tokens: Change<BoardToken>
    bridges: Change<BoardBridge>
    peace: Change<number>
}

function changed<T>(from: T[], to: T[], keyOf: (item: T) => string | number): Change<T> {
    const before = new Set(from.map(keyOf))
    const after = new Set(to.map(keyOf))
    return {
        added: to.filter((item) => !before.has(keyOf(item))),
        removed: from.filter((item) => !after.has(keyOf(item)))
    }
}

function distance(a: BoardToken, b: BoardToken): number {
    const from = villageCenter(a.village)
    const to = villageCenter(b.village)
    return Math.hypot(from.x - to.x, from.y - to.y)
}

// A player's token that left one slot and appeared in another of its discipline has moved there.
function pairMoves({ added, removed }: Change<BoardToken>): TokenMove[] {
    const left = [...removed]
    return added.flatMap((to) => {
        const candidates = left
            .filter((from) => from.discipline === to.discipline && from.playerId === to.playerId)
            .toSorted((a, b) => distance(a, to) - distance(b, to))
        const from = candidates.at(0)
        if (!from) {
            return []
        }
        left.splice(left.indexOf(from), 1)
        return [{ from, to }]
    })
}

export function boardDiff(from: HydratedBridgesGameState, to: HydratedBridgesGameState): BoardDiff {
    const tokens = changed(boardTokens(from), boardTokens(to), ({ key }) => key)
    const moves = pairMoves(tokens)
    const movedFrom = new Set(moves.map((move) => move.from))
    const movedTo = new Set(moves.map((move) => move.to))
    return {
        moves,
        tokens: {
            added: tokens.added.filter((token) => !movedTo.has(token)),
            removed: tokens.removed.filter((token) => !movedFrom.has(token))
        },
        bridges: changed(boardBridges(from), boardBridges(to), ({ key }) => key),
        peace: changed(peacefulVillages(from), peacefulVillages(to), (village) => village)
    }
}
