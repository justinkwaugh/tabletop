import { afterEach, describe, expect, it, vi } from 'vitest'
import { assert, assertExists } from '@tabletop/common'
import { isBeginDawn, isScoreGame } from '@tabletop/feudum'
import { AnimationContext } from '@tabletop/frontend-components'
import { fixtureNamed, forfeitRound } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { wholeEndTable } from './endTable.js'
import type { FeudumGameSession } from './session.svelte.js'

let host: FeudumHost | undefined

const clock = () => new AnimationContext().actionTimeline.parent

afterEach(() => {
    clock()?.timeScale(1)
    host?.close()
    host = undefined
})

/** R-6.1 */
async function lastCard(fixture: string, speed: number) {
    const table = await fixtureNamed(fixture).build()
    host = table.host
    const session = await host.openSeat(table.seat)
    clock()?.timeScale(speed)
    await settled(session)
    return { game: table.host, session }
}

const scoresOf = (session: FeudumGameSession) =>
    session.gameState.players.map(({ playerId }) => session.seatPanel(playerId).ribbon.score)
const totalsOf = (session: FeudumGameSession) =>
    session.gameState.players.map(({ playerId }) =>
        Number(
            session.endTable?.rows
                .find((row) => row.playerId === playerId)
                ?.total.shown.replace('−', '-')
        )
    )

describe('R-6.2 Contract, Game end: the final scores on one page', () => {
    it(
        'the panels’ numbers and laurels keep to the table, stage by stage',
        { timeout: 30_000 },
        async () => {
            const { game, session } = await lastCard('end-stages', 6)
            const sent = forfeitRound(game)
            const seen = new Set<string>()
            while (session.endWinners.length === 0) {
                const { endTable } = session
                if (endTable) {
                    expect(scoresOf(session)).toEqual(totalsOf(session))
                    if (endTable.now && endTable.now !== 'dawn') {
                        for (const { playerId } of session.gameState.players) {
                            const { ribbon, cards } = session.seatPanel(playerId)
                            expect(ribbon.deciding).toBe(false)
                            expect(cards.handCount).toBeUndefined()
                        }
                    }
                    if (endTable.now) {
                        seen.add(endTable.now)
                    }
                }
                await new Promise((resolve) => setTimeout(resolve, 5))
            }
            await sent
            expect([...seen]).toEqual(['voyage', 'empire', 'shillings', 'charters'])
        }
    )

    it(
        'R-1.2 a press on the map goes to the finished screen at once',
        { timeout: 30_000 },
        async () => {
            const { game, session } = await lastCard('end-stages', 4)
            const sent = forfeitRound(game)
            await vi.waitFor(() => expect(session.endTable?.now).toBe('voyage'), {
                timeout: 20_000,
                interval: 5
            })
            expect(session.endWinners).toEqual([])
            session.endSteps()
            const finished = game.actions.find((action) => isScoreGame(action))
            assert(isScoreGame(finished) && finished.metadata, 'The game was scored')
            expect(session.endWinners).toEqual(finished.metadata.winners)
            expect(session.endTable?.now).toBeUndefined()
            expect(session.stageTabs).toEqual([])
            for (const { playerId, score } of finished.metadata.sheet) {
                expect(session.seatPanel(playerId).ribbon).toMatchObject({
                    score,
                    won: finished.metadata.winners.includes(playerId)
                })
            }
            const table = session.endTable
            await sent
            await settled(session)
            const { gameEnd } = session
            assertExists(gameEnd, 'The state shows the end')
            expect(session.endTable).toEqual(wholeEndTable(gameEnd))
            expect(session.endTable).toEqual(table)
        }
    )

    it(
        'R-1.2 word of the Actions it shows, late or once more, leaves the scores playing; a new one ends them',
        { timeout: 30_000 },
        async () => {
            const { game, session } = await lastCard('end-stages', 4)
            const { myPlayerId: seat } = session
            assertExists(seat, 'A seat sees it')
            const sent = forfeitRound(game)
            await vi.waitFor(() => expect(session.stageTabs).not.toEqual([]), {
                timeout: 20_000,
                interval: 5
            })
            await game.tellOf(seat, game.actions.length - 1)
            await game.tellOf(seat, game.actions.length - 2)
            expect(session.endTable?.now).toBe('voyage')
            expect(session.stageTabs).not.toEqual([])
            expect(session.endWinners).toEqual([])
            await game.tellOf(seat, game.actions.length)
            expect(session.endTable?.now).toBeUndefined()
            expect(session.endWinners).toHaveLength(1)
            expect(session.stageTabs).toEqual([])
            expect(session.endPurses).toBeUndefined()
            expect(session.flightAnimator.flights).toEqual([])
            await sent
            await settled(session)
            expect(session.flightAnimator.flights).toEqual([])
            expect(session.endWinners).toHaveLength(1)
        }
    )

    it(
        'R-4.12.3 with a seat still to collect the last dawn’s vp are in the panels, and no table stands',
        { timeout: 30_000 },
        async () => {
            const { game, session } = await lastCard('end-stages-collect', 20)
            await forfeitRound(game)
            await settled(session)
            await vi.waitFor(() => expect(session.endTable).toBeUndefined(), { timeout: 4000 })
            expect(game.actions.some((action) => isBeginDawn(action))).toBe(true)
            const loaded = await game.openSeat(game.order[0])
            await settled(loaded)
            for (const page of [session, loaded]) {
                expect(page.endTable).toBeUndefined()
                expect(page.dawnTable).toBeUndefined()
                expect(scoresOf(page)).toEqual(game.state.players.map(({ score }) => score))
            }
        }
    )
})
