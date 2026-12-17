import { describe, expect, it } from 'vitest'
import { piecesOfKind, PyramidColor, PyramidSize } from '@tabletop/homeworlds'
import { stepSegments, pieceName, type Segment } from './entryText.js'
import type { ActionEntry } from './historyEntries.js'
import { starName } from '$lib/board/starNames.js'

function read(segments: Segment[]): string {
    return segments
        .map((segment) => {
            switch (segment.kind) {
                case 'text':
                    return segment.text
                case 'piece':
                    return `[${pieceName(segment.piece)}${segment.ship ? ' ship' : ' star'}]`
                case 'player':
                    return `<${segment.playerId}>`
                case 'owner':
                    return `<${segment.playerId}'s>`
                case 'system':
                    return segment.name.kind === 'homeworld'
                        ? `<home of ${segment.name.playerId}>`
                        : `<${starName(segment.name.piece)}>`
                case 'color':
                    return segment.color
            }
        })
        .join('')
}

const span = { id: 'a', firstIndex: 0, lastIndex: 0, playerId: 'p', turnEnded: false }
const [smallYellow] = piecesOfKind({ color: PyramidColor.Yellow, size: PyramidSize.Small })
const [largeBlue] = piecesOfKind({ color: PyramidColor.Blue, size: PyramidSize.Large })
const [mediumRed, otherMediumRed] = piecesOfKind({
    color: PyramidColor.Red,
    size: PyramidSize.Medium
})
const [smallRed] = piecesOfKind({ color: PyramidColor.Red, size: PyramidSize.Small })
const blueStar = `<${starName(largeBlue ?? 0)}>`

describe('stepSegments', () => {
    it('names the ship and where it went', () => {
        const move: ActionEntry = {
            ...span,
            kind: 'move',
            ship: smallYellow ?? 0,
            from: { kind: 'homeworld', playerId: 'a' },
            to: { kind: 'star', piece: largeBlue ?? 0 },
            abandoned: false
        }
        expect(read(stepSegments(move))).toBe(
            ` moved [Small yellow ship] from <home of a> to <${starName(largeBlue ?? 0)}>`
        )
        expect(read(stepSegments(move, true))).toBe(
            ` moved [Small yellow ship] to <${starName(largeBlue ?? 0)}>`
        )
    })

    it('names a discovered star after its piece', () => {
        const discover: ActionEntry = {
            ...span,
            kind: 'discover',
            ship: smallYellow ?? 0,
            from: { kind: 'homeworld', playerId: 'b' },
            star: largeBlue ?? 0,
            abandoned: false
        }
        expect(read(stepSegments(discover))).toBe(
            ` discovered [Large blue star] ${blueStar} from <home of b> with [Small yellow ship]`
        )
        expect(read(stepSegments(discover, true))).toBe(
            ` discovered [Large blue star] ${blueStar} with [Small yellow ship]`
        )
    })

    it('names the system a ship left empty, in full only', () => {
        const move: ActionEntry = {
            ...span,
            kind: 'move',
            ship: smallYellow ?? 0,
            from: { kind: 'star', piece: largeBlue ?? 0 },
            to: { kind: 'homeworld', playerId: 'a' },
            abandoned: true
        }
        expect(read(stepSegments(move))).toBe(
            ` moved [Small yellow ship] from ${blueStar} to <home of a>, abandoning ${blueStar}`
        )
        expect(read(stepSegments(move, true))).toBe(' moved [Small yellow ship] to <home of a>')
    })

    it('names where a trade or capture happened, when the action records it', () => {
        const trade: ActionEntry = {
            ...span,
            kind: 'trade',
            ship: mediumRed ?? 0,
            piece: smallYellow ?? 0,
            at: { kind: 'homeworld', playerId: 'a' }
        }
        expect(read(stepSegments(trade))).toBe(
            ' traded [Medium red ship] for [Small yellow ship] at <home of a>'
        )
        expect(read(stepSegments(trade, true))).toBe(
            ' traded [Medium red ship] for [Small yellow ship]'
        )
        expect(read(stepSegments({ ...trade, at: undefined }))).toBe(
            ' traded [Medium red ship] for [Small yellow ship]'
        )
        const capture: ActionEntry = {
            ...span,
            kind: 'capture',
            ship: mediumRed ?? 0,
            fromOwnerId: 'b',
            at: { kind: 'star', piece: largeBlue ?? 0 }
        }
        expect(read(stepSegments(capture))).toBe(
            ` captured [Medium red ship] from <b> at ${blueStar}`
        )
        expect(read(stepSegments(capture, true))).toBe(' captured [Medium red ship]')
    })

    it('lists what a catastrophe destroyed, by owner', () => {
        const catastrophe: ActionEntry = {
            ...span,
            kind: 'catastrophe',
            at: { kind: 'star', piece: largeBlue ?? 0 },
            color: PyramidColor.Red,
            stars: [],
            ships: [
                { piece: mediumRed ?? 0, ownerId: 'b' },
                { piece: smallRed ?? 0, ownerId: 'a' },
                { piece: otherMediumRed ?? 0, ownerId: 'b' }
            ],
            emptied: true,
            removed: true
        }
        expect(read(stepSegments(catastrophe))).toBe(
            ` blew up red at ${blueStar}, destroying <b's> [Medium red ship][Medium red ship]` +
                ` and <a's> [Small red ship], leaving ${blueStar} empty`
        )
        expect(read(stepSegments(catastrophe, true))).toBe(` blew up red at ${blueStar}`)
        const homeworld: ActionEntry = {
            ...catastrophe,
            at: { kind: 'homeworld', playerId: 'b' },
            stars: [smallRed ?? 0],
            ships: [{ piece: mediumRed ?? 0, ownerId: 'b' }],
            emptied: false,
            removed: false
        }
        expect(read(stepSegments(homeworld))).toBe(
            " blew up red at <home of b>, destroying [Small red star] and <b's> [Medium red ship]"
        )
    })

    it('counts a sacrifice and the actions left unused', () => {
        const sacrifice: ActionEntry = {
            ...span,
            kind: 'sacrifice',
            ship: largeBlue ?? 0,
            at: { kind: 'star', piece: mediumRed ?? 0 },
            abandoned: true
        }
        const redStar = `<${starName(mediumRed ?? 0)}>`
        expect(read(stepSegments(sacrifice))).toBe(
            ` sacrificed [Large blue ship] at ${redStar} for 3 blue actions, abandoning ${redStar}`
        )
        expect(read(stepSegments(sacrifice, true))).toBe(
            ' sacrificed [Large blue ship] for 3 blue actions'
        )
        const end: ActionEntry = { ...span, kind: 'endTurn', passed: false, unused: 1 }
        expect(read(stepSegments(end))).toBe(' ended the turn, 1 action unused')
    })
})
