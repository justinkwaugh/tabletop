import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import {
    ActionType,
    Call,
    GameKind,
    ScoreKind,
    Side,
    type EndHand,
    type HandResult,
    type PlayCard,
    type ScoreItem
} from '@tabletop/doppelkopf'
import { describeAction } from './actionDescription.js'
import { historyEntries } from './history.js'
import { scoreSheet } from './scoreSheet.js'
import { pointsTo, resultTitle, scoreItemText, scoringSide } from './scoreText.js'

const names = { name: (playerId: string) => playerId.toUpperCase() }

const result: HandResult = {
    contract: { kind: GameKind.Normal },
    rePlayerIds: ['a', 'c'],
    solo: false,
    points: { [Side.Re]: 100, [Side.Kontra]: 140 },
    tricks: { [Side.Re]: 5, [Side.Kontra]: 7 },
    winner: Side.Kontra,
    items: [],
    value: -2,
    announcements: [],
    scoreChanges: { a: -2, b: 2, c: -2, d: 2 }
}

const text = (item: Omit<ScoreItem, 'points'>) => scoreItemText({ ...item, points: 1 }, names)

describe('a line of the score', () => {
    it('says what earned it', () => {
        const re = Side.Re
        expect(text({ kind: ScoreKind.Won, side: re })).toBe('Re won')
        expect(text({ kind: ScoreKind.HeldUnder, side: re, call: Call.No60 })).toBe(
            'Kontra under 60'
        )
        expect(
            text({ kind: ScoreKind.Announced, side: re, call: Call.Side, caller: Side.Kontra })
        ).toBe('Kontra announced')
        expect(text({ kind: ScoreKind.Announced, side: re, call: Call.No90, caller: re })).toBe(
            'Re announced no 90'
        )
        expect(text({ kind: ScoreKind.Defied, side: re, call: Call.No30 })).toBe(
            'Re took 60 against no 30'
        )
        expect(text({ kind: ScoreKind.FoxCaught, side: re, playerId: 'a' })).toBe('Fox caught (A)')
    })

    it('counts for the winners, and against them when it is the other side’s', () => {
        const fox: ScoreItem = { kind: ScoreKind.FoxCaught, side: Side.Re, points: 1 }
        expect(pointsTo(fox, scoringSide(result))).toBe(-1)
        expect(scoringSide({ ...result, winner: undefined, value: 1 })).toBe(Side.Re)
    })
})

describe('a hand’s result', () => {
    it('names the winners, and any game but a normal one', () => {
        expect(resultTitle(result)).toBe('Kontra won')
        const contract = (kind: GameKind) => ({ kind, playerId: 'a' })
        expect(resultTitle({ ...result, solo: true })).toBe('Kontra won (silent Hochzeit)')
        expect(resultTitle({ ...result, solo: true, contract: contract(GameKind.Queens) })).toBe(
            'Kontra won (Queen solo)'
        )
        expect(resultTitle({ ...result, contract: contract(GameKind.Hochzeit) })).toBe(
            'Kontra won (Hochzeit)'
        )
        expect(resultTitle({ ...result, solo: true, contract: contract(GameKind.Hochzeit) })).toBe(
            'Kontra won (Hochzeit, alone)'
        )
        expect(resultTitle({ ...result, winner: undefined })).toBe('Nobody won')
    })
})

const action = { gameId: 'g', source: ActionSource.User }
const play = (id: string, playerId: string, trickWinnerId?: string): PlayCard => ({
    ...action,
    id,
    playerId,
    type: ActionType.PlayCard,
    cardId: 'clubs-Q-1',
    metadata: trickWinnerId === undefined ? {} : { trickWinnerId }
})
const end: EndHand = { ...action, id: 'end', type: ActionType.EndHand, metadata: result }

describe('the history', () => {
    it('describes a card, with who won the trick it finished', () => {
        expect(describeAction(play('1', 'a'), names)).toBe('A played ♣D')
        expect(describeAction(play('1', 'a', 'b'), names)).toBe('A played ♣D; B won the trick')
    })

    it('describes a hand’s end', () => {
        expect(describeAction(end, names)).toBe(
            'Kontra won, 100 to 140; A and C were Re (A -2, B +2, C -2, D +2)'
        )
    })

    it('runs newest first and marks the cards that led a trick', () => {
        const entries = historyEntries([play('1', 'a', 'b'), play('2', 'b'), end], names)
        expect(entries.map((entry) => entry.key)).toEqual(['end', '2', '1'])
        expect(entries.map((entry) => entry.kind === 'action' && entry.leadsTrick)).toEqual([
            undefined,
            true,
            undefined
        ])
    })
})

describe('the score sheet', () => {
    it('lists the finished hands it knows of, and says when some are missing', () => {
        const players = [{ playerId: 'a', score: -2 }]
        expect(scoreSheet([end], players, 1)).toMatchObject({
            rows: [{ hand: 1, actionId: 'end' }],
            complete: true,
            totals: { a: -2 }
        })
        expect(scoreSheet([end], players, 3)).toMatchObject({
            rows: [{ hand: 3 }],
            complete: false
        })
    })
})
