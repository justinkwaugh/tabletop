import { describe, expect, it } from 'vitest'
import { Call, Side, type Announcement } from './announcements.js'
import { ScoreKind, scoreHand, type ScoreItem } from './handScoring.js'
import type { CompletedTrick } from './tricks.js'

const PlayerIds = ['re1', 'kontra1', 're2', 'kontra2']
const RePlayerIds = ['re1', 're2']

// Card points that add up from aces (11), tens (10), kings (4), queens (3), jacks (2) and nines.
const Worth = [
    [11, 'clubs-A-1'],
    [10, 'clubs-10-1'],
    [4, 'clubs-K-1'],
    [3, 'spades-Q-1'],
    [2, 'spades-J-1']
] as const

// Tricks worth exactly `points` in all, none of them a Doppelkopf, won by `winnerId`. The cards
// repeat as needed: scoring only adds them up.
function tricksWorth(points: number, winnerId: string): CompletedTrick[] {
    const cards: string[] = []
    let left = points
    while (left > 0) {
        const fits = Worth.filter(([worth]) => worth <= left && left - worth !== 1)
        const [worth, cardId] = fits[0]
        cards.push(cardId)
        left -= worth
    }
    const tricks: CompletedTrick[] = []
    while (cards.length > 0) {
        const taken = cards.splice(0, 3)
        tricks.push({
            winnerId,
            plays: PlayerIds.map((playerId, index) => ({
                playerId,
                cardId: taken[index] ?? 'clubs-9-1'
            }))
        })
    }
    return tricks
}

const call = (side: Side, name: Call): Announcement => ({
    playerId: side === Side.Re ? 're1' : 'kontra1',
    side,
    call: name,
    cardsInHand: 11
})

const Re = call(Side.Re, Call.Side)
const Kontra = call(Side.Kontra, Call.Side)

function score(
    rePoints: number,
    announcements: Announcement[] = [],
    rePlayerIds: string[] = RePlayerIds
) {
    return scoreHand({
        tricks: [...tricksWorth(rePoints, 're1'), ...tricksWorth(240 - rePoints, 'kontra1')],
        announcements,
        rePlayerIds,
        playerIds: PlayerIds
    })
}

const describeItem = ({ kind, side, points, call: name }: ScoreItem) =>
    [kind, name, side, points].filter((part) => part !== undefined).join(' ')

describe('who wins (TSR 7.1)', () => {
    it.each([
        ['nothing said', [], 121, Side.Re],
        ['nothing said', [], 120, Side.Kontra],
        ['only Re', [Re], 120, Side.Kontra],
        ['only Kontra', [Kontra], 120, Side.Re],
        ['only Kontra', [Kontra], 119, Side.Kontra],
        ['both', [Re, Kontra], 120, Side.Kontra],
        ['Re no 90', [call(Side.Re, Call.No90)], 151, Side.Re],
        ['Re no 90', [call(Side.Re, Call.No90)], 150, Side.Kontra],
        ['Kontra no 60', [call(Side.Kontra, Call.No60)], 60, Side.Re],
        ['Kontra no 60', [call(Side.Kontra, Call.No60)], 59, Side.Kontra],
        ['both no 90', [call(Side.Re, Call.No90), call(Side.Kontra, Call.No90)], 130, undefined]
    ])('%s: %j, Re with %i', (_name, announcements, points, winner) => {
        expect(score(points, announcements).winner).toBe(winner)
    })

    it('needs every trick for a Black call', () => {
        const black = [call(Side.Re, Call.Black)]
        expect(score(240, black).winner).toBe(Side.Re)
        expect(score(238, black).winner).toBe(Side.Kontra)
        const oneEmptyTrick = scoreHand({
            tricks: [
                ...tricksWorth(240, 're1'),
                {
                    winnerId: 'kontra1',
                    plays: PlayerIds.map((playerId) => ({ playerId, cardId: 'clubs-9-1' }))
                }
            ],
            announcements: black,
            rePlayerIds: RePlayerIds,
            playerIds: PlayerIds
        })
        expect(oneEmptyTrick.winner).toBe(Side.Kontra)
    })
})

describe('what a hand is worth (TSR 7.2)', () => {
    it('pays one for a plain win, and one more against the Queens', () => {
        expect(score(130)).toMatchObject({
            value: 1,
            scoreChanges: { re1: 1, re2: 1, kontra1: -1, kontra2: -1 }
        })
        expect(score(100)).toMatchObject({
            value: -2,
            scoreChanges: { re1: -2, re2: -2, kontra1: 2, kontra2: 2 }
        })
    })

    it('pays for each step the losers are held under', () => {
        expect(score(151).value).toBe(2)
        expect(score(181).value).toBe(3)
        expect(score(211).value).toBe(4)
        expect(score(240).value).toBe(5)
    })

    it('pays the winners for everything either side announced', () => {
        const announcements = [Re, call(Side.Re, Call.No90), Kontra]
        const result = score(160, announcements)
        expect(result.items.map(describeItem)).toEqual([
            'won re 1',
            'heldUnder no90 re 1',
            'announced side re 2',
            'announced no90 re 1',
            'announced side re 2'
        ])
        expect(result.value).toBe(7)
        expect(score(140, announcements).value).toBe(-7)
    })

    it('counts the calls skipped on the way to a higher one', () => {
        expect(score(181, [call(Side.Re, Call.No60)]).value).toBe(1 + 2 + 2 + 1 + 1)
    })

    it('pays a side for defying a call by a whole step', () => {
        const result = score(125, [call(Side.Kontra, Call.No60)])
        expect(result.items.map(describeItem)).toEqual([
            'won re 1',
            'announced side re 2',
            'announced no90 re 1',
            'announced no60 re 1',
            'defied no90 re 1',
            'defied no60 re 1'
        ])
    })

    it('pays only held-under and defying points when neither side reaches its goal', () => {
        const result = score(170, [call(Side.Re, Call.No60), call(Side.Kontra, Call.No90)])
        expect(result.winner).toBeUndefined()
        expect(result.items.map(describeItem)).toEqual(['heldUnder no90 re 1', 'defied no90 re 1'])
        expect(result.value).toBe(2)
    })

    it('pays a lone Re player three times over, without extra points', () => {
        const lost = score(100, [], ['re1'])
        expect(lost).toMatchObject({
            solo: true,
            value: -1,
            scoreChanges: { re1: -3, re2: 1, kontra1: 1, kontra2: 1 }
        })
    })
})

describe('extra points (TSR 7.2.3)', () => {
    const trick = (winnerId: string, ...cardIds: string[]): CompletedTrick => ({
        winnerId,
        plays: PlayerIds.map((playerId, index) => ({ playerId, cardId: cardIds[index] }))
    })

    function extras(tricks: CompletedTrick[]) {
        return scoreHand({
            tricks: [...tricksWorth(130, 're1'), ...tricks],
            announcements: [],
            rePlayerIds: RePlayerIds,
            playerIds: PlayerIds
        }).items.filter((item) =>
            [ScoreKind.Doppelkopf, ScoreKind.FoxCaught, ScoreKind.Charlie].includes(item.kind)
        )
    }

    it('rewards a trick of 40 or more', () => {
        expect(
            extras([trick('kontra1', 'clubs-A-1', 'clubs-10-1', 'clubs-A-2', 'clubs-10-2')])
        ).toEqual([
            { kind: ScoreKind.Doppelkopf, side: Side.Kontra, points: 1, playerId: 'kontra1' }
        ])
    })

    it('rewards catching the other side’s fox, not a partner’s', () => {
        const caught = ['diamonds-A-1', 'spades-Q-1', 'diamonds-9-1', 'diamonds-9-2']
        expect(extras([trick('kontra1', ...caught)])).toEqual([
            { kind: ScoreKind.FoxCaught, side: Side.Kontra, points: 1, playerId: 'kontra1' }
        ])
        const saved = ['diamonds-A-1', 'diamonds-9-1', 'spades-Q-1', 'diamonds-9-2']
        expect(extras([trick('re2', ...saved)])).toEqual([])
    })

    it('rewards Charlie only for winning the last trick', () => {
        const charlie = trick('re1', 'clubs-J-1', 'diamonds-9-1', 'diamonds-K-1', 'diamonds-9-2')
        expect(extras([charlie])).toEqual([
            { kind: ScoreKind.Charlie, side: Side.Re, points: 1, playerId: 're1' }
        ])
        expect(
            extras([charlie, trick('re1', 'clubs-A-1', 'clubs-9-1', 'clubs-9-2', 'clubs-K-1')])
        ).toEqual([])
    })
})
