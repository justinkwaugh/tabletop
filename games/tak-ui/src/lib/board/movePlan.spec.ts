import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import {
    Direction,
    HydratedTakBoard,
    pieceIdsOf,
    PieceKind,
    spaceFromName,
    spaceKey,
    type TakBoard
} from '@tabletop/tak'
import {
    foldTaps,
    isComplete,
    nextTaps,
    planMove,
    restageTaps,
    settleForced,
    stagedBoard,
    tapsOf
} from './movePlan.js'

const s = spaceFromName
const white = pieceIdsOf(5, Color.White, PieceKind.Stone)
const black = pieceIdsOf(5, Color.Black, PieceKind.Stone)
const whiteCap = pieceIdsOf(5, Color.White, PieceKind.Capstone)[0]

function board(stacks: TakBoard['stacks']): HydratedTakBoard {
    return new HydratedTakBoard({ size: 5, stacks })
}

const key = (name: string) => spaceKey(5, s(name))

describe('a stack move built from taps', () => {
    const tall = board([
        { coords: s('A3'), pieces: [black[0], white[0], white[1], white[2], white[3], white[4]] },
        { coords: s('C3'), pieces: [black[1]] }
    ])

    it('lifts as many as the carry limit, one fewer per tap on the stack', () => {
        expect(foldTaps(tall, s('A3'), []).carried).toBe(5)
        expect(foldTaps(tall, s('A3'), [key('A3'), key('A3')]).carried).toBe(3)
    })

    it('drops one per tap along the line, nearest first', () => {
        const plan = foldTaps(tall, s('A3'), [
            key('A3'),
            key('B3'),
            key('B3'),
            key('C3'),
            key('D3')
        ])
        expect(plan.carried).toBe(4)
        expect(plan.direction).toBe(Direction.Right)
        expect(plan.drops).toEqual([2, 1, 1])
        expect(isComplete(plan)).toBe(true)
        expect(planMove(plan)).toEqual({ direction: Direction.Right, drops: [2, 1, 1] })
    })

    it('offers the stack, its four neighbours, then here or the next space', () => {
        const start = foldTaps(tall, s('A3'), [])
        expect(
            nextTaps(tall, start)
                .filter((tap) => tap.kind !== 'along')
                .map((tap) => tap.kind)
        ).toEqual(['fewer', 'first', 'first', 'first'])
        const partway = foldTaps(tall, s('A3'), [key('B3')])
        expect(
            nextTaps(tall, partway).map((tap) => `${tap.kind} ${tap.coords.col},${tap.coords.row}`)
        ).toEqual(['here 1,2', 'next 2,2', 'along 3,2', 'along 4,2'])
    })

    it('drops one on each space up to a space further along the line', () => {
        const start = foldTaps(tall, s('A3'), [])
        const along = nextTaps(tall, start)
            .filter((tap) => tap.kind === 'along')
            .map((tap) => `${tap.coords.col},${tap.coords.row}`)
        // Past the neighbours: A5 and A1 on the A file, C3 to E3 along the third rank.
        expect(along.toSorted()).toEqual(['0,0', '0,4', '2,2', '3,2', '4,2'])
        const plan = foldTaps(tall, s('A3'), [key('A3'), key('D3')])
        expect(plan.direction).toBe(Direction.Right)
        expect(plan.drops).toEqual([1, 1, 1])
        const then = foldTaps(tall, s('A3'), [key('B3'), key('B3'), key('E3')])
        expect(then.drops).toEqual([2, 1, 1, 1])
        expect(isComplete(then)).toBe(true)
    })

    it('leaves a wall standing in the way only to a capstone moving alone', () => {
        const walled = board([
            { coords: s('A2'), pieces: [black[0], black[1], whiteCap] },
            { coords: s('C2'), pieces: [black[2]], wall: true }
        ])
        // Two carried, one dropped: the capstone alone may go on onto the wall, or drop here.
        const two = foldTaps(walled, s('A2'), [key('A2'), key('B2')])
        expect(nextTaps(walled, two).map((tap) => tap.kind)).toEqual(['here', 'next'])
        // Three carried, one dropped: two would reach the wall, so only here.
        const three = foldTaps(walled, s('A2'), [key('B2')])
        expect(nextTaps(walled, three).map((tap) => tap.kind)).toEqual(['here'])
        const both = foldTaps(walled, s('A2'), [key('A2')])
        const partway = foldTaps(walled, s('A2'), [key('A2'), key('B2'), key('B2')])
        expect(nextTaps(walled, both).some((tap) => tap.kind === 'first')).toBe(true)
        expect(isComplete(partway)).toBe(true)
    })

    it('shows the board as the plan leaves it, with the hand over its space', () => {
        const plan = foldTaps(tall, s('A3'), [key('A3'), key('B3')])
        const shown = stagedBoard(tall, plan)
        const at = (name: string) =>
            shown.stacks.find(
                (stack) => stack.coords.col === s(name).col && stack.coords.row === s(name).row
            )
        expect(at('A3')?.pieces).toEqual([black[0], white[0]])
        expect(at('B3')?.pieces).toEqual([white[1]])
        expect(shown.hand).toEqual({
            coords: s('B3'),
            pieces: [white[2], white[3], white[4]],
            wall: false
        })
    })

    it('drops everything left in hand where the hand can go no further', () => {
        // At the edge with one still in hand: it can only drop on E3.
        const edge = foldTaps(tall, s('A3'), [key('B3'), key('C3'), key('D3'), key('E3')])
        expect(nextTaps(tall, edge).map((tap) => tap.kind)).toEqual(['here'])
        const settled = settleForced(tall, edge)
        expect(settled.drops).toEqual([1, 1, 1, 2])
        expect(isComplete(settled)).toBe(true)
        // Partway along with a next space open, nothing is dropped for the player.
        const partway = foldTaps(tall, s('A3'), [key('B3')])
        expect(settleForced(tall, partway)).toEqual(partway)
    })

    it('keeps the hand while a lone capstone could still go on to flatten a wall', () => {
        const walled = board([
            { coords: s('A2'), pieces: [black[0], black[1], whiteCap] },
            { coords: s('C2'), pieces: [black[2]], wall: true }
        ])
        // One of three dropped on B2: no next tap yet, but a second drop there lets the capstone
        // go on alone onto C2 (3A2>21), so nothing is dropped for the player.
        const three = foldTaps(walled, s('A2'), [key('B2')])
        expect(settleForced(walled, three)).toEqual(three)
        const two = foldTaps(walled, s('A2'), [key('B2'), key('B2')])
        expect(nextTaps(walled, two).map((tap) => tap.kind)).toEqual(['here', 'next'])
        const flattened = foldTaps(walled, s('A2'), [key('B2'), key('B2'), key('C2')])
        expect(planMove(flattened).drops).toEqual([2, 1])
        expect(isComplete(flattened)).toBe(true)
        // Undo of the flattening brings back both drops on B2.
        expect(restageTaps(walled, s('A2'), [key('B2'), key('B2'), key('C2')])).toEqual([
            key('B2'),
            key('B2')
        ])
    })

    it('drops the rest before a wall when no capstone is carried', () => {
        const walled = board([
            { coords: s('A2'), pieces: [black[0], black[1], white[0]] },
            { coords: s('C2'), pieces: [black[2]], wall: true }
        ])
        const three = foldTaps(walled, s('A2'), [key('B2')])
        expect(settleForced(walled, three).drops).toEqual([3])
    })

    it('brings an undone move back before the tap that left the hand nowhere to go', () => {
        const forced = tapsOf(tall, s('A3'), { direction: Direction.Right, drops: [1, 1, 1, 2] })
        expect(restageTaps(tall, s('A3'), forced)).toEqual([key('B3'), key('C3'), key('D3')])
        const chosen = tapsOf(tall, s('A3'), { direction: Direction.Right, drops: [2, 1, 1] })
        expect(restageTaps(tall, s('A3'), chosen)).toEqual(chosen.slice(0, -1))
    })

    it('rebuilds the taps of a move', () => {
        const move = { direction: Direction.Right, drops: [2, 1, 1] }
        const taps = tapsOf(tall, s('A3'), move)
        expect(taps).toEqual([key('A3'), key('B3'), key('B3'), key('C3'), key('D3')])
        expect(planMove(foldTaps(tall, s('A3'), taps))).toEqual(move)
    })
})
