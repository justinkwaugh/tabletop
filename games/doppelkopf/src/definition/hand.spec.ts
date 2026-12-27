import { describe, expect, it } from 'vitest'
import { isDealHand } from '../actions/dealHand.js'
import { isEndHand } from '../actions/endHand.js'
import { isPlayCard } from '../actions/playCard.js'
import { isClubQueen } from '../components/cards.js'
import { Call, Side } from '../model/announcements.js'
import {
    playLegalCard,
    playOutHand,
    playTricks,
    setHands,
    startTestGame,
    type TestSession
} from '../util/testHelper.js'
import { ActionType } from './actions.js'
import { TimesAround } from './config.js'
import { MachineState } from './states.js'

function lastResult(session: TestSession) {
    return session.actions.findLast(isEndHand)?.metadata
}

// Forehand and the third seat are Re.
function dealKnownSides(session: TestSession) {
    setHands(session, [['clubs-Q-1'], [], ['clubs-Q-2'], []])
    const [p0, p1, p2, p3] = session.hydrated().seats()
    return { p0, p1, p2, p3 }
}

describe('dealing', () => {
    it.each([
        [false, 12],
        [true, 10]
    ])(
        'without nines %s: %i cards each, led by the player after the dealer',
        (withoutNines, size) => {
            const session = startTestGame({ withoutNines })
            expect(session.state.players.map((player) => player.handCount)).toEqual(
                Array(4).fill(size)
            )
            expect(new Set(session.state.players.flatMap((player) => player.hand ?? [])).size).toBe(
                size * 4
            )
            expect(session.activePlayerId()).toBe(session.hydrated().forehandId())
        }
    )

    it('passes the deal on after each hand', () => {
        const session = startTestGame()
        const forehand = session.hydrated().forehandId()
        playOutHand(session)
        expect(session.state.dealerId).toBe(forehand)
        expect(session.actions.some(isDealHand)).toBe(true)
        expect(session.state.tricks).toEqual([])
    })
})

describe('play', () => {
    it('gives the lead to the winner of the last trick', () => {
        const session = startTestGame()
        playTricks(session, 1)
        expect(session.activePlayerId()).toBe(session.state.tricks[0].winnerId)
    })

    it('refuses a card out of turn or out of suit', () => {
        const session = startTestGame()
        setHands(session, [['clubs-A-1'], ['clubs-K-1', 'spades-A-1'], [], []])
        const [p0, p1, p2] = session.hydrated().seats()
        expect(() =>
            session.act(p2, ActionType.PlayCard, { cardId: session.hand(p2)[0] })
        ).toThrow()
        session.act(p0, ActionType.PlayCard, { cardId: 'clubs-A-1' })
        expect(() => session.act(p1, ActionType.PlayCard, { cardId: 'spades-A-1' })).toThrow()
    })

    it.each([
        [true, 1],
        [false, 0]
    ])('with second Dulle wins %s, seat %i takes both', (secondDulleWins, seat) => {
        const session = startTestGame({ secondDulleWins })
        setHands(session, [['hearts-10-1'], ['hearts-10-2'], ['clubs-Q-1'], ['clubs-Q-2']])
        const seats = session.hydrated().seats()
        for (const cardId of ['hearts-10-1', 'hearts-10-2', 'clubs-Q-1', 'clubs-Q-2']) {
            session.play(cardId)
        }
        expect(session.state.tricks[0].winnerId).toBe(seats[seat])
    })

    it('lets the first Dulle win the last trick', () => {
        const session = startTestGame()
        const last = ['hearts-10-1', 'hearts-10-2', 'clubs-Q-1', 'clubs-Q-2']
        const seats = session.hydrated().seats()
        playTricks(session, 11)
        const leader = session.activePlayerId()
        const order = [
            ...seats.slice(seats.indexOf(leader)),
            ...seats.slice(0, seats.indexOf(leader))
        ]
        session.edit((state) => {
            order.forEach((playerId, index) => {
                const player = state.players.find((candidate) => candidate.playerId === playerId)
                if (player) player.hand = [last[index]]
            })
        })
        for (const cardId of last) {
            session.play(cardId)
        }
        const finalPlay = session.actions.findLast(isPlayCard)
        expect(finalPlay?.metadata?.trickWinnerId).toBe(leader)
    })
})

describe('sides', () => {
    it('follow the Queens of Clubs, and stay secret until shown', () => {
        const session = startTestGame()
        const { p0, p1, p2 } = dealKnownSides(session)
        const before = session.hydrated()
        expect(before.sideOf(p0)).toBe(Side.Re)
        expect(before.sideOf(p1)).toBe(Side.Kontra)
        expect(before.publicSideOf(p0)).toBeUndefined()
        session.play('clubs-Q-1')
        expect(session.hydrated().publicSideOf(p0)).toBe(Side.Re)
        expect(session.hydrated().publicSideOf(p1)).toBeUndefined()
        session.announce(p2, Call.Side)
        expect(session.hydrated().publicSideOf(p2)).toBe(Side.Re)
        expect(session.hydrated().publicSideOf(p1)).toBe(Side.Kontra)
    })

    it('leave a player with both Queens alone, scored as a solo', () => {
        const session = startTestGame()
        setHands(session, [['clubs-Q-1', 'clubs-Q-2'], [], [], []])
        const [p0] = session.hydrated().seats()
        playOutHand(session)
        const result = lastResult(session)
        expect(result).toMatchObject({ rePlayerIds: [p0], solo: true })
        expect(Math.abs(result?.scoreChanges[p0] ?? 0)).toBe(Math.abs(result?.value ?? 0) * 3)
    })
})

describe('announcing', () => {
    it('may be done off turn, and leaves the turn where it was', () => {
        const session = startTestGame()
        const { p0, p1 } = dealKnownSides(session)
        expect(session.validActions(p1)).toEqual([ActionType.Announce])
        const turns = session.state.turnManager.series.length
        session.announce(p1, Call.Side)
        expect(session.activePlayerId()).toBe(p0)
        expect(session.state.turnManager.series).toHaveLength(turns)
        expect(session.state.announcements).toEqual([
            { playerId: p1, side: Side.Kontra, call: Call.Side, cardsInHand: 12 }
        ])
        playLegalCard(session)
        expect(session.activePlayerId()).toBe(p1)
    })

    it('must be on time', () => {
        const session = startTestGame()
        const { p0, p1 } = dealKnownSides(session)
        playTricks(session, 1)
        session.announce(p0, Call.Side)
        playTricks(session, 1)
        expect(session.validActions(p1)).toContain(ActionType.Announce)
        expect(() => session.announce(p1, Call.No90)).toThrow()
        playTricks(session, 1)
        expect(() => session.announce(p1, Call.Side)).toThrow()
    })

    it('counts in the score', () => {
        const session = startTestGame()
        const { p1 } = dealKnownSides(session)
        session.announce(p1, Call.Side)
        playOutHand(session)
        const items = lastResult(session)?.items ?? []
        expect(items).toContainEqual(
            expect.objectContaining({ kind: 'announced', call: Call.Side, caller: Side.Kontra })
        )
        expect(session.state.announcements).toEqual([])
    })
})

describe('a whole game', () => {
    it.each([false, true])(
        'always pays out to nothing overall (without nines %s)',
        (withoutNines) => {
            const session = startTestGame({
                timesAround: TimesAround.Two,
                compulsorySolo: false,
                withoutNines
            })
            while (session.state.machineState !== MachineState.EndOfGame) {
                playOutHand(session)
            }
            const results = session.actions.filter(isEndHand).map((action) => action.metadata)
            expect(results).toHaveLength(8)
            for (const result of results) {
                const changes = Object.values(result?.scoreChanges ?? {})
                expect(changes.reduce((sum, change) => sum + change, 0)).toBe(0)
                expect((result?.points.re ?? 0) + (result?.points.kontra ?? 0)).toBe(240)
            }
            const best = Math.max(...session.state.players.map((player) => player.score))
            for (const player of session.state.players) {
                expect(session.state.winningPlayerIds.includes(player.playerId)).toBe(
                    player.score === best
                )
            }
        }
    )

    it('finds the Re side from the Queens played', () => {
        const session = startTestGame()
        const holders = session.state.players
            .filter((player) => player.hand?.some(isClubQueen))
            .map((player) => player.playerId)
        playOutHand(session)
        expect(lastResult(session)?.rePlayerIds.toSorted()).toEqual(holders.toSorted())
    })
})
