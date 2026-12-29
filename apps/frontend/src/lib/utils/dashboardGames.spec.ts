import { describe, expect, it } from 'vitest'
import {
    GameCategory,
    GameStatus,
    PlayerStatus,
    PlayerVoteKind,
    type Game,
    type UndoVote
} from '@tabletop/common'
import {
    anyGameAwaitsUser,
    awaitedFromUser,
    isTurnAwaitedByOthers,
    nextTurnGame
} from './dashboardGames'

const opponent = {
    id: 'opponent',
    userId: 'other',
    name: 'Opponent',
    status: PlayerStatus.Joined,
    isHuman: true
}

function solo(id: string): Game {
    return { ...game(id), players: game(id).players.slice(0, 1) }
}

function game(id: string, overrides: Partial<Game> = {}): Game {
    return {
        id,
        name: id,
        typeId: 'test',
        ownerId: 'user',
        status: GameStatus.Started,
        isPublic: false,
        deleted: false,
        hotseat: false,
        config: {},
        createdAt: new Date('2026-09-01'),
        activePlayerIds: ['player'],
        winningPlayerIds: [],
        players: [
            {
                id: 'player',
                userId: 'user',
                name: 'Player',
                status: PlayerStatus.Joined,
                isHuman: true
            },
            opponent
        ],
        ...overrides
    }
}

describe('next turn navigation', () => {
    it('cycles through other games and wraps regardless of input order', () => {
        const games = [game('c'), game('a'), game('b')]
        expect(nextTurnGame(games, 'a', 'user')?.id).toBe('b')
        expect(nextTurnGame(games.toReversed(), 'b', 'user')?.id).toBe('c')
        expect(nextTurnGame(games, 'c', 'user')?.id).toBe('a')
    })

    it('continues the cycle after the current game stops needing a turn', () => {
        const games = [game('a'), game('b', { activePlayerIds: [] }), game('c')]
        expect(nextTurnGame(games, 'b', 'user')?.id).toBe('c')
    })

    it('has no destination when only the current game needs a turn', () => {
        expect(nextTurnGame([game('a')], 'a', 'user')).toBeUndefined()
        expect(nextTurnGame([], 'a', 'user')).toBeUndefined()
    })

    it('excludes hotseat, solo, exploration, finished games and other players’ turns', () => {
        const games = [
            game('a'),
            game('b', { hotseat: true }),
            solo('s'),
            game('c', { category: GameCategory.Exploration }),
            game('d', { status: GameStatus.Finished }),
            game('e', { activePlayerIds: ['opponent'] })
        ]
        expect(nextTurnGame(games, 'a', 'user')).toBeUndefined()
        expect(nextTurnGame(games, 'outside', 'spectator')).toBeUndefined()
        expect(nextTurnGame(games, 'outside')).toBeUndefined()
    })
})

describe('turn that others wait for', () => {
    it('is the user’s turn only in a started game that others play in where they are active', () => {
        expect(isTurnAwaitedByOthers(game('a'), 'user')).toBe(true)
        expect(isTurnAwaitedByOthers(game('a', { hotseat: true }), 'user')).toBe(false)
        expect(isTurnAwaitedByOthers(solo('a'), 'user')).toBe(false)
        expect(isTurnAwaitedByOthers(game('a', { activePlayerIds: ['opponent'] }), 'user')).toBe(
            false
        )
        expect(isTurnAwaitedByOthers(game('a'), 'spectator')).toBe(false)
        expect(isTurnAwaitedByOthers(game('a'))).toBe(false)
    })
})

describe('any game awaits the user', () => {
    it('counts started games that others play in, outside Exploration', () => {
        const waiting = [game('mine'), game('theirs', { activePlayerIds: ['opponent'] })]
        expect(anyGameAwaitsUser(waiting, 'user')).toBe(true)
        expect(anyGameAwaitsUser(waiting.slice(1), 'user')).toBe(false)
        expect(anyGameAwaitsUser([game('a', { hotseat: true })], 'user')).toBe(false)
        expect(anyGameAwaitsUser([solo('a')], 'user')).toBe(false)
        expect(anyGameAwaitsUser([game('a', { category: GameCategory.Exploration })], 'user')).toBe(
            false
        )
        expect(anyGameAwaitsUser([game('a', { status: GameStatus.Finished })], 'user')).toBe(false)
        expect(anyGameAwaitsUser(waiting)).toBe(false)
    })
})

describe('awaited from the user', () => {
    const vote = (approvingPlayerIds: string[]): UndoVote => ({
        id: 'v',
        kind: PlayerVoteKind.Undo,
        initiatorPlayerId: 'opponent',
        targetActionId: 'a',
        targetActionIndex: 0,
        approvingPlayerIds
    })

    it('is an answer while an undo request needs it, ahead of the turn', () => {
        expect(awaitedFromUser(game('a'), 'user')).toBe('turn')
        expect(awaitedFromUser(game('a', { vote: vote(['opponent']) }), 'user')).toBe('answer')
        expect(
            awaitedFromUser(
                game('a', { activePlayerIds: ['opponent'], vote: vote(['opponent']) }),
                'user'
            )
        ).toBe('answer')
        expect(awaitedFromUser(game('a', { vote: vote(['opponent', 'player']) }), 'user')).toBe(
            'turn'
        )
        expect(
            awaitedFromUser(game('a', { vote: vote(['opponent']) }), 'spectator')
        ).toBeUndefined()
    })

    it('counts a game held up on the user as waiting for them', () => {
        const games = [
            game('a'),
            game('b', { activePlayerIds: ['opponent'], vote: vote(['opponent']) })
        ]
        expect(nextTurnGame(games, 'a', 'user')?.id).toBe('b')
    })
})
