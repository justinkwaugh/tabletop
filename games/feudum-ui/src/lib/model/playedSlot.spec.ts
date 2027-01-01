import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import { ActionType, MachineState, type HydratedFeudumGameState } from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fixtureNamed, type FixtureName } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { ruleOutpost } from '$lib/testing/turnTable.js'
import { pickCard, repeatTheMove } from '$lib/testing/sessionSteps.js'
import { slotsAsPlayed } from '$lib/testing/slotsAsPlayed.js'
import { voyageTarget } from './boardOffer.js'
import type { FeudumGameSession } from './session.svelte.js'

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

async function opened(
    name: FixtureName,
    arrange: (state: HydratedFeudumGameState, seat: string) => void = () => undefined
) {
    const table = await fixtureNamed(name).build()
    host = table.host
    table.host.edit((state) => arrange(state, table.seat))
    const session = await table.host.openSeat(table.seat)
    flushSync()
    return { host: table.host, seat: table.seat, session }
}

const sulfurIn = (state: HydratedFeudumGameState, seat: string) => {
    state.getPlayerState(seat).pouch = 'sulfur'
}

const slotOf = (session: FeudumGameSession) =>
    session.playedSlot.map(
        ({ kind, done, active }) => `${kind} ${done ? 'dark' : active ? 'in play' : 'waits'}`
    )

const slotTextOf = (session: FeudumGameSession) => slotOf(session).join()

async function keepAWrit(session: FeudumGameSession) {
    const [writ] = session.writFan?.writs ?? []
    assertExists(writ, 'R-4.4.1 A writ is dealt')
    await session.pressWrit(writ.writId)
    await settled(session)
    flushSync()
}

describe('Contract, Playing a card: the slot until the turn passes', () => {
    it('before a press it holds nothing; a picked card is in play', async () => {
        const { session } = await opened('cards-tax-knight')
        expect(slotOf(session)).toEqual([])
        pickCard(session, 'tax')
        expect(slotOf(session)).toEqual(['tax in play'])
        await session.undo()
        flushSync()
        expect(slotOf(session)).toEqual([])
    })

    it('R-4.4.1 an Explore stays in play while its writs wait, and is gone with the turn', async () => {
        const { session } = await opened('cards-explore-no-iron')
        await session.playTurnCard('explore')
        await settled(session)
        flushSync()
        expect(session.gameState.machineState).toBe(MachineState.KeepingWrits)
        expect(slotOf(session)).toEqual(['explore in play'])
        await keepAWrit(session)
        expect(slotOf(session)).toEqual([])
    })

    it('R-3.14.1 a Conquer stays in play while the defender is asked', async () => {
        const { session, host: table, seat } = await opened('conquer-asks')
        const pawnOf = table.state.players.find(
            ({ playerId, pawns }) =>
                playerId !== seat && pawns.some(({ spaceId }) => spaceId === 'space.forest.2')
        )?.playerId
        assertExists(pawnOf, 'A defender stands in the forest')
        await table.send(seat, {
            type: ActionType.Conquer,
            spaceId: 'space.forest.2',
            target: { kind: 'pawn', n: 1, playerId: pawnOf },
            revealsInfo: true
        })
        await settled(session)
        flushSync()
        expect(session.gameState.machineState).toBe(MachineState.AwaitingDefence)
        expect(slotOf(session)).toEqual(['conquer in play'])
        const asked = await table.openSeat(pawnOf)
        flushSync()
        expect(slotOf(asked)).toEqual([])
    })

    it('R-3.3 the first of two waits, plays, and is dark while the second is in play', async () => {
        const { session } = await opened('undo-two-cards', sulfurIn)
        session.pressTwoCards()
        await session.playFromHand('tax')
        await session.playFromHand('move')
        flushSync()
        expect(slotOf(session)).toEqual(['tax in play', 'move waits'])
        await session.forfeitTurnCard()
        await settled(session)
        flushSync()
        expect(slotOf(session)).toEqual(['tax dark', 'move in play'])
    })

    it('R-3.3 a second card still to be picked leaves the first dark', async () => {
        const { session, host: table, seat } = await opened('undo-two-cards', sulfurIn)
        await table.send(seat, { type: ActionType.ForfeitCard, kind: 'tax', secondCard: true })
        await settled(session)
        flushSync()
        expect(slotOf(session)).toEqual(['tax dark'])
        pickCard(session, 'move')
        expect(slotOf(session)).toEqual(['tax dark', 'move in play'])
    })

    it('R-3.3 the second waits lit through the follow-ups of the first', async () => {
        const { session } = await opened('cards-explore-no-iron', sulfurIn)
        session.pressTwoCards()
        await session.playFromHand('explore')
        await session.playFromHand('tax')
        await settled(session)
        flushSync()
        expect(session.gameState.machineState).toBe(MachineState.KeepingWrits)
        expect(slotOf(session)).toEqual(['explore in play', 'tax waits'])
        await keepAWrit(session)
        expect(slotOf(session)).toEqual(['explore dark', 'tax in play'])
    })
})

describe('Contract, Playing a card: the slot from the state alone', () => {
    it('R-4.4.1 R-3.3 a reload and History View tell both cards as play does', async () => {
        const { session, host: table, seat } = await opened('cards-explore-no-iron', sulfurIn)
        await table.send(seat, { type: ActionType.ForfeitCard, kind: 'tax', secondCard: true })
        await settled(session)
        await session.playTurnCard('explore')
        await settled(session)
        flushSync()
        const both = ['tax dark', 'explore in play']
        expect(slotOf(session)).toEqual(both)

        const reloaded = await table.openSeat(seat)
        flushSync()
        expect(slotOf(reloaded)).toEqual(both)

        await keepAWrit(reloaded)
        expect(slotOf(reloaded)).toEqual([])
        while (reloaded.gameState.machineState !== MachineState.KeepingWrits) {
            await reloaded.history.goToPreviousAction()
            await settled(reloaded)
            flushSync()
        }
        expect(reloaded.isViewingHistory).toBe(true)
        expect(slotOf(reloaded)).toEqual(both)
    })

    it('R-3.15 a replayed card lies over its Repeat, both in play', async () => {
        const { session } = await opened('repeat-deja-vu-dealt')
        expect(session.playedSlot.map(({ key, over, done }) => ({ key, over, done }))).toEqual([
            { key: 'repeat', over: false, done: false },
            { key: 'replay:explore', over: true, done: false }
        ])
    })
})

describe('R-3.7.5 Contract, Playing a card: a voyage finds its Move done', () => {
    const Dark = ['repeat dark', 'move dark']

    it('the Move and its Repeat go dark as the voyage is asked, and light again with Undo', async () => {
        const { session, host: table, seat } = await opened('voyage-repeat')
        await repeatTheMove(session)
        expect(session.gameState.machineState).toBe(MachineState.PlacingDisc)
        expect(slotOf(session)).toEqual(Dark)
        const reloaded = await table.openSeat(seat)
        flushSync()
        expect(slotOf(reloaded)).toEqual(Dark)
        await session.undo()
        await settled(session)
        flushSync()
        expect(slotOf(session).join()).not.toContain('dark')
    })

    it.each(['taken', 'kept'])('dark at every step with the disc %s', async (answer) => {
        const { session } = await opened('voyage-repeat')
        await repeatTheMove(session)
        const seen = slotsAsPlayed(session, slotTextOf)
        await (answer === 'taken'
            ? session.pressTurnTarget(voyageTarget(1))
            : session.declineBoardTarget(voyageTarget(1)))
        await settled(session)
        flushSync()
        expect(seen.length).toBeGreaterThan(0)
        expect(new Set(seen)).toEqual(new Set([Dark.join()]))
        expect(slotOf(session)).toEqual([])
    })

    it('R-3.7-H1 lit while the pawn walks, dark from the step it takes unasked until its writs are kept', async () => {
        const { session } = await opened('voyage-advance')
        const seen = slotsAsPlayed(session, slotTextOf)
        await repeatTheMove(session)
        expect(session.gameState.machineState).toBe(MachineState.KeepingWrits)
        expect(seen).toEqual(['repeat waits,move in play', Dark.join()])
        expect(slotOf(session)).toEqual(Dark)
    })

    it('R-3.7-H1 a page loaded again and History View tell a voyage’s keep as play does', async () => {
        const { session, host: table, seat } = await opened('voyage-advance')
        await repeatTheMove(session)
        const reloaded = await table.openSeat(seat)
        flushSync()
        expect(slotOf(reloaded)).toEqual(Dark)
        const kept = slotsAsPlayed(reloaded, slotTextOf)
        await keepAWrit(reloaded)
        expect(new Set(kept)).toEqual(new Set([Dark.join()]))
        expect(slotOf(reloaded)).toEqual([])
        while (reloaded.gameState.machineState !== MachineState.PlacingDisc) {
            await reloaded.history.goToPreviousAction()
            await settled(reloaded)
            flushSync()
        }
        expect(reloaded.isViewingHistory).toBe(true)
        expect(slotOf(reloaded)).toEqual(Dark)
    })

    it('R-3.15.2 a Move told as Déjà Vu’s replay goes dark with its Repeat all the same', async () => {
        const { session, host: table, seat } = await opened('voyage-repeat')
        await repeatTheMove(session)
        // R-3.15.1 A Move is replayed by Repeat alone, so the record is arranged.
        table.edit((state) => {
            const record = state.getPlayerState(seat).played.at(-1)
            assertExists(record, 'R-3.15 The Repeat is played')
            record.dejaVu = true
        })
        const reloaded = await table.openSeat(seat)
        flushSync()
        expect(reloaded.gameState.getPlayerState(seat).played.at(-1)).toMatchObject({
            kind: 'repeat',
            replayedKind: 'move',
            dejaVu: true
        })
        expect(reloaded.gameState.machineState).toBe(MachineState.PlacingDisc)
        expect(slotOf(reloaded)).toEqual(Dark)
    })

    it('R-4.9-H1 a military service asked after a fight keeps its Conquer lit', async () => {
        const { session } = await opened('conquer-service-ask')
        expect(session.gameState.machineState).toBe(MachineState.PlacingDisc)
        expect(slotOf(session)).toEqual(['conquer in play'])
    })

    it('R-3.3 a second card played after a voyage is lit while it is open', async () => {
        const {
            session,
            host: table,
            seat
        } = await opened('voyage-repeat', (state, own) => {
            sulfurIn(state, own)
            ruleOutpost(state, own)
            const player = state.getPlayerState(own)
            assertExists(player.hand, 'The seat holds its own hand')
            player.hand = player.hand.map((kind) => (kind === 'tax' ? 'explore' : kind))
        })
        await table.send(seat, {
            type: ActionType.Move,
            asRepeat: 'repeat',
            secondCard: true,
            steps: [
                {
                    piece: { kind: 'pawn', playerId: seat, n: 1 },
                    to: 'space.forest.2',
                    medium: 'road'
                }
            ]
        })
        await settled(session)
        flushSync()
        expect(slotOf(session)).toEqual(Dark)
        await session.pressTurnTarget(voyageTarget(1))
        await settled(session)
        flushSync()
        expect(slotOf(session)).toEqual(Dark)
        await session.playTurnCard('explore')
        await settled(session)
        flushSync()
        expect(session.gameState.machineState).toBe(MachineState.KeepingWrits)
        expect(slotOf(session)).toEqual([...Dark, 'explore in play'])
    })
})

describe('R-3.3 Contract, Playing a card: what two cards send', () => {
    type Sent = Record<string, unknown>
    const sentBy = (table: { host: FeudumHost; seat: string }) =>
        (table.host.sent.get(table.seat) ?? []).map((action): Sent => ({
            type: action.type,
            ...('kind' in action ? { kind: action.kind } : {}),
            ...('secondCard' in action ? { secondCard: action.secondCard } : {})
        }))

    it.each<{
        what: string
        fixture: FixtureName
        act: (session: FeudumGameSession) => Promise<void>
        sent: readonly Sent[]
    }>([
        {
            what: 'the pouch, then one card: nothing',
            fixture: 'undo-two-cards',
            act: async (session) => {
                session.pressTwoCards()
                await session.playFromHand('tax')
            },
            sent: []
        },
        {
            what: 'two cards neither of which asks at once: nothing until the first is settled',
            fixture: 'undo-two-cards',
            act: async (session) => {
                session.pressTwoCards()
                await session.playFromHand('tax')
                await session.playFromHand('move')
            },
            sent: []
        },
        {
            what: 'both forfeited: one Action a press, the first with the declaration',
            fixture: 'undo-two-cards',
            act: async (session) => {
                session.pressTwoCards()
                await session.playFromHand('tax')
                await session.playFromHand('migrate')
                await session.forfeitTurnCard()
                await settled(session)
                await session.forfeitTurnCard()
            },
            sent: [
                { type: ActionType.ForfeitCard, kind: 'tax', secondCard: true },
                { type: ActionType.ForfeitCard, kind: 'migrate' }
            ]
        },
        {
            what: 'both taken back: nothing',
            fixture: 'undo-two-cards',
            act: async (session) => {
                session.pressTwoCards()
                await session.playFromHand('tax')
                await session.playFromHand('guild')
                await session.undo()
                await session.undo()
            },
            sent: []
        },
        {
            what: 'a first card that sends on its press: that one Action, then its keep',
            fixture: 'cards-explore-no-iron',
            act: async (session) => {
                session.pressTwoCards()
                await session.playFromHand('explore')
                await session.playFromHand('tax')
                await settled(session)
                flushSync()
                await keepAWrit(session)
            },
            sent: [{ type: ActionType.Explore, secondCard: true }, { type: ActionType.KeepWrits }]
        }
    ])('$what', async ({ fixture, act, sent }) => {
        const table = await opened(fixture, sulfurIn)
        await act(table.session)
        await settled(table.session)
        expect(sentBy(table)).toEqual(sent)
    })
})
