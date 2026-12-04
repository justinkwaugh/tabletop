import type { OffsetCoordinates } from '@tabletop/common'
import {
    directionBetween,
    spaceKey,
    spacesOf,
    stepFrom,
    type Direction,
    type HydratedTakBoard,
    type StackMove
} from '@tabletop/tak'

// A stack move part way chosen: how many pieces were lifted, and the pieces dropped so far on each
// space along the way, nearest first. The last count may still grow.
export type MovePlan = {
    from: OffsetCoordinates
    carried: number
    direction?: Direction
    drops: number[]
}

// `spread`: with the stack limit on, the stones keep the spacing of a stack this tall, so a stack
// a move lifts from stays as low as it was drawn, and so does the hand; a stack a move takes past
// the limit stands at its full height till the pieces landing on it have bounced.
export type ShownStack = {
    coords: OffsetCoordinates
    pieces: number[]
    wall: boolean
    spread?: number
}

// The pieces in hand, hovering over the space they would drop on next.
export type Hand = { coords: OffsetCoordinates; pieces: number[]; wall: boolean; spread?: number }

// `along`: a space further along the line, a piece dropping on each space up to it.
export type Tap = {
    coords: OffsetCoordinates
    kind: 'fewer' | 'here' | 'next' | 'first' | 'along'
}

function coordsOf(size: number, key: number): OffsetCoordinates {
    const coords = spacesOf(size)[key]
    if (coords === undefined) throw Error(`No space ${key}`)
    return coords
}

export function carryLimit(board: HydratedTakBoard, from: OffsetCoordinates): number {
    return Math.min(board.stackAt(from).length, board.size)
}

// The taps folded into a plan: a tap on the stack lifted carries one fewer; then a tap on a space
// in line drops a piece on it and on each space before it, and each tap on the space dropped on
// last drops another.
export function foldTaps(
    board: HydratedTakBoard,
    from: OffsetCoordinates,
    taps: readonly number[]
): MovePlan {
    const plan: MovePlan = { from, carried: carryLimit(board, from), drops: [] }
    const fromKey = spaceKey(board.size, from)
    for (const key of taps) {
        const coords = coordsOf(board.size, key)
        if (plan.drops.length === 0 && key === fromKey) {
            plan.carried -= 1
        } else if (plan.drops.length > 0 && key === spaceKey(board.size, current(plan))) {
            plan.drops[plan.drops.length - 1] += 1
        } else {
            const at = current(plan)
            plan.direction = directionBetween(from, coords)
            const spaces = Math.abs(coords.col - at.col) + Math.abs(coords.row - at.row)
            for (let space = 0; space < spaces; space++) plan.drops.push(1)
        }
    }
    return plan
}

// The space the hand is over: the last dropped on, or the stack's own before the first drop.
export function current(plan: MovePlan): OffsetCoordinates {
    if (plan.direction === undefined || plan.drops.length === 0) return plan.from
    return stepFrom(plan.from, plan.direction, plan.drops.length)
}

export function dropped(plan: MovePlan): number {
    return plan.drops.reduce((sum, count) => sum + count, 0)
}

export function isComplete(plan: MovePlan): boolean {
    return plan.drops.length > 0 && dropped(plan) === plan.carried
}

export function planMove(plan: MovePlan): StackMove {
    if (plan.direction === undefined) throw Error('A move needs a direction')
    return { direction: plan.direction, drops: [...plan.drops] }
}

// The legal moves the plan can still become.
function reachable(board: HydratedTakBoard, plan: MovePlan): StackMove[] {
    const k = plan.drops.length
    return [...board.movesFrom(plan.from)].filter((move) => {
        if (dropped({ ...plan, drops: move.drops }) !== plan.carried) return false
        if (k === 0) return true
        if (move.direction !== plan.direction || move.drops.length < k) return false
        for (let index = 0; index < k - 1; index++) {
            if (move.drops[index] !== plan.drops[index]) return false
        }
        return move.drops[k - 1] >= plan.drops[k - 1]
    })
}

// How many spaces on from the `k`th a move goes while dropping one on each: the spaces a single
// tap can reach from there.
function singlesFrom(move: StackMove, k: number): number {
    let spaces = 0
    while (k + spaces < move.drops.length) {
        spaces += 1
        if (move.drops[k + spaces - 1] !== 1) break
    }
    return spaces
}

// Every tap the player may make next. On the lifted stack itself before any drop, a tap carries
// one fewer (or lets go when only one is lifted). Along the line, any space up to which a piece
// may drop on each space in turn.
export function nextTaps(board: HydratedTakBoard, plan: MovePlan): Tap[] {
    const moves = reachable(board, plan)
    const k = plan.drops.length
    const reach = new Map<string, Tap>()
    const offer = (
        at: OffsetCoordinates,
        direction: Direction,
        spaces: number,
        first: Tap['kind']
    ) => {
        for (let space = 1; space <= spaces; space++) {
            const coords = stepFrom(at, direction, space)
            const key = `${coords.col},${coords.row}`
            if (!reach.has(key)) reach.set(key, { coords, kind: space === 1 ? first : 'along' })
        }
    }
    if (k === 0) {
        for (const move of moves) offer(plan.from, move.direction, singlesFrom(move, 0), 'first')
        const offered = [...reach.values()]
        return [
            { coords: plan.from, kind: 'fewer' },
            ...offered.filter((tap) => tap.kind === 'first'),
            ...offered.filter((tap) => tap.kind === 'along')
        ]
    }
    const count = plan.drops[k - 1]
    const taps: Tap[] = []
    if (moves.some((move) => move.drops[k - 1] > count)) {
        taps.push({ coords: current(plan), kind: 'here' })
    }
    const direction = planMove(plan).direction
    for (const move of moves) {
        if (move.drops[k - 1] === count)
            offer(current(plan), direction, singlesFrom(move, k), 'next')
    }
    const offered = [...reach.values()]
    return [
        ...taps,
        ...offered.filter((tap) => tap.kind === 'next'),
        ...offered.filter((tap) => tap.kind === 'along')
    ]
}

// When the hand can go no further, every piece still in it can only drop where it is: one tap
// drops them all.
export function settleForced(board: HydratedTakBoard, plan: MovePlan): MovePlan {
    if (plan.drops.length === 0 || isComplete(plan)) return plan
    if (nextTaps(board, plan).some((tap) => tap.kind === 'next')) return plan
    const drops = [...plan.drops]
    drops[drops.length - 1] += plan.carried - dropped(plan)
    return { ...plan, drops }
}

// The taps an Undo of a move brings back: all but its last, and none of the drops the hand could
// only make where it was, so the move comes back before the tap that left it nowhere to go.
export function restageTaps(
    board: HydratedTakBoard,
    from: OffsetCoordinates,
    taps: readonly number[]
): number[] {
    const last = taps.at(-1)
    let kept = taps.slice(0, -1)
    while (kept.length > 0 && kept.at(-1) === last) {
        const plan = foldTaps(board, from, kept)
        if (plan.drops.length === 0 || nextTaps(board, plan).some((tap) => tap.kind === 'next')) {
            break
        }
        kept = kept.slice(0, -1)
    }
    return kept
}

// The board as the plan leaves it, and the pieces still in hand.
export function stagedBoard(
    board: HydratedTakBoard,
    plan: MovePlan
): { stacks: ShownStack[]; hand?: Hand } {
    const stack = [...board.stackAt(plan.from)]
    const spread = stack.length
    const carriedWall = board.isWallAt(plan.from)
    const lifted = stack.splice(stack.length - plan.carried, plan.carried)
    const shown = new Map<number, ShownStack>()
    for (const original of board.stacks) {
        shown.set(spaceKey(board.size, original.coords), {
            coords: original.coords,
            pieces: [...original.pieces],
            wall: original.wall === true
        })
    }
    const fromKey = spaceKey(board.size, plan.from)
    if (stack.length === 0) shown.delete(fromKey)
    else shown.set(fromKey, { coords: plan.from, pieces: stack, wall: false, spread })
    plan.drops.forEach((count, index) => {
        if (plan.direction === undefined) return
        const coords = stepFrom(plan.from, plan.direction, index + 1)
        const key = spaceKey(board.size, coords)
        const target = shown.get(key) ?? { coords, pieces: [], wall: false }
        const landing = lifted.splice(0, count)
        const last = lifted.length === 0
        shown.set(key, {
            coords,
            pieces: [...target.pieces, ...landing],
            wall: last && carriedWall
        })
    })
    const stacks = [...shown.values()]
    if (lifted.length === 0) return { stacks }
    return { stacks, hand: { coords: current(plan), pieces: lifted, wall: carriedWall, spread } }
}

// The taps that build a move, for restaging it after Undo.
export function tapsOf(
    board: HydratedTakBoard,
    from: OffsetCoordinates,
    move: StackMove
): number[] {
    const carried = move.drops.reduce((sum, count) => sum + count, 0)
    const fromKey = spaceKey(board.size, from)
    const taps: number[] = Array.from({ length: carryLimit(board, from) - carried }, () => fromKey)
    move.drops.forEach((count, index) => {
        const key = spaceKey(board.size, stepFrom(from, move.direction, index + 1))
        for (let drop = 0; drop < count; drop++) taps.push(key)
    })
    return taps
}
