import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { Facing, PyramidStock } from '@tabletop/card-territory'
import { actionFaction, finishedTurns, lastTurnMarks, type TurnChange } from './lastTurns.js'
import type { TableBoard as Board } from './tableBoard.js'

const STOCK = new PyramidStock(5, 6)
const PIECES = {
    factionOf: (id: number) => STOCK.factionOf(id),
    sizeOf: (id: number) => STOCK.sizeOf(id)
}

const { North, East } = Facing
type At = [id: number, x: number, y: number, facing?: Facing]

function board(pyramids: At[], territories: [x: number, y: number, cardId: number][] = []): Board {
    return {
        pyramids: pyramids.map(([id, x, y, facing = North]) => ({ id, x, y, facing })),
        territories: territories.map(([x, y, cardId]) => ({ x, y, cardId }))
    }
}

function turns(...boards: [factionId: number, Board][]): TurnChange[] {
    return boards.slice(1).map(([factionId, after], index) => ({
        factionId,
        before: boards[index]![1],
        after,
        age: index
    }))
}

function summary(turnList: TurnChange[], now: Board) {
    const marks = lastTurnMarks(turnList, now, PIECES)
    return {
        pieces: marks.pieces.map(
            (mark) =>
                `${mark.pieceId} by ${mark.factionId}${mark.resized ? ` ${mark.resized}` : ''}`
        ),
        ghosts: marks.ghosts.map(
            (ghost) =>
                `${ghost.pyramid.id} ${ghost.removed ? 'removed from' : 'left'} ${ghost.pyramid.x},${ghost.pyramid.y} by ${ghost.factionId}`
        ),
        laid: marks.laid.map((mark) => `${mark.x},${mark.y} by ${mark.factionId}`),
        emptied: marks.emptied.map((mark) => `${mark.x},${mark.y} by ${mark.factionId}`)
    }
}

describe('lastTurnMarks', () => {
    it('marks a moved pyramid where it stands and where it left', () => {
        const start = board([[1, 0, 0]])
        const moved = board([[1, 1, 0]])
        expect(summary(turns([0, start], [1, moved]), moved)).toMatchObject({
            pieces: ['1 by 1'],
            ghosts: ['1 left 0,0 by 1']
        })
    })

    it('keeps one ghost for a pyramid moved twice, where it last left', () => {
        const start = board([[1, 0, 0]])
        const once = board([[1, 1, 0]])
        const twice = board([[1, 2, 0]])
        expect(summary(turns([0, start], [1, once], [2, twice]), twice)).toMatchObject({
            pieces: ['1 by 2'],
            ghosts: ['1 left 1,0 by 2']
        })
    })

    it('marks a pyramid grown or shrunk, swapped for one of the new size, with no ghost', () => {
        // Pieces 0-4 are the first colour's small pyramids, 5-9 its medium, 10-14 its large.
        const start = board([
            [1, 0, 0],
            [11, 1, 0]
        ])
        const resized = board([
            [6, 0, 0],
            [7, 1, 0]
        ])
        expect(summary(turns([0, start], [1, resized]), resized)).toMatchObject({
            pieces: ['6 by 1 grown', '7 by 1 shrunk'],
            ghosts: []
        })
    })

    it('tells a pyramid taken off the board from one moved away', () => {
        const start = board([
            [1, 0, 0],
            [2, 1, 0]
        ])
        const after = board([[2, 2, 0]])
        expect(summary(turns([0, start], [1, after]), after).ghosts).toEqual([
            '1 removed from 0,0 by 1',
            '2 left 1,0 by 1'
        ])
    })

    it('drops a mark once the pyramid is turned since, in the turn being played too', () => {
        const start = board([[1, 0, 0]])
        const made = board([
            [1, 0, 0],
            [2, 1, 0]
        ])
        const turned = board([
            [1, 0, 0],
            [2, 1, 0, East]
        ])
        expect(summary(turns([0, start], [1, made]), turned).pieces).toEqual([])
    })

    it('keeps the ghost of a destroyed pyramid when its id comes back for a new one', () => {
        const start = board([[1, 0, 0]])
        const destroyed = board([])
        const remade = board([[1, 3, 3]])
        expect(summary(turns([0, start], [1, destroyed], [2, remade]), remade)).toMatchObject({
            pieces: ['1 by 2'],
            ghosts: ['1 removed from 0,0 by 1']
        })
    })

    it('drops a ghost once the pyramid stands there again, in the turn being played too', () => {
        const start = board([[1, 0, 0]])
        const away = board([[1, 1, 0]])
        const back = board([[1, 0, 0]])
        expect(summary(turns([0, start], [1, away]), back).ghosts).toEqual([])
    })

    it('marks a territory laid, then an emptied space once it is destroyed', () => {
        const start = board([], [[0, 0, 10]])
        const laid = board(
            [],
            [
                [0, 0, 10],
                [1, 0, 11]
            ]
        )
        const destroyed = board([], [[0, 0, 10]])
        expect(summary(turns([0, start], [1, laid]), laid).laid).toEqual(['1,0 by 1'])
        expect(summary(turns([0, start], [1, laid], [2, destroyed]), destroyed)).toMatchObject({
            laid: [],
            emptied: ['1,0 by 2']
        })
    })
})

describe('finishedTurns without an action that ends turns', () => {
    let next = 0
    const act = (factionId?: number): GameAction => ({
        id: String(next++),
        gameId: 'g',
        type: 'act',
        playerId: 'p',
        source: ActionSource.User,
        ...(factionId === undefined ? {} : { factionId })
    })
    const colours = (actions: GameAction[], toPlay: number) =>
        finishedTurns(actions, { factionOf: (action) => actionFaction(action, []), toPlay }).map(
            (turn) => turn.factionId
        )

    it('ends a turn where the next colour acts, and the last once another is to play', () => {
        expect(colours([act(0), act(0), act(1), act(), act(1)], 0)).toEqual([0, 1])
        expect(colours([act(0), act(0), act(1)], 1)).toEqual([0])
    })
})
