import { describe, expect, it } from 'vitest'
import type { CardContribution, CompletedTrick } from '@tabletop/card-games'
import { AnimationContext } from '@tabletop/frontend-components'
import { ActionSource, type GameAction } from '@tabletop/common'
import { CardFlights } from './cardFlights.svelte.js'
import { CardPlaces } from './cardPlaces.js'
import { TrickAnimator, type PlayedTable } from './trickAnimator.js'
import type { ShownTrick } from './trickMotion.js'

type Deal = PlayedTable & { readonly deal: number }

const play = (playerId: string, cardId: string): CardContribution => ({ playerId, cardId })
const plays = [play('a', 'hearts-K'), play('b', 'hearts-Q'), play('c', 'hearts-J')]
const won: CompletedTrick = { plays, winnerId: 'a' }
const lead = play('a', 'hearts-10')
const action: GameAction = {
    id: 'action',
    gameId: 'game',
    type: 'play',
    source: ActionSource.User
}

const table = (plays: CardContribution[], tricks: CompletedTrick[] = [], deal = 1): Deal => ({
    trick: { leaderId: 'a', plays },
    tricks,
    activePlayerIds: ['a'],
    deal
})

async function presented(from: Deal, to: Deal, action?: GameAction, keeps = true) {
    const shown: { trick: ShownTrick; state: Deal }[] = []
    const places = new CardPlaces()
    const flights = new CardFlights(
        places,
        { cardHeight: 1.5, seatCard: 30, handCard: 90 },
        () => false
    )
    const animator = new TrickAnimator<Deal>(places, flights, {
        present: (trick, state) => shown.push({ trick, state }),
        keepsTricks: () => keeps,
        dealOf: ({ deal }) => deal
    })
    const animationContext = new AnimationContext()
    await animator.onGameStateChange({
        from,
        to,
        ...(action ? { action } : {}),
        animationContext
    })
    return shown
}

describe('the state a shown trick belongs to', () => {
    it('is the one a history step ends on, when it lands on a won trick', async () => {
        const auction = table([])
        const after = table([], [won])
        expect(await presented(auction, after)).toEqual([
            { trick: { plays: [], won }, state: after }
        ])
    })

    it.each([true, false])('is the one a played card completes it in (kept: %s)', async (keeps) => {
        const after = table([], [won])
        const [shown] = await presented(table(plays.slice(0, 2)), after, action, keeps)
        expect(shown?.trick.won).toEqual(won)
        expect(shown?.state).toBe(after)
    })

    it('is the one before, when the change takes the trick away', async () => {
        const before = table([], [won])
        const [next] = await presented(before, table([lead], [won]), action)
        expect(next).toEqual({ trick: { plays: [lead], won }, state: before })
        const [dealt] = await presented(before, table([], [], 2), action)
        expect(dealt).toEqual({ trick: { plays: [], won }, state: before })
    })
})
