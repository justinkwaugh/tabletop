import {
    addPawn,
    buildFeudum,
    giveSeal,
    giveTile,
    holdWrit,
    ruleFarm,
    setBarn,
    setBeads,
    setJourneyman,
    setMarket,
    setMaster,
    setPawns,
    setScrolls,
    setShillings,
    showLocation
} from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import {
    ActionCards,
    ActionType,
    chooseFavoursOffer,
    FarmerBarn,
    handSelectionGroup,
    HydratedFeudumGameState,
    MachineState,
    migrateOffers,
    placeMarker,
    playMandateOffers,
    RevealingActionTypes,
    StartingSpaceIds,
    type ActionCardKind,
    type SpaceId
} from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    cardRows,
    linesOf,
    pressCard,
    primaryLabels,
    rowLabels,
    rowsOf
} from '$lib/testing/actionPanelView.js'
import {
    atDisc,
    holdFood,
    seatedAtCards,
    threePawns,
    type SeatTable
} from '$lib/testing/followUpTable.js'
import { type GuildArrange, guildTable, type GuildTable } from '$lib/testing/guildTable.js'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'
import {
    atPlayingCards,
    emptySpace,
    giveBead,
    giveGood,
    returnGoods,
    ruleOutpost,
    ruleTown,
    type TurnTable
} from '$lib/testing/turnTable.js'
import { CantBeUndone } from './confirmingSend.js'
import { handDraftKey } from './handDraft.svelte.js'
import { guildTarget, markerTarget, pawnTarget, spaceTarget, voyageTarget } from './boardOffer.js'
import type { FeudumGameSession } from './session.svelte.js'
import { grownOf, lastByUser, pressGrown, pressTarget } from '$lib/testing/sessionSteps.js'
import { halfOf, raiseWrit } from '$lib/testing/matSteps.js'

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

const Inland: SpaceId = 'space.desert.3'
const RoadEnd: SpaceId = 'space.desert.1'
const FourCards: readonly ActionCardKind[] = ['move', 'tax', 'guild', 'explore']

function openHost(numPlayers = 3): FeudumHost {
    host = new FeudumHost(numPlayers)
    return host
}

async function atHands(numPlayers = 3): Promise<FeudumHost> {
    const table = openHost(numPlayers)
    await table.playStartingGoods()
    await table.playStartingPawns()
    expect(table.state.machineState).toBe(MachineState.SelectingHands)
    return table
}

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

async function atGuild(arrange: GuildArrange): Promise<GuildTable> {
    const turn = await guildTable(arrange)
    host = turn.host
    flushSync()
    return turn
}

function hold<T extends SeatTable>(table: T): T {
    host = table.host
    return table
}

async function pressPopup(session: FeudumGameSession, label: string | RegExp) {
    const choice = session.boardPopup?.choices.find((row) =>
        typeof label === 'string' ? row.label === label : label.test(row.label)
    )
    assertExists(choice, `The popup has ${label}`)
    await session.pressPopupChoice(choice)
    flushSync()
}

/** R-3.16.1 */
async function openStrip(session: FeudumGameSession, fn: RegExp) {
    const opened = session.guild.value('fn')
    if (opened && fn.test(opened.charAt(0).toUpperCase() + opened.slice(1))) {
        return
    }
    const open = grownOf(session).opens.find(({ fn: name }) =>
        fn.test(name.charAt(0).toUpperCase() + name.slice(1))
    )
    assertExists(open, `The grown board opens ${String(fn)}`)
    await pressGrown(session, open.press)
}

describe('Setup', () => {
    it('S1 R-1.4.8 the goods card: no counts, three picks, the rest spent, the sulfur asked, Undo, the send', async () => {
        const table = openHost()
        const seat = table.setupSeat
        const session = await table.openSeat(seat)
        const goods = () => session.startingGoodsPanel?.goods ?? []
        const pickedGoods = () =>
            goods()
                .filter(({ picked }) => picked)
                .map(({ good }) => good)
        expect(session.actionPanel.blocks).toEqual([])
        expect(goods().map(({ good }) => good)).toEqual([
            'saltpeter',
            'sulfur',
            'iron',
            'wood',
            'food'
        ])
        expect(goods().every((good) => !('count' in good))).toBe(true)
        expect(session.startingGoodsPanel?.primary).toBeUndefined()
        expect(session.startingGoodsPanel?.sulfurTo).toBeUndefined()

        session.pressStartingGood('saltpeter')
        session.pressStartingGood('sulfur')
        flushSync()
        expect(session.startingGoodsPanel?.sulfurTo).toBe('supply')
        session.chooseSulfurDestination('barrel')
        session.pressStartingGood('food')
        flushSync()
        expect(pickedGoods()).toEqual(['saltpeter', 'sulfur', 'food'])
        expect(goods().map(({ spent }) => spent === true)).toEqual([
            false,
            false,
            true,
            true,
            false
        ])
        expect(session.startingGoodsPanel?.primary).toEqual({
            label: 'Take saltpeter, sulfur (barrel), food',
            enabled: true
        })
        session.pressStartingGood('iron')
        flushSync()
        expect(pickedGoods()).toEqual(['saltpeter', 'sulfur', 'food'])

        await session.undo()
        flushSync()
        expect(pickedGoods()).toEqual(['saltpeter', 'sulfur'])
        expect(session.startingGoodsPanel?.sulfurTo).toBe('barrel')
        await session.undo()
        flushSync()
        expect(session.startingGoodsPanel?.sulfurTo).toBe('supply')
        await session.undo()
        flushSync()
        expect(pickedGoods()).toEqual(['saltpeter'])
        expect(session.startingGoodsPanel?.sulfurTo).toBeUndefined()

        session.pressStartingGood('sulfur')
        session.pressStartingGood('food')
        session.chooseSulfurDestination('barrel')
        await session.sendStartingGoods()
        await settled(session)
        expect(table.sent.get(seat)?.[0]).toMatchObject({
            type: ActionType.ChooseStartingGoods,
            sulfurToBarrel: true
        })
        expect(session.gameState.getPlayerState(seat).barrel).toBe(1)
    })

    it('S1 Contract, Setup: the card folds and opens, keeping its picks, and opens again for the next decision', async () => {
        const table = openHost()
        const session = await table.openSeat(table.setupSeat)
        session.pressStartingGood('iron')
        session.foldStartingGoods(true)
        flushSync()
        expect(session.goodsFolded).toBe(true)
        expect(session.startingGoodsPanel?.goods.find(({ good }) => good === 'iron')?.picked).toBe(
            true
        )
        session.foldStartingGoods(false)
        flushSync()
        expect(session.goodsFolded).toBe(false)
        session.foldStartingGoods(true)
        session.pressStartingGood('wood')
        session.pressStartingGood('food')
        await session.sendStartingGoods()
        await settled(session)
        expect(session.goodsFolded).toBe(false)
    })

    it('S1 R-1.4.8 others read who chooses; the panel shows no haversack counts', async () => {
        const table = openHost()
        const waiting = table.order.find((id) => id !== table.setupSeat)
        assertExists(waiting, 'The table has a second seat')
        const session = await table.openSeat(waiting)
        expect(session.bandWaiting).toEqual([table.setupSeat])
        expect(session.actionPanel.blocks).toEqual([])
        expect(rowsOf(session.actionPanel)).toEqual([])
    })

    it('S2 R-1.4.9 the panel shows no line and no dice, its words only spoken; the six spaces are lit from the start', async () => {
        const table = openHost()
        await table.playStartingGoods()
        const session = await table.openSeat(table.setupSeat)
        expect(linesOf(session.actionPanel)).toEqual(['Place a pawn'])
        expect(linesOf(session.actionPanel, 'spoken')).toEqual(['Place a pawn'])
        expect(rowsOf(session.actionPanel)).toEqual([])
        expect([...session.boardOffer.targets.keys()].sort()).toEqual(
            StartingSpaceIds.map(spaceTarget).sort()
        )
    })

    it('S2 R-1.4.9 a space pressed asks "Who stands here?" beside it with six ranked dice; a die sends', async () => {
        const table = openHost()
        await table.playStartingGoods()
        const seat = table.setupSeat
        const session = await table.openSeat(seat)
        await session.pressStartingSpace(Inland)
        flushSync()
        expect(linesOf(session.actionPanel, 'spoken')).toEqual(['Place a pawn'])
        const popup = session.boardPopup
        expect(popup?.anchor).toBe(spaceTarget(Inland))
        expect(popup?.heading).toBe('Who stands here?')
        expect(popup?.pointed).toBe(true)
        expect(popup?.choices.map(({ art }) => art?.kind === 'die' && art.guild).sort()).toEqual([
            'alchemist',
            'farmer',
            'knight',
            'merchant',
            'monk',
            'noble'
        ])
        const knight = popup?.choices.find(({ label }) => label === 'Knight, master')
        expect(knight?.art).toEqual({ kind: 'die', guild: 'knight', rank: 'master' })
        expect(knight?.note).toBeUndefined()
        assertExists(knight, 'The popup offers the knight')
        await session.pressPopupChoice(knight)
        await settled(session)
        expect(table.sent.get(seat)?.[0]).toMatchObject({
            type: ActionType.PlaceStartingPawn,
            character: 'knight',
            spaceId: Inland
        })
    })

    it('S2 Contract, Setup: a press elsewhere closes the popup and drops its space; nothing is left to undo', async () => {
        const table = openHost()
        await table.playStartingGoods()
        const session = await table.openSeat(table.setupSeat)
        await session.pressStartingSpace(Inland)
        flushSync()
        expect(session.boardPopup?.close).toBeDefined()
        session.boardPopup?.close?.()
        flushSync()
        expect(session.boardPopup).toBeUndefined()
        expect(session.startingPawn.spaceId).toBeUndefined()
        expect(session.hasLocalSelection).toBe(false)
    })

    it('S2 Contract, Animation plan: the die pressed in the popup rolls from its row; the popup stands until the pawn shows', async () => {
        const table = openHost()
        await table.playStartingGoods()
        const seat = table.setupSeat
        const session = await table.openSeat(seat)
        const plan = vi.spyOn(session.flightAnimator, 'plan')
        await session.pressStartingSpace(Inland)
        flushSync()
        const knight = session.boardPopup?.choices.find(({ label }) => label === 'Knight, master')
        assertExists(knight, 'The popup offers the knight')
        await session.pressPopupChoice(knight)
        await settled(session)
        expect(plan).toHaveBeenCalledWith(
            expect.objectContaining({
                roll: expect.objectContaining({ row: 'Knight, master', character: 'knight' })
            })
        )
        expect(session.boardPopup).toBeUndefined()
    })

    /** R-3.6 */
    async function migrating() {
        const turn = await atCards(['migrate', 'tax'], (state, { seat }) => {
            giveGood(state, seat, 'food')
        })
        const { session } = turn
        await pressCard(session, 'migrate')
        const [spaceId] = migrateOffers(session.gameState, turn.seat).spaces
        await session.pressBoardTarget(spaceTarget(spaceId))
        flushSync()
        return { ...turn, spaceId }
    }

    it('S13 Contract, Pick conventions: the popup of characters, closed, drops its space and keeps Migrate, as a press on its own space does', async () => {
        const { session, spaceId } = await migrating()
        expect(session.boardPopup).toMatchObject({ anchor: spaceTarget(spaceId), tailed: true })
        session.boardPopup?.close?.()
        flushSync()
        expect(session.boardPopup).toBeUndefined()
        expect(session.turn.value('space')).toBeUndefined()
        expect(session.turn.mode).toBe(ActionType.Migrate)

        await session.pressBoardTarget(spaceTarget(spaceId))
        flushSync()
        expect(session.boardPopup).toBeDefined()
        await session.pressBoardTarget(spaceTarget(spaceId))
        flushSync()
        expect(session.boardPopup).toBeUndefined()
    })

    it('S13 Contract, Animation plan: the die pressed rolls from its row; the popup stands, sending nothing more, until the pawn shows', async () => {
        const turn = await migrating()
        const { session, seat } = turn
        const plan = vi.spyOn(session.flightAnimator, 'plan')
        const monk = session.boardPopup?.choices.find(({ label }) => label.startsWith('Monk, '))
        assertExists(monk, 'The popup offers the monk')
        const pressed = session.pressPopupChoice(monk)
        flushSync()
        expect(session.boardPopup?.choices).toContain(monk)
        const again = session.pressPopupChoice(monk)
        await Promise.all([pressed, again])
        await settled(session)
        expect(plan).toHaveBeenCalledWith(
            expect.objectContaining({ roll: { row: monk.label, character: 'monk' } })
        )
        expect(session.boardPopup).toBeUndefined()
        expect(
            turn.host.actions.filter(
                ({ type, playerId }) => type === ActionType.Migrate && playerId === seat
            )
        ).toHaveLength(1)
    })

    it('S2 R-1.4.9 another seat reads who places', async () => {
        const table = openHost()
        await table.playStartingGoods()
        const waiting = table.order.find((id) => id !== table.setupSeat)
        assertExists(waiting, 'The table has a second seat')
        const session = await table.openSeat(waiting)
        expect(session.bandWaiting).toEqual([table.setupSeat])
        expect(session.actionPanel.blocks).toEqual([])
        const placing = await table.openSeat(table.setupSeat)
        expect(placing.bandWaiting).toBeUndefined()
    })

    it('S3 R-4.5 the rank badge follows the tracks, down to none', async () => {
        const table = openHost(5)
        await table.playStartingGoods()
        for (const rank of ['master', 'journeyman', 'apprentice', 'none'] as const) {
            const seat = table.setupSeat
            const session = await table.openSeat(seat)
            await session.pressStartingSpace(Inland)
            flushSync()
            const knight = session.boardPopup?.choices.find(
                ({ art }) => art?.kind === 'die' && art.guild === 'knight'
            )
            expect(knight?.art).toEqual({ kind: 'die', guild: 'knight', rank })
            expect(knight?.label).toBe(`Knight, ${rank === 'none' ? 'no rank' : rank}`)
            await table.send(seat, {
                type: ActionType.PlaceStartingPawn,
                character: 'knight',
                spaceId: Inland
            })
        }
    })
})

describe('Hand selection', () => {
    function draftIn(session: FeudumGameSession): boolean {
        return session.actionPanel.blocks.some(
            (block) =>
                block.kind === 'hand-line' ||
                block.kind === 'primary' ||
                (block.kind === 'line' && /of [45]|Conquer|Waiting/.test(block.text))
        )
    }

    async function finalised(session: FeudumGameSession) {
        for (const kind of FourCards) {
            session.toggleHandCard(kind)
        }
        flushSync()
        await session.finaliseHand()
        await settled(session)
    }

    it('Contract, The hand: the panel holds nothing of the draft: no row, slots, count, pouch, warning or send', async () => {
        const table = await atHands()
        const [first] = table.order
        table.edit((state) => giveGood(state, first, 'saltpeter'))
        const session = await table.openSeat(first)
        expect(draftIn(session)).toBe(false)
        for (const kind of ['conquer', 'move', 'tax', 'guild'] as const) {
            session.toggleHandCard(kind)
        }
        flushSync()
        expect(session.bottomHand?.king).toBe("Long live the king · can't be undone")
        expect(draftIn(session)).toBe(false)
    })

    it("R-3.1 one seat's draft is not the next seat's, at a shared screen", async () => {
        const table = await atHands()
        const [first, second] = table.order
        const { gameState } = await table.openSeat(first)
        expect(handDraftKey(gameState, first)).toBeDefined()
        expect(handDraftKey(gameState, second)).toBeDefined()
        expect(handDraftKey(gameState, first)).not.toBe(handDraftKey(gameState, second))
    })

    it('S8 R-3.1 after the king: no Undo; the hand shows its picks alone; the seats still choosing are waited on', async () => {
        const table = await atHands()
        const [first, second, third] = table.order
        const session = await table.openSeat(first)
        await finalised(session)
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.FinaliseHand,
            revealsInfo: true
        })
        expect(session.undoableAction).toBeUndefined()
        expect(session.hasLocalSelection).toBe(false)
        expect(draftIn(session)).toBe(false)
        expect(session.bottomHand?.drafting).toBe(false)
        expect(session.bottomHand?.cards.map(({ kind }) => kind)).toEqual(
            ActionCards.map(({ kind }) => kind).filter((kind) => FourCards.includes(kind))
        )
        expect(session.bottomHand?.king).toBeUndefined()
        expect(session.handPanel?.waitingOn).toEqual([second, third])
    })

    it("S8 R-3.1-H1 the send goes in the round's simultaneous group, so seats pressing together are all taken", async () => {
        const table = await atHands()
        const [first] = table.order
        const session = await table.openSeat(first)
        const group = handSelectionGroup(session.gameState)
        await finalised(session)
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.FinaliseHand,
            simultaneousGroupId: group
        })
    })

    it('S8 R-3.1-H1 a spectator sees no hand, and waits on every seat still choosing', async () => {
        const table = await atHands()
        const [first, second, third] = table.order
        await finalised(await table.openSeat(first))
        const watching = await table.openSpectator()
        expect(watching.bottomHand).toBeUndefined()
        expect(watching.handPanel?.waitingOn).toEqual([second, third])
        const drafting = await table.openSeat(second)
        expect(drafting.handPanel?.waitingOn).toBeUndefined()
        expect(drafting.bottomHand?.drafting).toBe(true)
    })

    it('S9 R-3.1-H1 a reconciliation leaves the hand as drafted', async () => {
        const table = await atHands()
        const [first, second] = table.order
        const session = await table.openSeat(second)
        for (const kind of FourCards) {
            session.toggleHandCard(kind)
        }
        table.sendUnheard(first, {
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards: ['move', 'tax', 'conquer', 'harvest']
        })
        await table.reconcile(second)
        await settled(session)
        expect(
            (session.bottomHand?.cards ?? [])
                .filter(({ picked }) => picked)
                .map(({ kind }) => kind)
                .sort()
        ).toEqual([...FourCards].sort())
    })
})

describe('Playing a card', () => {
    it('R-3.3 a card in the hand lights on hover what the logic would have it light, unpicked', async () => {
        const { session } = await atCards(['move', 'tax'])
        expect(session.cardLights('move').length).toBeGreaterThan(0)
        expect(cardRows(session).find(({ kind }) => kind === 'move')?.picked).toBe(false)
    })

    it('the hand stands at the bottom; a picked card leaves it for the slot, Forfeit on the card', async () => {
        const { session } = await atCards(['tax', 'move', 'guild'], undefined, {
            pouchGood: 'sulfur'
        })
        const view = () => session.actionPanel
        expect(session.turnPanel?.slot).toEqual([])
        expect(cardRows(session).map(({ kind }) => kind)).toEqual(['tax', 'move', 'guild'])
        expect(cardRows(session).every(({ picked }) => !picked)).toBe(true)
        expect(rowsOf(view())).toEqual([])
        await pressCard(session, 'move')
        expect(cardRows(session)).toEqual([])
        expect(rowLabels(view(), 'second')).toEqual([])
        expect(rowLabels(view(), 'card')).toEqual([])
        expect(session.playedControls?.forfeit).toBe('Forfeit')
        expect(session.turnPanel?.slot).toEqual(['move'])
        // R-3.7.1
        expect(linesOf(view(), 'flow')).toEqual([])
        expect(session.playedControls?.steps?.left).toBeGreaterThan(0)
    })

    it('R-3.2 a picked Move opens no tray: Forfeit and the steps left are on the card', async () => {
        const { session } = await atCards(['tax', 'move', 'guild'], undefined, {
            pouchGood: 'sulfur'
        })
        const view = () => session.actionPanel
        const standing = () => view().blocks.filter(({ stands }) => stands === 'tray')
        expect(standing()).toEqual([])
        await pressCard(session, 'move')
        const blocks = view().blocks
        const hand = blocks.findIndex(({ kind }) => kind === 'hand-line')
        expect(hand).toBeGreaterThanOrEqual(0)
        expect(standing()).toEqual([])
        expect(blocks.some((block) => block.kind === 'rows' && block.name === 'card')).toBe(false)
        expect(session.playedControls).toMatchObject({ forfeit: 'Forfeit', steps: {} })
    })

    it('R-3.12 Tax with nothing to answer: its press sends, and no tray opens', async () => {
        const turn = await atCards(['tax', 'defend'], (state, { seat }) => {
            ruleTown(state, seat)
        })
        const { session } = turn
        await pressCard(session, 'tax')
        await settled(session)
        expect(lastByUser(turn)).toMatchObject({ type: ActionType.Tax })
        expect(session.actionPanel.blocks.filter(({ stands }) => stands === 'tray')).toEqual([])
    })

    it('R-3.9.1, R-3.9.3 Improve and Tend Landscape share one pick: no mode rows, no tray', async () => {
        const { session } = await atCards(['improve', 'tax'], (state, { seat, other }) => {
            placeMarker(state, seat, emptySpace(state, 'town'))
            giveSeal(state, seat)
            const serf = emptySpace(state, 'outpost')
            placeMarker(state, other, serf)
            placeMarker(state, seat, serf)
            giveGood(state, seat, 'wood')
            giveTile(state, seat)
        })
        await pressCard(session, 'improve')
        expect(rowsOf(session.actionPanel, 'modes')).toEqual([])
        expect(session.actionPanel.blocks.filter(({ stands }) => stands === 'tray')).toEqual([])
        expect(session.turn.flow?.picks).toHaveLength(2)
    })

    it('S11 R-3.13-H1 a last Conquer: only Forfeit on the card, one short line, and its press sends', async () => {
        const turn = await atCards(['conquer'])
        const { session, host: game, seat } = turn
        expect(rowLabels(session.actionPanel)).toEqual([])
        expect(session.playedControls).toEqual({ forfeit: 'Forfeit' })
        expect(primaryLabels(session.actionPanel)).toEqual([])
        expect(linesOf(session.actionPanel, 'refusal')).toEqual(["Can't be played last."])
        await session.forfeitTurnCard()
        await settled(session)
        expect(game.sent.get(seat)?.[0]).toMatchObject({ type: ActionType.ForfeitCard })
    })

    it('S12 R-3.3 the pouch declares two cards; the first waits raised, the second sends Tax with the declaration', async () => {
        const turn = await atCards(
            ['tax', 'guild', 'explore'],
            (state, { seat }) => {
                ruleTown(state, seat)
            },
            { pouchGood: 'sulfur' }
        )
        const { session } = turn
        expect(session.bottomHand?.two).toEqual({ on: false })
        session.pressTwoCards()
        flushSync()
        await pressCard(session, 'tax')
        expect(session.bottomHand?.raised).toBe('tax')
        await pressCard(session, 'guild')
        await settled(session)
        expect(lastByUser(turn)).toMatchObject({ type: ActionType.Tax, secondCard: true })
        expect(session.turnPanel?.slot).toEqual(['tax', 'guild'])
        expect(session.turn.card).toBe('guild')
    })

    it('S13 R-3.6 no row for the supply pawns: the spaces light at once, the character popup sends; Distant Kin', async () => {
        const turn = await atCards(['migrate', 'tax'], (state, { seat }) => {
            giveGood(state, seat, 'food')
            state.getPlayerState(seat).pawns[0].character = 'alchemist'
        })
        const { session } = turn
        await pressCard(session, 'migrate')
        // R-1.1
        expect(rowsOf(session.actionPanel, 'flow')).toEqual([])
        const [kin] = migrateOffers(session.gameState, turn.seat).distantKinSpaces
        assertExists(kin, 'R-3.6.2 A starting space opens by Distant Kin')
        await pressTarget(session, spaceTarget(kin))
        await pressPopup(session, /^Monk, /)
        await settled(session)
        expect(lastByUser(turn)).toMatchObject({ type: ActionType.Migrate, distantKin: true })
        expect(session.undoableAction).toBeDefined()
    })

    it('S14 R-3.6 a lit map pawn sends: nothing waits in the panel', async () => {
        const turn = await atCards(['migrate', 'tax'], (state, { seat }) => {
            giveGood(state, seat, 'food')
        })
        const { session, seat } = turn
        await pressCard(session, 'migrate')
        expect(primaryLabels(session.actionPanel)).toEqual([])
        await pressTarget(session, pawnTarget(seat, 1))
        await settled(session)
        expect(lastByUser(turn)).toMatchObject({ type: ActionType.Migrate, onto: 'off' })
    })

    async function ruling(arrange?: Parameters<typeof atCards>[1]) {
        let spaceId: SpaceId = RoadEnd
        const turn = await atCards(['improve', 'tax'], (state, context) => {
            spaceId = emptySpace(state, 'town')
            placeMarker(state, context.seat, spaceId)
            state.recomputeRanks()
            giveSeal(state, context.seat)
            arrange?.(state, context)
        })
        return { ...turn, spaceId }
    }

    it('S15 R-3.9 the feudum disc pressed sends, its tile revealed; the panel has no primary', async () => {
        const turn = await ruling()
        const { session, spaceId } = turn
        await pressCard(session, 'improve')
        await pressTarget(session, spaceTarget(spaceId))
        expect(primaryLabels(session.actionPanel)).toEqual([])
        await pressPopup(session, 'Monk feudum')
        await settled(session)
        expect(lastByUser(turn)).toMatchObject({ type: ActionType.Improve, revealsInfo: true })
    })

    it('S16 R-4.3.2 the tray holds no line, and the tab no word of the tile', async () => {
        const turn = await ruling((state) => {
            for (const stack of Object.values(state.regionStacks)) {
                stack.reverse()
            }
        })
        const { session } = turn
        await pressCard(session, 'improve')
        expect(linesOf(session.actionPanel, 'flow')).toEqual([])
        const flow = session.turn.flow
        assertExists(flow, 'R-3.9 Improve opens its flow')
        const chips = flow.picks.flatMap(({ notes }) => notes ?? [])
        expect(chips.map(({ label }) => label)).toEqual(['town to feudum · 1 seal'])
    })

    it('S17 R-3.9.3 the space, its popup of tiles, and the Collect chip that sends', async () => {
        const spaces: SpaceId[] = []
        const turn = await atCards(['improve', 'tax'], (state, { seat, other }) => {
            const spaceId = emptySpace(state, 'outpost')
            spaces.push(spaceId)
            placeMarker(state, other, spaceId)
            placeMarker(state, seat, spaceId)
            state.recomputeRanks()
            giveGood(state, seat, 'wood')
            giveTile(state, seat)
            giveTile(state, seat)
        })
        const { session } = turn
        await pressCard(session, 'improve')
        expect(rowsOf(session.actionPanel, 'flow')).toEqual([])
        await pressTarget(session, spaceTarget(spaces[0]))
        expect(session.turn.flow?.popup?.choices).toHaveLength(2)
        await pressPopup(session, /tile$/)
        await pressTarget(session, spaceTarget(spaces[0]))
        await settled(session)
        expect(lastByUser(turn)).toMatchObject({ type: ActionType.TendLandscape, collect: true })
    })
})

/** R-3.10.1 */
async function explored(arrange?: (state: HydratedFeudumGameState, seat: string) => void) {
    const table = hold(
        await seatedAtCards(['explore', 'tax'], (state, { seat }) => {
            placeMarker(state, seat, emptySpace(state, 'outpost'))
            buildFeudum(state, seat, emptySpace(state, 'farm'))
            state.recomputeRanks()
            returnGoods(state, seat)
            arrange?.(state, seat)
        })
    )
    await pressCard(table.session, 'explore')
    await settled(table.session)
    expect(lastByUser(table)).toMatchObject({ type: ActionType.Explore })
    return table
}

describe('R-4.6 a feast’s staged moves stand on its boards, never in the tray', () => {
    async function pushing() {
        // R-3.16.3
        const table = await atGuild((state, { seat, other }) => {
            setPawns(state, seat, ['knight', 'knight'])
            state.supply.haversack.sulfur -= 1
            state.getPlayerState(seat).barrel = 1
            setShillings(state, seat, 0)
            setMaster(state, other, 'farmer')
            setBarn(state, { sulfur: 3, iron: 2 })
        })
        const { session } = table
        await pressCard(session, 'guild')
        flushSync()
        await settled(session)
        expect(session.turnPanel?.modes).toEqual([])
        const pair = session.guild.grown?.pair
        assertExists(pair, 'The lone feast opens on the two boards')
        expect([pair.guild, pair.fn]).toEqual(['farmer', 'push'])
        return session
    }

    async function pressPair(session: FeudumGameSession, id: string) {
        const piece = session.guild.grown?.pair?.boards
            .flatMap(({ pieces }) => pieces)
            .find((one) => one.id === id && one.press)
        assertExists(piece?.press, `The boards light ${id}`)
        await session.pressGrown(piece.press)
        flushSync()
        await settled(session)
    }

    it('each staged good lands on the boards; the tray lists none and has no send', async () => {
        const session = await pushing()
        await pressPair(session, 'good:sulfur')
        await pressPair(session, 'good:sulfur')
        await pressPair(session, 'good:iron')
        expect(session.guild.value('picks')).toHaveLength(3)
        expect(session.guild.playedTrade).toMatchObject({ bought: 3 })
        expect(linesOf(session.actionPanel)).toEqual([])
        // R-X.2
        expect(primaryLabels(session.actionPanel)).toEqual([])
        expect(session.guildPanel).not.toHaveProperty('primary')
    })

    it('Undo takes back the latest staged good, one press at a time', async () => {
        const session = await pushing()
        await pressPair(session, 'good:sulfur')
        await pressPair(session, 'good:iron')
        await session.undo()
        flushSync()
        expect(session.guild.value('picks')).toEqual([{ kind: 'good', good: 'sulfur' }])
        await session.undo()
        flushSync()
        expect(session.guild.value('picks') ?? []).toEqual([])
    })
})

describe('Explore, Harvest, Tax, Repeat, Defend', () => {
    it('S18 R-4.4.1 the writs deal over the map; the panel keeps no line, row or button', async () => {
        const table = await explored((state, seat) => {
            giveGood(state, seat, 'iron')
        })
        const { session, other } = table
        const view = () => session.actionPanel
        expect(linesOf(view())).toEqual([])
        expect(primaryLabels(view())).toEqual([])
        expect(session.writFan?.writs).toHaveLength(3)
        expect(session.undoableAction).toBeUndefined()
        const watcher = await table.host.openSeat(other)
        expect(watcher.writFan).toBeUndefined()
        const asker = session.myPlayerId
        assertExists(asker, 'The session is a seat')
        expect(watcher.bandWaiting).toEqual([asker])
        const [first] = session.writFan?.writs ?? []
        assertExists(first, 'A writ is dealt')
        await session.pressWrit(first.writId)
        await session.declineShovels()
        await settled(session)
        expect(lastByUser(table)).toMatchObject({ type: ActionType.KeepWrits })
        expect(lastByUser(table)?.revealsInfo).toBeFalsy()
    })

    it('S19 R-3.10.2 the second keep has no Shovels & Swords chip; its writ press sends', async () => {
        const table = await explored((state, seat) => {
            giveGood(state, seat, 'iron')
        })
        const { session } = table
        const [first] = session.writFan?.writs ?? []
        assertExists(first, 'A writ is dealt')
        await session.pressWrit(first.writId)
        await session.pressShovels()
        await settled(session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.KeepWrits,
            shovelsAndSwords: true,
            revealsInfo: true
        })
        expect(session.writFan?.writs).toHaveLength(2)
        expect(session.writFan?.shovels).toBeUndefined()
        const [again] = session.writFan?.writs ?? []
        assertExists(again, 'Two more are dealt')
        await session.pressWrit(again.writId)
        await settled(session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.KeepWrits,
            keep: [again.writId]
        })
    })

    async function ruledFarm(arrange?: (state: HydratedFeudumGameState, seat: string) => void) {
        let spaceId: SpaceId = RoadEnd
        const turn = await atCards(['harvest', 'tax'], (state, { seat }) => {
            spaceId = emptySpace(state, 'farm')
            placeMarker(state, seat, spaceId)
            arrange?.(state, seat)
        })
        await pressCard(turn.session, 'harvest')
        await pressTarget(turn.session, spaceTarget(spaceId))
        return { ...turn, spaceId }
    }

    it('S20 R-3.11 favours: two rows by the farm, the second showing the bead; no primary', async () => {
        const turn = await ruledFarm((state, seat) => {
            noFarmer(state, seat)
            giveBead(state, seat)
            giveBead(state, seat)
        })
        const { session } = turn
        expect(session.boardPopup?.rows).toBe(true)
        const favours = session.boardPopup?.choices.find(({ label }) => label.startsWith('Favours'))
        expect(favours?.art).toMatchObject({ kind: 'harvest', bead: 2 })
        expect(primaryLabels(session.actionPanel)).toEqual([])
        await pressPopup(session, /^Favours/)
        await settled(session)
        expect(lastByUser(turn)).toMatchObject({ type: ActionType.Harvest, mode: 'favours' })
    })

    it('S21 R-3.11.3 the farm press inspects; the drawn goods stand in the popup, its cross sends null', async () => {
        const turn = await ruledFarm((state, seat) => {
            state.getPlayerState(seat).pawns[0].character = 'farmer'
        })
        const { session, seat } = turn
        await settled(session)
        expect(lastByUser(turn)).toMatchObject({ type: ActionType.Harvest, mode: 'inspect' })
        const offer = chooseFavoursOffer(session.gameState, seat)
        assertExists(offer, 'The harvester is asked')
        expect(session.boardPopup?.choices.every(({ art }) => art?.kind === 'good')).toBe(true)
        expect(linesOf(session.actionPanel)).toEqual([])
        expect(session.undoableAction?.type).not.toBe(ActionType.Harvest)
        await session.boardPopup?.decline?.press()
        await settled(session)
        expect(lastByUser(turn)).toMatchObject({ type: ActionType.ChooseFavours, favours: null })
    })

    it('S23 R-3.15 the round stands in the hand, Déjà Vu on its tab, hover lights what a replay would', async () => {
        const turn = await atCards(['repeat', 'tax'], (state, { seat }) => {
            state
                .getPlayerState(seat)
                .played.push(
                    { kind: 'move', use: 'regular' },
                    { kind: 'explore', use: 'regular' },
                    { kind: 'conquer', use: 'forfeited' }
                )
            ruleOutpost(state, seat)
        })
        const { session, seat } = turn
        await pressCard(session, 'repeat')
        expect(rowsOf(session.actionPanel, 'replays')).toEqual([])
        const hand = session.bottomHand
        expect(hand?.cards.map(({ kind }) => kind)).toEqual(['move', 'explore', 'conquer'])
        expect(hand?.replaying).toEqual({ lit: ['move', 'explore'], dejaVu: ['explore'] })
        expect(session.cardLights('move')).toContain(pawnTarget(seat, 1))
        expect(session.cardLights('conquer')).toEqual([])
        await session.replayFromHand('move')
        expect(session.turn.mode).toBe(ActionType.Move)
        expect(session.playedControls?.steps).toBeDefined()
    })

    it('S24 R-3.14.1 the card press plays Defend: +1 vp at once, and Undo is offered', async () => {
        const turn = await atCards(['defend', 'tax'])
        const { session, seat } = turn
        const score = session.gameState.getPlayerState(seat).score
        await pressCard(session, 'defend')
        await settled(session)
        expect(lastByUser(turn)).toMatchObject({ type: ActionType.PlayDefend })
        expect(session.gameState.getPlayerState(seat).score).toBe(score + 1)
        expect(session.undoableAction).toBeDefined()
    })
})

describe('Conquer', () => {
    it('R-4.8.2 the staged target opens the tally at the fight, by source; the tray holds none', async () => {
        let spaceId: SpaceId = RoadEnd
        const turn = await atCards(
            ['conquer', 'tax', 'move'],
            (state, { seat, other }) => {
                spaceId = emptySpace(state, 'outpost')
                addPawn(state, seat, 'knight', spaceId)
                addPawn(state, other, 'knight', spaceId)
            },
            { otherCards: ['tax', 'guild'] }
        )
        const { session, other } = turn
        await pressCard(session, 'conquer')
        const pawn = session.gameState
            .getPlayerState(other)
            .pawns.find((row) => row.spaceId === spaceId)
        assertExists(pawn, 'The defender stands there')
        const count = turn.host.actions.length
        await pressTarget(session, pawnTarget(other, pawn.n))
        expect(turn.host.actions).toHaveLength(count)
        const tally = session.boardFight?.tally
        expect(tally?.attack.map(({ label }) => label)).toEqual([
            `${session.getPlayerName(turn.seat)}'s knight +1`
        ])
        expect(tally?.defence.map(({ label }) => label)).toEqual([
            `${session.getPlayerName(other)}'s knight +2`
        ])
        expect(session.boardFight?.send).toMatchObject({ label: 'Conquer' })
    })
})

describe('Move', () => {
    function stand(
        state: HydratedFeudumGameState,
        playerId: string,
        ...spaces: readonly SpaceId[]
    ) {
        state.getPlayerState(playerId).pawns.forEach((pawn, index) => {
            const spaceId = spaces.at(index)
            if (index >= spaces.length || !spaceId) {
                delete pawn.spaceId
                delete pawn.character
                return
            }
            pawn.spaceId = spaceId
            pawn.character = 'farmer'
        })
    }

    it('S25 R-3.7.1 the pips fall with each step, Done stands on the card, and no tray', async () => {
        const turn = await atCards(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Inland, 'space.forest.1')
        })
        const { session, seat } = turn
        await pressCard(session, 'move')
        const tray = () => session.actionPanel.blocks.filter(({ stands }) => stands === 'tray')
        expect(tray()).toEqual([])
        expect(session.playedControls?.steps).toEqual({ allowance: 2, left: 2 })
        await pressTarget(session, pawnTarget(seat, 1))
        await pressTarget(session, spaceTarget(RoadEnd))
        expect(session.playedControls?.steps).toEqual({ allowance: 2, left: 1 })
        expect(session.playedControls?.done).toBe('Done')
        expect(tray()).toEqual([])
        await session.undo()
        flushSync()
        expect(session.playedControls?.steps).toEqual({ allowance: 2, left: 2 })
    })

    it('S26 R-4.2 no popup before a space is pressed, and no Move rows in the panel', async () => {
        const turn = await atCards(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Inland)
        })
        const { session } = turn
        await pressCard(session, 'move')
        expect(session.movePanel?.popup).toBeUndefined()
        expect(rowsOf(session.actionPanel, 'move')).toEqual([])
    })

    it('S29, S30 the last step opens the pilfer, and the pilfer press sends the Move', async () => {
        const turn = await atCards(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Inland)
            showLocation(state, RoadEnd, 'outpost')
            state.supply.haversack.iron -= 1
            state.spaces[RoadEnd].goods.iron += 1
        })
        const { session } = turn
        await pressCard(session, 'move')
        await pressTarget(session, spaceTarget(RoadEnd))
        expect(session.playedControls?.steps).toEqual({ allowance: 1, left: 0 })
        expect(primaryLabels(session.actionPanel)).toEqual([])
        const pilfer = [...session.boardOffer.targets.keys()].find((target) =>
            target.startsWith('pilfer:')
        )
        assertExists(pilfer, 'The iron may be pilfered')
        await pressTarget(session, pilfer)
        await settled(session)
        expect(lastByUser(turn)).toMatchObject({
            type: ActionType.Move,
            pilfer: { resource: 'iron' }
        })
        expect(session.undoableAction).toBeDefined()
    })

    it('S31 R-3.7.5 the voyage is asked on the board: the panel holds no line, row or primary', async () => {
        const table = hold(await atDisc({ kind: 'voyage' }))
        const { session } = table
        expect(linesOf(session.actionPanel)).toEqual([])
        expect(rowLabels(session.actionPanel, 'disc')).toEqual([])
        expect(primaryLabels(session.actionPanel)).toEqual([])
    })

    it('R-3.7-H1, R-X.2 a stored ask to step on to 2 has no warning or primary: its chip sends', async () => {
        const table = hold(
            await atDisc({ kind: 'voyage' }, (state, { seat }) => {
                state.voyageTrack[seat] = 'track.voyage.1'
            })
        )
        const { session } = table
        expect(linesOf(session.actionPanel)).toEqual([])
        expect(primaryLabels(session.actionPanel)).toEqual([])
        await session.pressTurnTarget(voyageTarget(2))
        await settled(session)
        expect(lastByUser(table)).toMatchObject({ type: ActionType.PlaceDisc, revealsInfo: true })
    })
})

/** R-3.11.3 */
function noFarmer(state: HydratedFeudumGameState, seat: string) {
    for (const pawn of state.getPlayerState(seat).pawns) {
        if (pawn.character === 'farmer') {
            pawn.character = 'knight'
        }
    }
}

interface Reveal {
    readonly file: string
    readonly variant: string
    readonly type: ActionType
    readonly onPress?: true
    readonly reach: () => Promise<{
        readonly table: { readonly host: FeudumHost }
        readonly label?: string
        readonly press: () => Promise<void>
    }>
}

async function pairPress(
    arrange: GuildArrange,
    guildId: Parameters<typeof guildTarget>[0],
    fn: RegExp,
    pieces: readonly string[],
    sends: 'done' | 'last'
) {
    const table = await atGuild(arrange)
    const { session } = table
    await pressCard(session, 'guild')
    if (session.guild.value('guild') !== guildId) {
        await pressTarget(session, guildTarget(guildId))
    }
    await openStrip(session, fn)
    const pressPiece = async (id: string | undefined) => {
        const piece = session.guild.grown?.pair?.boards
            .flatMap((board) => board.pieces)
            .find((one) => one.id === id && one.press)
        assertExists(piece?.press, `The boards light ${id}`)
        await pressGrown(session, piece.press)
    }
    for (const id of sends === 'last' ? pieces.slice(0, -1) : pieces) {
        await pressPiece(id)
    }
    expect(primaryLabels(session.actionPanel)).toEqual([])
    return {
        table,
        label: undefined,
        press: async () => {
            if (sends === 'last') {
                await pressPiece(pieces.at(-1))
            } else {
                await session.pressPlayedDone()
            }
            await settled(session)
        }
    }
}

/** R-4.6.3 */
const BarnFull = FarmerBarn.capacity

const R1C1 = 'guild.noble.scroll.r1c1'
const R1C2 = 'guild.noble.scroll.r1c2'

const Reveals: readonly Reveal[] = [
    {
        file: 'finaliseHand',
        variant: 'the hand',
        type: ActionType.FinaliseHand,
        reach: async () => {
            const table = await atHands()
            const session = await table.openSeat(table.order[0])
            for (const kind of FourCards) {
                session.toggleHandCard(kind)
            }
            flushSync()
            return {
                table: { host: table },
                label: session.bottomHand?.king ?? '',
                press: async () => {
                    await session.finaliseHand()
                    await settled(session)
                }
            }
        }
    },
    {
        file: 'explore',
        variant: 'the draw',
        type: ActionType.Explore,
        onPress: true,
        reach: async () => {
            const table = hold(
                await seatedAtCards(['explore', 'tax'], (state, { seat }) => {
                    placeMarker(state, seat, emptySpace(state, 'outpost'))
                    state.recomputeRanks()
                })
            )
            return {
                table,
                press: async () => {
                    await pressCard(table.session, 'explore')
                    await settled(table.session)
                }
            }
        }
    },
    ...(
        [
            ['a plain harvest', /^Harvest \d+ onto the farm$/, undefined],
            ['favours', /^Favours/, undefined],
            ['inspect', undefined, 'farmer']
        ] as const
    ).map(([variant, popup, character]): Reveal => ({
        file: 'harvest',
        variant,
        type: ActionType.Harvest,
        onPress: true,
        reach: async () => {
            let spaceId: SpaceId = RoadEnd
            const table = await atCards(['harvest', 'tax'], (state, { seat }) => {
                spaceId = emptySpace(state, 'farm')
                placeMarker(state, seat, spaceId)
                if (character) {
                    state.getPlayerState(seat).pawns[0].character = character
                } else {
                    noFarmer(state, seat)
                }
            })
            const { session } = table
            await pressCard(session, 'harvest')
            expect(primaryLabels(session.actionPanel)).toEqual([])
            return {
                table,
                press: async () => {
                    await pressTarget(session, spaceTarget(spaceId))
                    if (popup) {
                        await pressPopup(session, popup)
                    }
                    await settled(session)
                }
            }
        }
    })),
    {
        file: 'improve',
        variant: 'a tile taken',
        type: ActionType.Improve,
        onPress: true,
        reach: async () => {
            let spaceId: SpaceId = RoadEnd
            const table = await atCards(['improve', 'tax'], (state, { seat }) => {
                spaceId = emptySpace(state, 'town')
                placeMarker(state, seat, spaceId)
                giveSeal(state, seat)
            })
            const { session } = table
            await pressCard(session, 'improve')
            await pressTarget(session, spaceTarget(spaceId))
            expect(primaryLabels(session.actionPanel)).toEqual([])
            return {
                table,
                press: async () => {
                    await pressPopup(session, 'Monk feudum')
                    await settled(session)
                }
            }
        }
    },
    ...(
        [
            ['flips Defend', true],
            ['lets it stand', false]
        ] as const
    ).map(([variant, flip]): Reveal => ({
        file: 'answerAttack',
        variant,
        type: ActionType.AnswerAttack,
        onPress: true,
        reach: async () => {
            const { table, defender } = await defended()
            const answer = defender.boardAnswer
            const press = flip ? answer?.press : answer?.cross.press
            assertExists(press, 'The defender is asked on the board')
            return {
                table,
                press: async () => {
                    press()
                    await settled(defender)
                }
            }
        }
    })),
    ...(
        [
            ['Royal Immunity', true],
            ['lets it go', false]
        ] as const
    ).map(([variant, immunity]): Reveal => ({
        file: 'answerStarve',
        variant,
        type: ActionType.AnswerStarve,
        onPress: true,
        reach: async () => {
            const table = await starving()
            const { session, other } = table
            const answerer = await table.host.openSeat(other)
            await settled(session)
            await settled(answerer)
            const answer = answerer.boardAnswer
            const press = immunity ? answer?.press : answer?.cross.press
            assertExists(press, 'The owner is asked on the board')
            return {
                table,
                press: async () => {
                    press()
                    await settled(answerer)
                }
            }
        }
    })),
    {
        file: 'guildAction',
        variant: 'a Merchant pull reaches a threshold, on Done',
        type: ActionType.GuildAction,
        onPress: true,
        reach: () =>
            pairPress(
                (state, { seat, other }) => {
                    setJourneyman(state, seat, 'merchant', other)
                    setBarn(state, { iron: 2, wood: 1 })
                    setMarket(state, { saltpeter: 3, sulfur: 3, iron: 1, wood: 3, food: 3 })
                },
                'merchant',
                /^Pull/,
                ['good:iron', 'good:iron', 'good:wood'],
                'done'
            )
    },
    {
        file: 'guildAction',
        variant: 'a Monk trade draws a hidden bead, on the beads’ press',
        type: ActionType.GuildAction,
        onPress: true,
        reach: async () => {
            const table = await atGuild((state, { seat }) => {
                setBeads(state, { rosary: [5, 2], chickens: [] })
                setShillings(state, seat, 9)
            })
            const { session } = table
            await pressCard(session, 'guild')
            if (session.guild.value('guild') !== 'monk') {
                await pressTarget(session, guildTarget('monk'))
            }
            const beads = grownOf(session).trade?.pieces.find(({ id }) => id === 'beads')?.press
            assertExists(beads, 'R-4.6.3 The Monk board lights its beads')
            return {
                table,
                press: async () => {
                    await pressGrown(session, beads)
                    // R-4.6.3
                    if (session.guild.entry('guild')?.source === 'auto') {
                        expect(primaryLabels(session.actionPanel)).toEqual([])
                        await session.pressPlayedDone()
                    }
                    await settled(session)
                }
            }
        }
    },
    {
        file: 'guildAction',
        variant: 'a Farmer pull draws a hidden bead, on the beads’ press',
        type: ActionType.GuildAction,
        onPress: true,
        reach: () =>
            pairPress(
                (state, { seat, other }) => {
                    setJourneyman(state, seat, 'farmer', other)
                    setBeads(state, { rosary: [5, 2], chickens: [3] })
                },
                'farmer',
                /^Pull/,
                ['beads'],
                'last'
            )
    },
    {
        file: 'guildAction',
        variant: 'a Monk push draws a hidden bead, on the beads’ press',
        type: ActionType.GuildAction,
        onPress: true,
        reach: () =>
            pairPress(
                (state, { seat }) => {
                    setMaster(state, seat, 'monk')
                    setBeads(state, { rosary: [5, 2], chickens: [] })
                    state.supply.shillings -= 2
                    state.guilds.monk.coffer = 2
                    // A market trade open too, so the Monk is a pick, not the only guild lit.
                    setMarket(state, { wood: 2 })
                },
                'monk',
                /^Push/,
                ['beads'],
                'last'
            )
    },
    {
        file: 'guildAction',
        variant: "a Farmer trade over the barn's limit spills at random, on the reward's press",
        type: ActionType.GuildAction,
        onPress: true,
        reach: async () => {
            const farms: SpaceId[] = []
            const table = await atGuild((state, { seat }) => {
                farms.push(
                    ruleFarm(state, seat, emptySpace(state, 'farm'), { food: 4 }),
                    ruleFarm(state, seat, emptySpace(state, 'farm'), { food: 4 })
                )
                setBarn(state, { wood: BarnFull })
                setBeads(state, { rosary: [5, 2], chickens: [3] })
            })
            const { session } = table
            await pressCard(session, 'guild')
            if (session.guild.value('guild') !== 'farmer') {
                await pressTarget(session, guildTarget('farmer'))
            }
            await openStrip(session, /^Trade/)
            await pressTarget(session, spaceTarget(farms[0]))
            return {
                table,
                press: async () => {
                    await pressPopup(session, /^2 shillings/)
                    await settled(session)
                }
            }
        }
    },
    {
        file: 'guildAction',
        variant: 'a Monk pull flips a seal, on the seal’s press',
        type: ActionType.GuildAction,
        onPress: true,
        reach: () =>
            pairPress(
                (state, { seat, other }) => {
                    setJourneyman(state, seat, 'monk', other)
                    setScrolls(state, [R1C1, R1C2])
                },
                'monk',
                /^Pull/,
                [`scroll:${R1C2}`],
                'last'
            )
    },
    {
        file: 'guildAction',
        variant: 'a Noble push flips seals, on the second seal’s press',
        type: ActionType.GuildAction,
        onPress: true,
        reach: () =>
            pairPress(
                (state, { seat }) => {
                    setMaster(state, seat, 'noble')
                    setScrolls(state, [R1C1, R1C2])
                },
                'noble',
                /^Push/,
                [`scroll:${R1C1}`, `scroll:${R1C2}`],
                'last'
            )
    },
    {
        file: 'feast',
        variant: 'a Monk push at a Feast, on the two boards, at its beads’ press',
        type: ActionType.Feast,
        onPress: true,
        reach: () =>
            pairPress(
                (state, { seat, other }) => {
                    setPawns(state, seat, ['knight', 'knight'])
                    state.supply.haversack.sulfur -= 1
                    state.getPlayerState(seat).barrel = 1
                    setMaster(state, other, 'monk')
                    setBeads(state, { rosary: [5, 2], chickens: [] })
                    state.supply.shillings -= 2
                    state.guilds.monk.coffer = 2
                    const [, second] = state.getPlayerState(seat).pawns
                    const [, otherSecond] = state.getPlayerState(other).pawns
                    assertExists(second, 'The seat has a second pawn')
                    assertExists(otherSecond, 'The opponent has a second pawn')
                    second.spaceId = RoadEnd
                    otherSecond.spaceId = RoadEnd
                },
                'monk',
                /^Push/,
                ['beads'],
                'last'
            )
    },
    {
        file: 'keepWrits',
        variant: 'with Shovels & Swords',
        type: ActionType.KeepWrits,
        onPress: true,
        reach: async () => {
            const table = await explored((state, seat) => {
                giveGood(state, seat, 'iron')
            })
            const { session } = table
            const [first] = session.writFan?.writs ?? []
            assertExists(first, 'A writ is dealt')
            await session.pressWrit(first.writId)
            expect(primaryLabels(session.actionPanel)).toEqual([])
            return {
                table,
                press: async () => {
                    await session.pressShovels()
                    await settled(session)
                }
            }
        }
    },
    ...[1, 3, 5].map((from): Reveal => ({
        file: 'placeDisc',
        // R-3.7-H1
        variant: `a stored ask to step on to voyage space ${from + 1}`,
        type: ActionType.PlaceDisc,
        onPress: true,
        reach: async () => {
            const table = hold(
                await atDisc({ kind: 'voyage' }, (state, { seat }) => {
                    state.voyageTrack[seat] = `track.voyage.${from}`
                })
            )
            const { session } = table
            expect(primaryLabels(session.actionPanel)).toEqual([])
            return {
                table,
                press: async () => {
                    await session.pressTurnTarget(voyageTarget(from + 1))
                    await settled(session)
                }
            }
        }
    })),
    {
        file: 'playMandate',
        variant: 'it draws goods',
        type: ActionType.PlayMandate,
        onPress: true,
        reach: async () => {
            const table = hold(
                await seatedAtCards(['tax', 'move', 'guild'], (state, { seat }) => {
                    returnGoods(state, seat)
                    holdWrit(state, seat, 'writ.mandate.6')
                    threePawns(state, seat)
                    for (const pawn of state.getPlayerState(seat).pawns) {
                        pawn.character = 'farmer'
                    }
                    state.recomputeRanks()
                })
            )
            const { session, seat } = table
            const revealing = playMandateOffers(session.gameState, seat).find(
                (offer) => offer.revealsInfo && !offer.refused
            )
            assertExists(revealing, 'R-4.4-H4 Three goods from the supply show what they are')
            assertExists(revealing.rewardGuild, 'R-4.4-H4 Mandate 6 pays by a guild')
            await raiseWrit(session, revealing.writId)
            const half = halfOf(session, revealing.rewardGuild)
            assertExists(half.press, 'The writ offers this alternative')
            const press = half.press
            return {
                table,
                label: session.atWillPanel?.primary?.label,
                press: async () => {
                    await session.pressDraftChoice({ press })
                    await settled(session)
                    expect(session.atWillPanel?.primary).toBeUndefined()
                    expect(session.undoableAction).toBeUndefined()
                }
            }
        }
    }
]

async function starving() {
    let spaceId: SpaceId = RoadEnd
    const table = hold(
        await seatedAtCards(
            ['conquer', 'tax', 'move'],
            (state, { seat, other }) => {
                spaceId = emptySpace(state, 'outpost')
                addPawn(state, seat, 'noble', spaceId)
                placeMarker(state, seat, spaceId)
                placeMarker(state, other, spaceId)
                state.recomputeRanks()
                holdFood(state, other, 1)
            },
            { otherCards: ['defend', 'tax'] }
        )
    )
    const { session, other } = table
    await pressCard(session, 'conquer')
    await pressTarget(session, markerTarget(spaceId, other, 'serf'))
    await session.sendStarve()
    return table
}

async function defended() {
    let spaceId: SpaceId = RoadEnd
    const table = hold(
        await seatedAtCards(
            ['conquer', 'tax', 'move'],
            (state, { seat, other }) => {
                spaceId = emptySpace(state, 'outpost')
                addPawn(state, seat, 'knight', spaceId)
                addPawn(state, other, 'knight', spaceId)
                state.recomputeRanks()
            },
            { otherCards: ['defend', 'tax'] }
        )
    )
    const { session, other } = table
    const defender = await table.host.openSeat(other)
    await pressCard(session, 'conquer')
    const pawn = session.gameState
        .getPlayerState(other)
        .pawns.find((row) => row.spaceId === spaceId)
    assertExists(pawn, 'The defender stands there')
    await pressTarget(session, pawnTarget(other, pawn.n))
    await session.sendFight()
    await settled(session)
    await settled(defender)
    return { table, defender }
}

const SystemRevealers: readonly ActionType[] = [
    ActionType.ReplenishGuilds,
    ActionType.ReplenishMap,
    ActionType.RevealPouches,
    ActionType.RollProgressDie,
    ActionType.ScoreGame
]

describe("R-X.2 every send that can't be undone names itself: the list, not a sample", () => {
    it('the list holds every Action the logic declares can set revealsInfo', () => {
        const listed = [...new Set(Reveals.map(({ type }) => type)), ...SystemRevealers].sort()
        expect([...RevealingActionTypes].sort()).toEqual(listed)
    })

    it.each(Reveals.map((row) => [row.file, row.variant, row] as const))(
        '%s: %s',
        async (_file, _variant, { type, reach, onPress }) => {
            const { table, label, press } = await reach()
            if (onPress) {
                expect(label).toBeUndefined()
            } else {
                expect(label).toContain(CantBeUndone)
            }
            const before = table.host.actions.length
            await press()
            expect(table.host.actions.length).toBeGreaterThan(before)
            expect(lastByUser(table)).toMatchObject({ type, revealsInfo: true })
        }
    )

    it("an Improve that takes the fallback tile sends on the stack's press too", async () => {
        const table = await atCards(['improve', 'tax'], (state, { seat }) => {
            const spaceId = emptySpace(state, 'town')
            placeMarker(state, seat, spaceId)
            giveSeal(state, seat)
            state.epoch = 'track.epoch.iii'
            const home = Object.entries(state.regionStacks).find(([region]) =>
                spaceId.includes(region.replace('region.', ''))
            )
            home?.[1].reverse()
        })
        const { session } = table
        await pressCard(session, 'improve')
        const picks = session.turn.flow?.picks
        assertExists(picks, 'R-3.9 Improve opens its flow')
        const [{ target }] = picks
        await pressTarget(session, target)
        await pressPopup(session, 'Monk feudum')
        const stacks = session.turn.flow?.picks
        assertExists(stacks, 'R-3.9 The Monk keeps the flow open')
        // R-1.4
        expect(session.turn.flow?.primaryName).toMatch(/^Improve the \w+ to \w+$/)
        expect(session.turn.flow?.primaryNamed).toMatch(/^Improve the \w+ \w+ from the left to /)
        const [stack] = stacks
        expect(stack.target.startsWith('stack:')).toBe(true)
        expect(primaryLabels(session.actionPanel)).toEqual([])
        await pressTarget(session, stack.target)
        await settled(session)
        expect(lastByUser(table)).toMatchObject({ type: ActionType.Improve, revealsInfo: true })
    })

    it('a send that can be undone never says it', async () => {
        const influence = await atCards(['influence', 'tax'], (state, { seat }) => {
            ruleOutpost(state, seat)
        })
        await pressCard(influence.session, 'influence')
        expect(primaryLabels(influence.session.actionPanel).join()).not.toContain(CantBeUndone)
        host?.close()

        const tax = await atCards(['tax', 'guild'], (state, { seat }) => {
            ruleTown(state, seat)
        })
        await pressCard(tax.session, 'tax')
        await settled(tax.session)
        expect(lastByUser(tax)).toMatchObject({ type: ActionType.Tax })
        expect(lastByUser(tax)?.revealsInfo).toBeFalsy()
        host?.close()

        const keep = await explored()
        expect(primaryLabels(keep.session.actionPanel)).toEqual([])
        expect(keep.session.writFan?.shovels).toBeUndefined()
        host?.close()

        const voyage = hold(await atDisc({ kind: 'voyage' }))
        expect(linesOf(voyage.session.actionPanel).join()).not.toContain(CantBeUndone)
    })
})
