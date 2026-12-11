import { describe, expect, it } from 'vitest'
import { HEX_IDS, neighbours, type HexId } from '../components/map.js'
import { Table } from '../testing/table.js'
import { canFinishPath, pathBlock, type DiggingBudget } from './canals.js'

// Every path a budget may dig, found the slow way: all chains of areas up to the longest the
// budget allows, kept when the rules accept them.
function legalPaths(table: Table, budget: DiggingBudget, longest: number): HexId[][] {
    const state = table.hydrated
    const found: HexId[][] = []
    const grow = (path: HexId[]) => {
        if (path.length >= 2 && pathBlock(state, path, budget) === undefined) found.push(path)
        if (path.length === longest) return
        for (const next of neighbours(path[path.length - 1])) {
            if (!path.includes(next)) grow([...path, next])
        }
    }
    for (const hexId of HEX_IDS) grow([hexId])
    return found
}

describe('a canal being laid out', () => {
    const cases: [string, DiggingBudget, number][] = [
        ['a 1+1 crew', { kind: 'oneAndOne' }, 2],
        ["Eridu's two points", { kind: 'points', points: 2 }, 3],
        ['three points', { kind: 'points', points: 3 }, 4]
    ]

    it.each(cases)(
        'with %s, can be finished exactly when some legal canal starts with it',
        (_, budget, longest) => {
            const table = new Table(3)
            const state = table.hydrated
            const legal = legalPaths(table, budget, longest)
            const prefixes = new Set(
                legal.flatMap((path) => path.map((_, end) => path.slice(0, end + 1).join('>')))
            )
            const starts: HexId[][] = HEX_IDS.map((hexId) => [hexId])
            const seconds = starts.flatMap((start) =>
                neighbours(start[0]).map((next) => [...start, next])
            )
            for (const path of [...starts, ...seconds]) {
                expect(canFinishPath(state, path, budget), path.join('>')).toBe(
                    prefixes.has(path.join('>'))
                )
            }
        }
    )
})
