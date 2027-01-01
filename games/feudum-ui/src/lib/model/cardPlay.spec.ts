import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import { addPawn, buildFeudum } from '@tabletop/feudum/testing'
import {
    ActionType,
    HydratedFeudumGameState,
    placeMarker,
    type ActionCardKind,
    type SpaceId
} from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rowLabels } from '$lib/testing/actionPanelView.js'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'
import { declineTarget, lastByUser, pressTarget, undo } from '$lib/testing/sessionSteps.js'
import {
    atPlayingCards,
    emptySpace,
    emptySpaces,
    ruleTown,
    spendMarkers,
    type TurnTable
} from '$lib/testing/turnTable.js'
import { chipOf, declinesOf, pawnTarget, roleOf, spaceTarget } from './boardOffer.js'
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

async function atCards(
    cards: readonly ActionCardKind[],
    arrange?: (state: HydratedFeudumGameState, turn: TurnTable) => void,
    options: Parameters<typeof atPlayingCards>[1] = {}
): Promise<TurnTable & { session: FeudumGameSession }> {
    const turn = await atPlayingCards(cards, options)
    host = turn.host
    turn.host.edit((state) => {
        arrange?.(state, turn)
        state.recomputeRanks()
    })
    return { ...turn, session: await turn.host.openSeat(turn.seat) }
}

async function play(session: FeudumGameSession, kind: ActionCardKind) {
    await session.playFromHand(kind)
    flushSync()
    await settled(session)
}

const handKinds = (session: FeudumGameSession) => session.bottomHand?.cards.map(({ kind }) => kind)

function knightPawn(session: FeudumGameSession, seat: string) {
    const pawn = session.gameState
        .getPlayerState(seat)
        .pawns.find(({ character, spaceId }) => character === 'knight' && spaceId)
    if (!pawn) {
        throw new Error('A Knight pawn stands on the board')
    }
    return pawnTarget(seat, pawn.n)
}

describe('Playing from the bottom hand', () => {
    it('on its own card turn the seat plays from the bottom hand; the panel has no faces', async () => {
        const { session } = await atCards(['tax', 'move', 'guild'])
        expect(session.bottomHand?.playing).toBe(true)
        expect(session.bottomHand?.drafting).toBe(false)
        expect(handKinds(session)).toEqual(['tax', 'move', 'guild'])
        expect(
            session.actionPanel.blocks.some(
                (block) => block.kind === 'hand-line' && block.card !== undefined
            )
        ).toBe(false)
        expect(session.seatPanel(session.myPlayerId ?? '').cards).toMatchObject({
            handFaces: [],
            handCount: 3
        })
    })

    it('another seat sees no bottom hand in play, and its own panel shows its faces', async () => {
        const { host: table, other } = await atCards(['tax', 'move'])
        const watching = await table.openSeat(other)
        expect(watching.bottomHand).toBeUndefined()
        expect(watching.seatPanel(other).cards.handFaces).not.toEqual([])
    })

    it('one press picks a card: the hand hides, the card stands in the slot; Undo brings both back', async () => {
        const { session } = await atCards(['move', 'tax', 'guild'])
        await play(session, 'move')
        expect(session.bottomHand).toBeUndefined()
        expect(session.turnPanel?.slot).toEqual(['move'])
        await undo(session)
        expect(session.turnPanel?.slot).toEqual([])
        expect(handKinds(session)).toEqual(['move', 'tax', 'guild'])
    })
})

describe('Two cards with sulfur', () => {
    it('R-3.3 the pouch is pressed, the first card waits raised, a second press drops it', async () => {
        const { session } = await atCards(['move', 'tax', 'guild'], undefined, {
            pouchGood: 'sulfur'
        })
        expect(session.bottomHand?.two).toEqual({ on: false })
        session.pressTwoCards()
        flushSync()
        expect(session.bottomHand?.two).toEqual({ on: true })
        await play(session, 'move')
        expect(session.bottomHand?.raised).toBe('move')
        expect(session.turnPanel?.slot).toEqual([])
        await play(session, 'move')
        expect(session.bottomHand?.raised).toBeUndefined()
        expect(session.bottomHand?.two).toEqual({ on: true })
    })

    it('R-3.3 the second card sends both to the slot, the first played with the declaration', async () => {
        const {
            session,
            host: table,
            seat
        } = await atCards(
            ['tax', 'move', 'guild'],
            (state, { seat: me }) => {
                ruleTown(state, me)
            },
            { pouchGood: 'sulfur' }
        )
        session.pressTwoCards()
        await play(session, 'move')
        await play(session, 'tax')
        expect(session.bottomHand).toBeUndefined()
        expect(session.turnPanel?.slot).toEqual(['move', 'tax'])
        expect(table.sent.get(seat) ?? []).toEqual([])
        await undo(session)
        expect(session.bottomHand?.raised).toBe('move')
        expect(session.turnPanel?.slot).toEqual([])
    })
    it('R-3.3 a first card with nothing to choose sends at once, and the second follows it', async () => {
        const { session, host: table } = await atCards(
            ['tax', 'move', 'guild'],
            (state, { seat: me }) => {
                ruleTown(state, me)
            },
            { pouchGood: 'sulfur' }
        )
        session.pressTwoCards()
        await play(session, 'tax')
        await play(session, 'move')
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.Tax,
            secondCard: true
        })
        expect(session.turnPanel?.slot).toEqual(['tax', 'move'])
        expect(session.turn.card).toBe('move')
        expect(session.bottomHand).toBeUndefined()
    })

    it("R-3.3 after the first card's Action, which can't be undone, Undo returns the second to the hand", async () => {
        const {
            session,
            host: table,
            seat
        } = await atCards(
            ['explore', 'move', 'tax'],
            (state, { seat: me }) => {
                ruleTown(state, me)
                placeMarker(state, me, emptySpace(state, 'outpost'))
                buildFeudum(state, me, emptySpace(state, 'farm'))
            },
            { pouchGood: 'sulfur' }
        )
        session.pressTwoCards()
        await play(session, 'explore')
        await play(session, 'move')
        await session.sendTurnCard()
        await settled(session)
        const drawn = new HydratedFeudumGameState(structuredClone(table.state)).getPlayerState(
            seat
        ).writsDrawn
        assertExists(drawn, 'R-3.10.1 The seat holds its draw')
        await table.send(seat, { type: ActionType.KeepWrits, keep: drawn.slice(0, 1) })
        await settled(session)
        expect(session.turnPanel?.slot).toEqual(['explore', 'move'])
        expect(session.turn.card).toBe('move')
        expect(session.bottomHand).toBeUndefined()

        await undo(session)
        expect(session.turn.card).toBeUndefined()
        expect(session.turnPanel?.slot).toEqual(['explore'])
        expect(handKinds(session)).toEqual(['move', 'tax'])
        expect(session.gameState.getPlayerState(seat).played.at(-1)?.kind).toBe('explore')

        await play(session, 'tax')
        expect(lastByUser({ host: table })).toMatchObject({ type: ActionType.Tax })

        // Undo takes back Tax, then the writs kept, and then nothing: the drawn writs were seen, so
        // Explore stays played.
        await undo(session)
        expect(session.undoableAction?.type).toBe(ActionType.KeepWrits)
        await undo(session)
        expect(session.undoableAction).toBeUndefined()
        const asked = JSON.stringify(session.gameState)
        await undo(session)
        expect(JSON.stringify(session.gameState)).toBe(asked)
        expect(session.gameState.getPlayerState(seat).played.at(-1)?.kind).toBe('explore')
        expect(session.gameState.getPlayerState(seat).writsDrawn).toEqual(drawn)
    })
})

describe('The played card: Forfeit on every card', () => {
    it('R-3.2 Forfeit stands on the played card; the tray holds no Forfeit row', async () => {
        const { session } = await atCards(['move', 'tax'])
        await play(session, 'move')
        expect(session.playedControls?.forfeit).toBe('Forfeit')
        expect(rowLabels(session.actionPanel, 'card')).toEqual([])
        expect(rowLabels(session.actionPanel, 'second')).toEqual([])
    })

    it('R-3.2 the Forfeit chip sends the card forfeited', async () => {
        const { session, host: table } = await atCards(['migrate', 'tax'])
        await play(session, 'migrate')
        await session.forfeitTurnCard()
        await settled(session)
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.ForfeitCard,
            kind: 'migrate'
        })
    })
})

describe('Tax', () => {
    it('R-3.12 with no Reinforcements, the card press sends; the scroll shows what it collects', async () => {
        const { session, host: table } = await atCards(['tax', 'move'], (state, { seat }) => {
            ruleTown(state, seat)
            ruleTown(state, seat)
        })
        const played = play(session, 'tax')
        await vi.waitFor(() => expect(session.taxScroll).toBeDefined(), { interval: 1 })
        expect(session.taxScroll).toMatchObject({ total: 3 })
        expect(session.taxScroll?.places.map(({ shillings }) => shillings)).toEqual([2, 1])
        await played
        expect(lastByUser({ host: table })).toMatchObject({ type: ActionType.Tax })
        expect(session.taxScroll).toBeUndefined()
        expect(rowLabels(session.actionPanel)).toEqual([])
    })

    it('R-3.12-H1 with Reinforcements, the card press stages; the chip on the Knight collects', async () => {
        const {
            session,
            host: table,
            seat
        } = await atCards(['tax', 'move'], (state, turn) => {
            const town = ruleTown(state, turn.seat)
            addPawn(state, turn.seat, 'knight', town)
        })
        await play(session, 'tax')
        expect(table.sent.get(seat) ?? []).toEqual([])
        expect(session.taxScroll).toMatchObject({ total: 2 })
        const knight = knightPawn(session, seat)
        expect(roleOf(session.boardOffer, knight)).toBe('lit')
        expect(chipOf(session.boardOffer, knight)?.art).toEqual([{ kind: 'marker', count: 1 }])
        expect(declinesOf(session.boardOffer, knight)).toBe(true)
        expect(rowLabels(session.actionPanel)).toEqual([])
        await pressTarget(session, knight)
        await settled(session)
        expect(lastByUser({ host: table })).toMatchObject({ type: ActionType.Tax, collect: true })
    })

    it('R-3.12-H1 the cross beside the chip sends Tax declining Reinforcements', async () => {
        const {
            session,
            host: table,
            seat
        } = await atCards(['tax', 'move'], (state, turn) => {
            const town = ruleTown(state, turn.seat)
            addPawn(state, turn.seat, 'knight', town)
        })
        await play(session, 'tax')
        await declineTarget(session, knightPawn(session, seat))
        await settled(session)
        expect(lastByUser({ host: table })).toMatchObject({ type: ActionType.Tax, collect: false })
    })
})

describe('Migrate', () => {
    it('R-3.6 the spaces and pawns light with no word chips', async () => {
        const { session, seat } = await atCards(['migrate', 'tax'], (state, turn) => {
            state.getPlayerState(turn.seat).pawns[0].character = 'alchemist'
        })
        await play(session, 'migrate')
        const lit = [...session.boardOffer.targets].filter(([, { role }]) => role === 'lit')
        expect(lit.length).toBeGreaterThan(1)
        expect(lit.filter(([, { chip }]) => chip !== undefined)).toEqual([])
        const onMap = session.gameState.getPlayerState(seat).pawns.find(({ spaceId }) => spaceId)
        expect(roleOf(session.boardOffer, pawnTarget(seat, onMap?.n ?? 1))).toBe('lit')
        expect(session.actionPanel.blocks.filter(({ kind }) => kind === 'line')).toEqual([])
    })
})

describe('Influence', () => {
    let merchantAt: SpaceId = 'space.desert.1'

    it('R-3.8 each open space shows its new marker; a press on a space sends them all', async () => {
        const {
            session,
            host: table,
            seat
        } = await atCards(['influence', 'tax'], (state, turn) => {
            merchantAt = emptySpace(state, 'outpost')
            addPawn(state, turn.seat, 'merchant', merchantAt)
        })
        await play(session, 'influence')
        const previews = session.boardOffer.previews ?? []
        expect(previews.length).toBeGreaterThan(1)
        expect(previews.every(({ playerId }) => playerId === seat)).toBe(true)
        expect(previews.find(({ spaceId }) => spaceId === merchantAt)?.role).toBe('ruler')
        expect(rowLabels(session.actionPanel)).toEqual([])
        await pressTarget(session, spaceTarget(merchantAt))
        await settled(session)
        expect(lastByUser({ host: table })).toMatchObject({ type: ActionType.Influence })
        expect(lastByUser({ host: table })).not.toHaveProperty('moneyIsInfluence')
    })

    it("R-3.8-H1 a preview's cross leaves that space out", async () => {
        const { session, host: table } = await atCards(['influence', 'tax'], (state, turn) => {
            merchantAt = emptySpace(state, 'outpost')
            addPawn(state, turn.seat, 'merchant', merchantAt)
        })
        await play(session, 'influence')
        const before = session.boardOffer.previews ?? []
        const dropped = before.find(({ spaceId }) => spaceId === merchantAt)
        if (!dropped) {
            throw new Error("The merchant's space shows a marker")
        }
        await declineTarget(session, dropped.target)
        expect(session.boardOffer.previews?.map(({ spaceId }) => spaceId)).not.toContain(merchantAt)
        const kept = session.boardOffer.previews?.[0]
        if (!kept) {
            throw new Error('A space still shows its marker')
        }
        await pressTarget(session, kept.target)
        await settled(session)
        const sent = lastByUser({ host: table })
        expect(sent).toHaveProperty('spaceIds')
        expect(sent).not.toMatchObject({ spaceIds: expect.arrayContaining([merchantAt]) })
    })

    it('R-3.8.3 Money is Influence is a shilling chip with a cross beside the merchant', async () => {
        const {
            session,
            host: table,
            seat
        } = await atCards(['influence', 'tax'], (state, turn) => {
            merchantAt = emptySpace(state, 'outpost')
            addPawn(state, turn.seat, 'merchant', merchantAt)
            placeMarker(state, turn.other, merchantAt)
        })
        await play(session, 'influence')
        const merchant = session.gameState
            .getPlayerState(seat)
            .pawns.find(({ spaceId }) => spaceId === merchantAt)
        const target = pawnTarget(seat, merchant?.n ?? 1)
        expect(chipOf(session.boardOffer, target)?.art).toEqual([{ kind: 'shilling', count: 1 }])
        expect(declinesOf(session.boardOffer, target)).toBe(true)
        expect(
            session.boardOffer.previews?.find(({ spaceId }) => spaceId === merchantAt)?.role
        ).toBe('serf')
        await pressTarget(session, target)
        expect(
            session.boardOffer.previews?.find(({ spaceId }) => spaceId === merchantAt)?.role
        ).toBe('ruler')
        await pressTarget(session, spaceTarget(merchantAt))
        await settled(session)
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.Influence,
            moneyIsInfluence: merchantAt
        })
    })

    it('R-1.1 markers short: the card counts the markers left, and the last press sends', async () => {
        let spaces: SpaceId[] = []
        const { session, host: table } = await atCards(['influence', 'tax'], (state, turn) => {
            spaces = emptySpaces(state, 'outpost').slice(0, 2)
            for (const spaceId of spaces) {
                addPawn(state, turn.seat, 'farmer', spaceId)
            }
            spendMarkers(state, turn.seat, 1, spaces)
        })
        await play(session, 'influence')
        expect(session.playedControls?.markers).toEqual({ left: 1 })
        expect(session.boardOffer.previews).toEqual([])
        await pressTarget(session, spaceTarget(spaces[1]))
        await settled(session)
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.Influence,
            spaceIds: [spaces[1]]
        })
    })
})
