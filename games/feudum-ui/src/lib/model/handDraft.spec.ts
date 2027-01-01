import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import { GameSession } from '@tabletop/frontend-components'
import {
    ActionCards,
    ActionType,
    HydratedFeudumGameState,
    MachineState,
    type ActionCardKind
} from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'
import { sendsOnPress } from './confirmingSend.js'
import { HandDraft, handDraftKey, type HandDraftValues } from './handDraft.svelte.js'
import type { FeudumGameSession } from './session.svelte.js'
import { StagedDraft } from './stagedDraft.svelte.js'

const FourCards: ActionCardKind[] = ['move', 'tax', 'guild', 'explore']
const AllCards = ActionCards.map(({ kind }) => kind)
const FifthCard = AllCards.find((kind) => !FourCards.includes(kind)) ?? 'conquer'

let host: FeudumHost | undefined

async function atHandSelection(numPlayers = 4): Promise<FeudumHost> {
    host = new FeudumHost(numPlayers)
    await host.playStartingGoods()
    await host.playStartingPawns()
    expect(host.state.machineState).toBe(MachineState.SelectingHands)
    return host
}

function draftCards(session: FeudumGameSession, cards: readonly ActionCardKind[]) {
    for (const kind of cards) session.toggleHandCard(kind)
    flushSync()
}

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

describe('HandDraft (R-3.1, R-3.3): minimum tests', () => {
    const draft = (key: () => string | undefined = () => 'round-1') => new HandDraft(key)

    it('the one stage has nothing after it: a press keeps what the hand holds', () => {
        const hand = draft()
        hand.take({ cards: ['move'] })
        hand.take({ cards: ['move'], pouchGood: 'saltpeter' })
        hand.take({ cards: ['move', 'tax'], pouchGood: 'saltpeter' })
        expect(hand.hand).toEqual({ cards: ['move', 'tax'], pouchGood: 'saltpeter' })
    })

    it('Undo with a manual stage pops the latest press and takes no Action back', () => {
        const hand = draft()
        hand.take({ cards: ['move'] })
        hand.take({ cards: ['move'], pouchGood: 'sulfur' })

        expect(hand.localSelection.undo()).toBe(true)

        expect(hand.hand).toEqual({ cards: ['move'] })
    })

    it('Undo with only an auto stage falls through to the Action undo', () => {
        const hand = draft()
        hand.set('hand', { cards: ['move'] }, 'auto')

        expect(hand.localSelection.hasManual()).toBe(false)
        expect(hand.localSelection.undo()).toBe(false)
        expect(hand.hand).toEqual({ cards: ['move'] })
    })

    it('a stage the order lacks throws', () => {
        expect(() => new StagedDraft<HandDraftValues>([]).set('hand', { cards: [] })).toThrow(
            'does not exist in stage order'
        )
    })

    it('stacked: Undo pops one press at a time, whichever kind it was', () => {
        const hand = draft()
        hand.take({ cards: ['move'] })
        hand.take({ cards: ['move'], pouchGood: 'saltpeter' })
        hand.take({ cards: ['move', 'tax'], pouchGood: 'saltpeter' })

        hand.localSelection.undo()
        expect(hand.hand).toEqual({ cards: ['move'], pouchGood: 'saltpeter' })
        hand.localSelection.undo()
        expect(hand.hand).toEqual({ cards: ['move'] })
        hand.localSelection.undo()
        expect(hand.hand).toEqual({ cards: [] })
        expect(hand.hasManual).toBe(false)
    })

    it('a draft is read back only under the key it was written with', () => {
        let key: string | undefined = 'round-1'
        const hand = draft(() => key)
        hand.take({ cards: ['move'] })

        key = 'round-2'
        expect(hand.hand.cards).toEqual([])
        expect(hand.hasManual).toBe(false)

        key = 'round-1'
        expect(hand.hand.cards).toEqual(['move'])

        key = undefined
        expect(hand.hand.cards).toEqual([])
    })

    it('the key is the round, until the seat finalises', async () => {
        const table = await atHandSelection()
        const [first, second] = table.order
        const state = new HydratedFeudumGameState(table.state)
        expect(handDraftKey(state, first)).toBeDefined()
        expect(handDraftKey(state, undefined)).toBeUndefined()

        await table.send(first, {
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards: FourCards
        })
        const after = new HydratedFeudumGameState(table.state)
        expect(handDraftKey(after, first)).toBeUndefined()
        expect(handDraftKey(after, second)).toBe(handDraftKey(state, second))
    })
})

describe('the real session: what the hand draft survives (R-3.1; contract: Hand draft)', () => {
    it("S4 R-3.1-H1: another seat's finalise leaves the draft and the king, its pouch good untold", async () => {
        const table = await atHandSelection()
        const [first, second] = table.order
        const session = await table.openSeat(second)
        draftCards(session, FourCards)
        session.pressSulfur()
        flushSync()

        expect(session.handPanel?.drafting?.complete).toBe(true)
        expect(session.bottomHand?.king).toBe("Long live the king · can't be undone")

        await table.send(first, {
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards: [...FourCards, FifthCard],
            pouchGood: 'saltpeter'
        })
        flushSync()

        expect(session.hand.hand).toEqual({ cards: FourCards, pouchGood: 'sulfur' })
        expect(session.gameState.flow.selection?.finalised).toEqual([first])
        expect(session.gameState.getPlayerState(first)).not.toHaveProperty('committedPouch')
        expect(session.bottomHand?.king).toBe("Long live the king · can't be undone")
        expect(session.bottomHand?.pouchGood).toBe('sulfur')
    })

    it('S9: a reconciliation leaves the draft', async () => {
        const table = await atHandSelection()
        const [first, second] = table.order
        const session = await table.openSeat(second)
        draftCards(session, FourCards)

        table.sendUnheard(first, {
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards: FourCards
        })
        await table.reconcile(second)
        flushSync()

        expect(session.gameState.flow.selection?.finalised).toEqual([first])
        expect(session.hand.hand.cards).toEqual(FourCards)
    })

    it('S9: a new round opens empty', async () => {
        const table = await atHandSelection()
        const session = await table.openSeat(table.order[0])
        draftCards(session, FourCards)
        expect(session.hand.hand.cards).toEqual(FourCards)

        const nextRound = structuredClone(table.state)
        const round = nextRound.roundManager.series.at(-1)
        assertExists(round, 'A round is open')
        round.number += 1
        session.gameState = new HydratedFeudumGameState(nextRound)
        flushSync()

        expect(session.hand.hand.cards).toEqual([])
        expect(session.handPanel?.drafting?.picked).toEqual([])
    })

    it('clears on Undo of the Action before it, with nothing left for the round', async () => {
        host = new FeudumHost()
        const table = host
        await table.playStartingGoods()
        await table.playStartingPawns(table.order.length - 1)
        const seat = table.setupSeat
        const session = await table.openSeat(seat)
        await session.pressStartingCharacter('farmer')
        await session.pressStartingSpace('space.desert.3')
        await session.waitForVisibleTransitionSettled()
        expect(session.gameState.machineState).toBe(MachineState.SelectingHands)

        draftCards(session, FourCards)
        await session.undoCommittedAction()
        await session.waitForVisibleTransitionSettled()
        expect(session.gameState.machineState).toBe(MachineState.PlacingStartingPawn)

        await session.pressStartingCharacter('farmer')
        await session.pressStartingSpace('space.desert.3')
        await session.waitForVisibleTransitionSettled()

        expect(session.gameState.machineState).toBe(MachineState.SelectingHands)
        expect(session.hand.hand.cards).toEqual([])
    })

    it('clears on entering History View and does not come back on leaving it', async () => {
        const table = await atHandSelection()
        const session = await table.openSeat(table.order[0])
        draftCards(session, FourCards)

        await session.history.goToPreviousAction()
        await settled(session)
        expect(session.isViewingHistory).toBe(true)
        expect(session.handPanel).toBeUndefined()

        session.history.goToEnd()
        await settled(session)

        expect(session.isViewingHistory).toBe(false)
        expect(session.handPanel?.drafting?.picked).toEqual([])
        expect(session.hand.hand.cards).toEqual([])
    })

    it('S8: clears on its own send, and Undo is not offered', async () => {
        const table = await atHandSelection()
        const [first, second] = table.order
        const session = await table.openSeat(first)
        const watcher = await table.openSeat(second)
        draftCards(session, FourCards)

        await session.finaliseHand()
        await session.waitForVisibleTransitionSettled()
        flushSync()

        expect(table.sent.get(first)?.[0]).toMatchObject({
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards: FourCards
        })
        expect(session.hand.hasManual).toBe(false)
        expect(session.hasLocalSelection).toBe(false)
        expect(session.undoableAction).toBeUndefined()
        expect(session.handPanel?.drafting).toBeUndefined()

        // R-3.1-H1 No hand size is told before every seat has finalised.
        const mine = watcher.gameState.getPlayerState(first)
        expect(mine.handCount).toBe(0)
        expect(mine.hand).toBeUndefined()
    })
})

describe('the real session: the hand at the bottom (R-3.1, R-3.3)', () => {
    it('S5 R-3.3: a fifth card takes the saltpeter onto the pouch; dropping it takes it back; Undo takes a press', async () => {
        const table = await atHandSelection()
        const session = await table.openSeat(table.order[0])

        draftCards(session, FourCards)
        expect(session.handPanel?.drafting?.complete).toBe(true)
        session.toggleHandCard(FifthCard)
        flushSync()
        expect(session.hand.hand).toEqual({
            cards: [...FourCards, FifthCard],
            pouchGood: 'saltpeter'
        })
        expect(session.bottomHand?.saltpeterOn).toBe(FifthCard)
        expect(session.handPanel?.drafting?.complete).toBe(true)

        session.toggleHandCard(FifthCard)
        flushSync()
        expect(session.hand.hand).toEqual({ cards: FourCards })
        expect(session.bottomHand?.saltpeterOn).toBeUndefined()

        await session.undo()
        flushSync()
        expect(session.hand.hand).toEqual({
            cards: [...FourCards, FifthCard],
            pouchGood: 'saltpeter'
        })
        await session.undo()
        expect(session.hand.hand.cards).toEqual(FourCards)
    })

    it('S6 R-3.3: barrel-only sulfur stands nowhere in the hand, and a press does nothing', async () => {
        host = new FeudumHost()
        const table = host
        await table.playStartingGoods(() => ({
            goods: ['saltpeter', 'sulfur', 'iron'],
            sulfurToBarrel: true
        }))
        await table.playStartingPawns()
        const session = await table.openSeat(table.order[0])

        session.pressSulfur()
        flushSync()

        expect(session.hand.hand.pouchGood).toBeUndefined()
        expect(session.handPanel?.drafting?.holds).toEqual({ saltpeter: true, sulfur: false })
        expect(session.bottomHand?.sulfur).toBeUndefined()
    })

    it('R-3.3 the sulfur token: on, then off; nothing is on the pouch at first', async () => {
        const table = await atHandSelection()
        const session = await table.openSeat(table.order[0])
        flushSync()
        expect(session.bottomHand?.pouchGood).toBeUndefined()
        expect(session.bottomHand?.sulfur).toEqual({ on: false, greyed: false })
        session.pressSulfur()
        flushSync()
        expect(session.bottomHand?.sulfur).toEqual({ on: true, greyed: false })
        expect(session.bottomHand?.pouchGood).toBe('sulfur')
        session.pressSulfur()
        flushSync()
        expect(session.bottomHand?.pouchGood).toBeUndefined()
    })

    it('R-3.3 never both: with the sulfur on a fifth card is refused; with five the sulfur is greyed and refused', async () => {
        const table = await atHandSelection()
        const session = await table.openSeat(table.order[0])
        draftCards(session, FourCards)
        session.pressSulfur()
        session.toggleHandCard(FifthCard)
        flushSync()
        expect(session.hand.hand).toEqual({ cards: FourCards, pouchGood: 'sulfur' })
        expect(session.bottomHand?.refused).toEqual({ card: FifthCard, cause: 'sulfur' })

        session.pressSulfur()
        session.toggleHandCard(FifthCard)
        flushSync()
        expect(session.bottomHand?.sulfur).toEqual({ on: false, greyed: true })
        session.pressSulfur()
        flushSync()
        expect(session.hand.hand.pouchGood).toBe('saltpeter')
        expect(session.bottomHand?.refused).toEqual({ cause: 'full' })
    })

    it('R-3.3 without a saltpeter a fifth card is refused for it, and stays unpicked', async () => {
        const table = await atHandSelection()
        const [first] = table.order
        table.edit((state) => {
            state.getPlayerState(first).goods.saltpeter = 0
        })
        const session = await table.openSeat(first)
        draftCards(session, [...FourCards, FifthCard])
        expect(session.hand.hand.cards).toEqual(FourCards)
        expect(session.bottomHand?.refused).toEqual({ card: FifthCard, cause: 'saltpeter' })
    })

    it('R-3.1 the hand shows the eleven in card-number order, the picks marked and in no number', async () => {
        const table = await atHandSelection()
        const session = await table.openSeat(table.order[0])
        draftCards(session, ['tax', 'move'])
        const cards = session.bottomHand?.cards ?? []
        expect(cards.map(({ kind }) => kind)).toEqual(AllCards)
        expect(cards.map(({ number }) => number)).toEqual(
            [...cards.map(({ number }) => number)].sort((a, b) => a - b)
        )
        expect(
            cards
                .filter(({ picked }) => picked)
                .map(({ kind }) => kind)
                .sort()
        ).toEqual(['move', 'tax'])
        expect(cards.some((card) => 'slot' in card)).toBe(false)
    })

    it('R-X.2 the king stands once the hand is complete and goes when a card is dropped; he finalises', async () => {
        const table = await atHandSelection()
        const [first] = table.order
        const session = await table.openSeat(first)
        draftCards(session, FourCards.slice(0, 3))
        expect(session.bottomHand?.king).toBeUndefined()
        draftCards(session, FourCards.slice(3))
        expect(session.bottomHand?.king).toBe("Long live the king · can't be undone")
        draftCards(session, FourCards.slice(3))
        expect(session.bottomHand?.king).toBeUndefined()
        draftCards(session, FourCards.slice(3))
        await session.finaliseHand()
        await settled(session)
        expect(table.sent.get(first)?.[0]).toMatchObject({
            type: ActionType.FinaliseHand,
            cards: FourCards
        })
    })

    it("R-3.1, R-5.1 a seat's picks reach no other seat, before its finalise or after", async () => {
        const table = await atHandSelection()
        const [first, second] = table.order
        const mine = await table.openSeat(first)
        const theirs = await table.openSeat(second)
        draftCards(mine, FourCards)
        await settled(theirs)
        flushSync()

        const unpicked = () => {
            expect(theirs.handPanel?.drafting?.picked).toEqual([])
            expect(theirs.bottomHand?.cards.every(({ picked }) => !picked)).toBe(true)
        }
        unpicked()

        await mine.finaliseHand()
        await settled(theirs)
        flushSync()
        expect(theirs.gameState.getPlayerState(first).hand).toBeUndefined()
        expect(theirs.gameState.flow.selection?.finalised).toEqual([first])
        unpicked()
    })

    it('S7 R-3.13-H1: no Conquer warning; a hand with Conquer is complete as any other', async () => {
        const table = await atHandSelection()
        const session = await table.openSeat(table.order[0])
        draftCards(session, ['conquer', 'move', 'tax', 'guild'])

        expect(session.handPanel?.drafting?.complete).toBe(true)
        expect(
            session.actionPanel.blocks.some(
                (block) => block.kind === 'line' && block.text.includes('Conquer')
            )
        ).toBe(false)
    })

    it('no card or pouch press sends: the preview reveals, so the send waits for its press', async () => {
        const table = await atHandSelection()
        const [first] = table.order
        const session = await table.openSeat(first)
        draftCards(session, FourCards)

        expect(sendsOnPress(session.hand, { revealsInfo: true })).toBe(false)
        expect(table.sent.get(first)).toBeUndefined()
    })

    it('an illegal hand does not send', async () => {
        const table = await atHandSelection()
        const [first] = table.order
        const session = await table.openSeat(first)
        draftCards(session, FourCards.slice(0, 3))

        await session.finaliseHand()

        expect(table.sent.get(first)).toBeUndefined()
    })

    it('R-3.1-H1 a seat later in turn order may finalise before an earlier one', async () => {
        const table = await atHandSelection()
        const [, second] = table.order
        const session = await table.openSeat(second)
        draftCards(session, FourCards)

        await session.finaliseHand()

        expect(table.sent.get(second)?.[0]).toMatchObject({
            type: ActionType.FinaliseHand,
            cards: FourCards
        })
    })

    it('Undo pops a press and never reaches the Action while one is held', async () => {
        const table = await atHandSelection()
        const session = await table.openSeat(table.order[0])
        const undoAction = vi.spyOn(GameSession.prototype, 'undoCommittedAction')
        draftCards(session, ['move'])

        await session.undo()

        expect(session.hand.hand.cards).toEqual([])
        expect(undoAction).not.toHaveBeenCalled()
    })

    it('a hand or pouch press while viewing History does nothing', async () => {
        const table = await atHandSelection()
        const [first, second, third] = table.order
        const session = await table.openSeat(third)
        draftCards(session, ['move'])
        for (const playerId of [first, second]) {
            await table.send(playerId, {
                type: ActionType.FinaliseHand,
                revealsInfo: true,
                cards: FourCards
            })
        }
        await settled(session)

        await session.history.goToPreviousAction()
        await settled(session)
        expect(session.isViewingHistory).toBe(true)
        expect(session.gameState.flow.selection?.finalised).toEqual([first])
        const take = vi.spyOn(session.hand, 'take')

        session.toggleHandCard('tax')
        session.pressSulfur()
        flushSync()

        expect(take).not.toHaveBeenCalled()
        expect(session.hand.hand.cards).not.toContain('tax')
        expect(session.hand.hand.pouchGood).toBeUndefined()
    })

    it('R-3.1-H1 once set, the seats still choosing in turn order, none marked next', async () => {
        const table = await atHandSelection()
        const [first, ...rest] = table.order
        const session = await table.openSeat(first)
        draftCards(session, FourCards)
        expect(session.handPanel?.waitingOn).toBeUndefined()
        await session.finaliseHand()
        await settled(session)
        expect(session.handPanel?.waitingOn).toEqual(rest)
        expect(session.bottomHand?.drafting).toBe(false)
        expect(session.bottomHand?.cards.map(({ kind }) => kind)).toEqual(
            AllCards.filter((kind) => FourCards.includes(kind))
        )
    })
})
