import { Side, type HydratedYBoard, type StoneColor } from '@tabletop/game-of-y'

// The sides of the board one colour's furthest-reaching chain touches: the chain touching the
// most sides, and of those the largest.
export function sidesReached(board: HydratedYBoard, color: StoneColor): Side[] {
    const seen = new Set<string>()
    let best: { sides: Side[]; size: number } = { sides: [], size: 0 }
    for (const stone of board.stones) {
        if (stone.color !== color || seen.has(stone.point)) continue
        const chain = board.chainAt(stone.point)
        chain.forEach((point) => seen.add(point))
        const reached = new Set(chain.flatMap((point) => board.grid.sidesOf(point)))
        const sides = Object.values(Side).filter((side) => reached.has(side))
        if (
            sides.length > best.sides.length ||
            (sides.length === best.sides.length && chain.length > best.size)
        ) {
            best = { sides, size: chain.length }
        }
    }
    return best.sides
}
