import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import { ActionType, cardTurnSeat, MachineState } from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CardRestSeconds } from '$lib/animators/cardEndAnimator.svelte.js'
import { fixtureNamed, type FixtureName } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { grownOf, litPiece, openGuildFunction, pickCard } from '$lib/testing/sessionSteps.js'
import { pawnTarget } from './boardOffer.js'
import type { FeudumGameSession } from './session.svelte.js'

const RestMs = CardRestSeconds * 1000

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

async function opened(name: FixtureName) {
    const built = await fixtureNamed(name).build()
    host = built.host
    const session = await built.host.openSeat(built.seat)
    flushSync()
    return { host: built.host, seat: built.seat, session }
}

const typesSent = (table: { host: FeudumHost; seat: string }) =>
    (table.host.sent.get(table.seat) ?? []).map(({ type }) => type)

function expectNothingToPress(session: FeudumGameSession) {
    expect(session.cardSent).toBe(true)
    expect(session.playedControls).toBeUndefined()
    expect(session.boardPopup).toBeUndefined()
    expect([...session.boardOffer.targets.values()].filter(({ role }) => role === 'lit')).toEqual(
        []
    )
    expect(session.boardOffer.dimsRest).toBe(false)
    const tray = session.actionPanel.blocks.filter(({ stands }) => stands === 'tray')
    expect(tray.every(({ spent }) => spent)).toBe(true)
}

async function oneGoodLeft() {
    const table = await opened('guild-merchant-trade-members')
    const { session } = table
    await openGuildFunction(session, 'merchant', 'trade')
    const lit = (good: string) => {
        const piece = grownOf(session).trade?.pieces.find(
            ({ press, label }) => press && label.startsWith(`${good},`)
        )
        assertExists(piece, `${good} is lit`)
        return litPiece(session, piece.id)
    }
    for (const good of ['Iron', 'Iron']) {
        await session.pressGrown(lit(good).press)
        flushSync()
    }
    return { ...table, last: lit('Wood') }
}

describe('Contract, Playing a card: the press that ends a card', () => {
    it('S40a R-4.6.3 a trade’s third good sends one Action, and nothing of the card is left to press', async () => {
        const { session, last, ...table } = await oneGoodLeft()
        expect(typesSent(table)).toEqual([])
        expect(session.playedControls?.done).toBe('Done')
        expect(session.cardSent).toBe(false)
        const sent = session.pressGrown(last.press)
        flushSync()
        expectNothingToPress(session)
        await sent
        await settled(session)
        expect(typesSent(table)).toEqual([ActionType.GuildAction])
        expect(session.cardSent).toBe(false)
    })

    it.each([
        ['S22 R-3.12-H1 with Reinforcements, its Knight’s press', true],
        ['R-3.12-H1 with Reinforcements turned down', false]
    ])('a Tax: %s sends it', async (_, collects) => {
        const { session, ...table } = await opened('cards-tax-knight')
        pickCard(session, 'tax')
        flushSync()
        expect(session.playedControls?.forfeit).toBe('Forfeit')
        expect(session.cardSent).toBe(false)
        const knight = table.host.state.players
            .find(({ playerId }) => playerId === table.seat)
            ?.pawns.find(({ character, spaceId }) => character === 'knight' && spaceId)
        assertExists(knight, 'R-3.12-H1 The Knight stands on the board')
        const target = pawnTarget(table.seat, knight.n)
        const sent = collects
            ? session.pressBoardTarget(target)
            : session.declineBoardTarget(target)
        flushSync()
        expectNothingToPress(session)
        await sent
        await settled(session)
        expect(typesSent(table)).toEqual([ActionType.Tax])
        expect(table.host.sent.get(table.seat)?.[0]).toMatchObject({ collect: collects })
    })

    it('a send the server turns down brings back what was there', async () => {
        const { session, last, host: table } = await oneGoodLeft()
        vi.spyOn(console, 'error').mockImplementation(() => undefined)
        table.refuseNext()
        await session.pressGrown(last.press)
        await settled(session)
        expect(session.cardSent).toBe(false)
        expect(session.playedControls?.done).toBe('Done')
    })
})

const darkCards = (session: FeudumGameSession) =>
    session.playedSlot.filter(({ done }) => done).map(({ kind }) => kind)

describe('Contract, Playing a card: the rest', () => {
    async function timed(session: FeudumGameSession, act: () => Promise<unknown>) {
        const started = performance.now()
        await act()
        await settled(session)
        return performance.now() - started
    }

    async function restingNow(session: FeudumGameSession) {
        await vi.waitFor(() => expect(session.cardEnds.resting).toBe(true))
        flushSync()
    }

    it('the card goes dark when it is done, and the next turn shows half a second after', async () => {
        const { session, seat } = await opened('cards-tax-knight')
        session.cardEnds.table()
        pickCard(session, 'tax')
        flushSync()
        expect(darkCards(session)).toEqual([])
        const sent = timed(session, () => session.forfeitTurnCard())
        await restingNow(session)
        expect(darkCards(session)).toEqual(['tax'])
        expect(session.seatPanel(seat).cards.played.at(-1)).toMatchObject({
            kind: 'tax',
            ended: true
        })
        expect(cardTurnSeat(session.gameState)).toBe(seat)
        expect(await sent).toBeGreaterThanOrEqual(RestMs - 50)
        expect(cardTurnSeat(session.gameState)).not.toBe(seat)
        expect(darkCards(session)).toEqual([])
    })

    it('R-4.4.1 the card that drew writs is not dark until the keep is sent', async () => {
        const { session, ...table } = await opened('cards-explore-no-iron')
        session.cardEnds.table()
        const seen = new Set<string>()
        const watch = async (act: Promise<unknown>) => {
            let going = true
            void settled(session).then(() => (going = false))
            while (going) {
                for (const kind of darkCards(session)) {
                    seen.add(kind)
                }
                await new Promise((resolve) => setTimeout(resolve, 5))
            }
            await act
        }
        await watch(session.playTurnCard('explore'))
        expect(session.writFan?.card).toBe('explore')
        expect([...seen]).toEqual([])
        const [writ] = session.writFan?.writs ?? []
        assertExists(writ, 'R-4.4.1 A writ is dealt')
        await watch(session.pressWrit(writ.writId))
        expect([...seen]).toEqual(['explore'])
        expect(typesSent(table)).toEqual([ActionType.Explore, ActionType.KeepWrits])
    })

    it.each([
        {
            what: 'R-4.4.1 the writs an Explore drew',
            fixture: 'cards-explore-no-iron',
            kind: 'explore',
            waits: MachineState.KeepingWrits,
            move: { type: ActionType.Explore, revealsInfo: true }
        },
        {
            what: 'R-3.14.1 the defender’s answer to a Conquer',
            fixture: 'conquer-asks',
            kind: 'conquer',
            waits: MachineState.AwaitingDefence,
            move: {
                type: ActionType.Conquer,
                spaceId: 'space.forest.2',
                target: { kind: 'pawn', n: 1 },
                revealsInfo: true
            }
        }
    ] as const)(
        'R-3.3 the first of two cards is not dark while it waits for $what',
        async ({ fixture, kind, waits, move }) => {
            const { host: table, seat } = await fixtureNamed(fixture).build()
            host = table
            table.edit((state) => {
                state.getPlayerState(seat).pouch = 'sulfur'
            })
            const session = await table.openSeat(seat)
            const pawnOf = table.state.players.find(
                ({ playerId, pawns }) =>
                    playerId !== seat && pawns.some(({ spaceId }) => spaceId === 'space.forest.2')
            )?.playerId
            await table.send(seat, {
                ...move,
                ...('target' in move ? { target: { ...move.target, playerId: pawnOf } } : {}),
                secondCard: true
            })
            await settled(session)
            expect(session.gameState.machineState).toBe(waits)
            expect(session.gameState.getPlayerState(seat).played.at(-1)?.kind).toBe(kind)
            expect(darkCards(session)).toEqual([])
            if (waits === MachineState.KeepingWrits) {
                const [writ] = session.writFan?.writs ?? []
                assertExists(writ, 'R-4.4.1 A writ is dealt')
                await session.pressWrit(writ.writId)
                await settled(session)
                expect(session.gameState.machineState).toBe(MachineState.PlayingCards)
                expect(darkCards(session)).toEqual([kind])
            }
        }
    )

    it('another seat sees the same card go dark, with the same rest', async () => {
        const table = await fixtureNamed('cards-tax-knight').build()
        host = table.host
        const { seat } = table
        const other = host.order.find((playerId) => playerId !== seat)
        assertExists(other, 'Another seat plays')
        const watcher = await host.openSeat(other)
        watcher.cardEnds.table()
        const sent = timed(watcher, () =>
            table.host.send(seat, { type: ActionType.ForfeitCard, kind: 'tax' })
        )
        await restingNow(watcher)
        expect(watcher.seatPanel(seat).cards.played.at(-1)).toMatchObject({ ended: true })
        expect(darkCards(watcher)).toEqual([])
        expect(await sent).toBeGreaterThanOrEqual(RestMs - 50)
        expect(watcher.seatPanel(seat).cards.played.at(-1)).not.toHaveProperty('ended')
    })

    it('the next Action’s coming ends the rest', async () => {
        const table = await fixtureNamed('cards-tax-knight').build()
        host = table.host
        const { seat } = table
        const others = host.order.filter((playerId) => playerId !== seat)
        const [watching] = others
        const watcher = await host.openSeat(watching)
        watcher.cardEnds.table()
        const started = performance.now()
        const first = table.host.send(seat, { type: ActionType.ForfeitCard, kind: 'tax' })
        await restingNow(watcher)
        const next = cardTurnSeat(table.host.state)
        assertExists(next, 'R-3.2 The turn passes on')
        const [kind] = table.host.state.players.find((one) => one.playerId === next)?.hand ?? []
        const second = table.host.send(next, { type: ActionType.ForfeitCard, kind })
        await vi.waitFor(() => expect(cardTurnSeat(watcher.gameState)).toBe(next))
        expect(performance.now() - started).toBeLessThan(RestMs - 100)
        await Promise.all([first, second])
        await settled(watcher)
        expect(cardTurnSeat(watcher.gameState)).not.toBe(next)
    })

    it('nothing is sent unasked: through the rest and after it, only the press’s Action', async () => {
        const { session, ...table } = await opened('cards-tax-knight')
        session.cardEnds.table()
        pickCard(session, 'tax')
        const sent = session.forfeitTurnCard()
        await restingNow(session)
        session.endRest()
        await sent
        await settled(session)
        await new Promise((resolve) => setTimeout(resolve, RestMs))
        expect(typesSent(table)).toEqual([ActionType.ForfeitCard])
    })
})
