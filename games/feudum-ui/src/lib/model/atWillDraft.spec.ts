import { giveSeal, giveTile, giveVessel, holdWrit } from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { ActionSource, assertExists } from '@tabletop/common'
import {
    ActionType,
    cardTurnSeat,
    MachineState,
    placeMarker,
    playMandateOffers,
    type HydratedFeudumGameState,
    type SpaceId
} from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    atNourishing,
    fillBarrel,
    holdFood,
    sealMarker,
    seatedAtCards,
    threePawns,
    type SeatTable
} from '$lib/testing/followUpTable.js'
import { pressCard, rowLabels } from '$lib/testing/actionPanelView.js'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'
import { atPlayingCards, emptySpace, returnGoods, takeEvery } from '$lib/testing/turnTable.js'
import { AtWillStageOrder, type AtWillValues } from './atWillDraft.svelte.js'
import { chipOf, declinesOf, markerTarget, pawnTarget, roleOf, sealTarget } from './boardOffer.js'
import type { ActionBlock } from './actionPanel.js'
import type { FeudumGameSession } from './session.svelte.js'
import { StagedDraft } from './stagedDraft.svelte.js'
import { tileName } from './tileName.js'
import {
    allSentBy,
    lastByUser,
    plateCells,
    pressDraft,
    pressPlate,
    pressTile,
    tilesGlowing,
    undo
} from '$lib/testing/sessionSteps.js'
import { halfOf, matOf, pressMat, raiseWrit, underTheDeck, writOf } from '$lib/testing/matSteps.js'

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

type Arrange = (state: HydratedFeudumGameState, seat: string) => void

async function atWill(arrange: Arrange): Promise<SeatTable> {
    const table = await seatedAtCards(['tax', 'move', 'guild'], (state, { seat }) => {
        returnGoods(state, seat)
        arrange(state, seat)
    })
    host = table.host
    expect(table.session.gameState.machineState).toBe(MachineState.PlayingCards)
    return table
}

function blocksOf<K extends ActionBlock['kind']>(
    view: FeudumGameSession['actionPanel'],
    kind: K
): Extract<ActionBlock, { kind: K }>[] {
    return view.blocks.filter(
        (block): block is Extract<ActionBlock, { kind: K }> => block.kind === kind
    )
}

async function playHalf(session: FeudumGameSession, writId: string, key: string) {
    await raiseWrit(session, writId)
    await pressMat(session, halfOf(session, key).press)
}

const Mandate5 = 'writ.mandate.5'
const Charter = 'writ.charter.monster-defeat'

describe('R-4.4-H1 The at-will row', () => {
    it('S50 chips show only where something can be done; a writ is on the mat, not the row', async () => {
        const nothing = await atWill(() => undefined)
        expect(nothing.session.atWillPanel).toBeUndefined()
        nothing.host.close()

        const { session } = await atWill((state, seat) => {
            holdFood(state, seat, 1)
            holdWrit(state, seat, Mandate5)
        })
        expect(session.atWillPanel).toBeUndefined()
        expect(writOf(session, Mandate5)).toMatchObject({ raised: false })
    })

    it('S50 mandate 5 raised lights half A, 1 food for 3 shillings; its press sends', async () => {
        const table = await atWill((state, seat) => {
            holdFood(state, seat, 1)
            holdWrit(state, seat, Mandate5)
        })
        const { session, seat } = table
        await raiseWrit(session, Mandate5)
        const halfA = halfOf(session, 'writ.mandate.5.alt.1')
        expect(halfA.label).toContain('A: 1 food → 3s')
        // R-4.4.2 Half B wants wood the seat lacks and has no tile to bring.
        expect(halfOf(session, 'writ.mandate.5.alt.2').press).toBeUndefined()
        await pressMat(session, halfA.press)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.PlayMandate,
            writId: Mandate5,
            alternative: 'writ.mandate.5.alt.1'
        })
        expect(session.gameState.getPlayerState(seat).writCount).toBe(0)
        expect(session.atWill.selection).toEqual({})
    })

    it('S50 picking a card lowers a raised writ and keeps the mat live; Undo back leaves it lowered', async () => {
        const { session } = await atWill((state, seat) => {
            holdFood(state, seat, 1)
            holdWrit(state, seat, Mandate5)
        })
        await raiseWrit(session, Mandate5)
        session.pressTurnCard('tax')
        flushSync()
        expect(session.turn.card).toBe('tax')
        expect(matOf(session).raised).toBeUndefined()
        expect(writOf(session, Mandate5).press).toBeDefined()
        await session.undo()
        flushSync()
        expect(session.turn.card).toBeUndefined()
        expect(matOf(session).raised).toBeUndefined()
        expect(writOf(session, Mandate5).press).toBeDefined()
    })

    it('S50 a lone card is not an auto stage while a writ can be played', async () => {
        const table = await seatedAtCards(['tax'], (state, { seat }) => {
            holdFood(state, seat, 1)
            holdWrit(state, seat, Mandate5)
        })
        host = table.host
        expect(table.session.turn.card).toBeUndefined()
        expect(writOf(table.session, Mandate5).press).toBeDefined()
    })

    it('R-4.4-H5 a writ that can only be discarded keeps a lone card a press too', async () => {
        const table = await seatedAtCards(['tax'], (state, { seat }) => {
            holdWrit(state, seat, Charter)
        })
        host = table.host
        expect(table.session.turn.card).toBeUndefined()
        expect(writOf(table.session, Charter).press).toBeDefined()
    })

    it('Undo lowers the raised writ, and undoes no action', async () => {
        const table = await atWill((state, seat) => {
            holdFood(state, seat, 1)
            holdWrit(state, seat, Mandate5)
        })
        const { session } = table
        const count = table.host.actions.length
        await raiseWrit(session, Mandate5)
        await session.undo()
        expect(matOf(session).raised).toBeUndefined()
        expect(table.host.actions).toHaveLength(count)
    })

    it('R-X.1 another seat has no glow and no press, and History View none', async () => {
        const table = await atWill((state, seat) => {
            holdFood(state, seat, 1)
            holdWrit(state, seat, Mandate5)
        })
        const other = await table.host.openSeat(table.other)
        await settled(other)
        expect(other.atWillPanel).toBeUndefined()
        expect(other.mat).toBeUndefined()
        const { session } = table
        await playHalf(session, Mandate5, 'writ.mandate.5.alt.1')
        await session.history.goToPreviousAction()
        await settled(session)
        expect(session.atWillPanel).toBeUndefined()
        expect(matOf(session).writs.map(({ press }) => press)).toEqual([undefined])
        expect(session.boardOffer.dimsRest).toBe(false)
    })
})

describe('R-4.4.2 PlayMandate', () => {
    it("R-X.2 a mandate that draws goods sends on its half's press, and Undo stops before it", async () => {
        const table = await atWill((state, seat) => {
            holdWrit(state, seat, 'writ.mandate.6')
            threePawns(state, seat)
            for (const pawn of state.getPlayerState(seat).pawns) {
                pawn.character = 'farmer'
            }
            state.recomputeRanks()
        })
        const { session, seat } = table
        const offers = playMandateOffers(session.gameState, seat)
        const revealing = offers.find((offer) => offer.revealsInfo && !offer.refused)
        assertExists(revealing, 'R-4.4-H4 Three goods from the supply show what they are')
        const count = table.host.actions.length
        assertExists(revealing.rewardGuild, 'Mandate 6 pays by a guild')
        await playHalf(session, revealing.writId, revealing.rewardGuild)
        await settled(session)
        expect(table.host.actions).toHaveLength(count + 1)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.PlayMandate,
            writId: revealing.writId,
            rewardGuild: revealing.rewardGuild,
            revealsInfo: true
        })
        expect(session.atWillPanel?.primary).toBeUndefined()
        expect(session.undoableAction).toBeUndefined()
    })

    it('R-4.4-H4 mandate 6 gives the Alchemist reward a tab for each vessel, and sends the one pressed', async () => {
        const table = await atWill((state, seat) => {
            holdWrit(state, seat, 'writ.mandate.6')
            threePawns(state, seat)
            for (const pawn of state.getPlayerState(seat).pawns) {
                pawn.character = 'alchemist'
            }
            state.recomputeRanks()
            state.getPlayerState(seat).vessels['flying-machine'] +=
                state.supply.vessels['flying-machine']
            state.supply.vessels['flying-machine'] = 0
            state.getPlayerState(seat).vessels.ship += state.supply.vessels.ship - 1
            state.supply.vessels.ship = 1
        })
        const { session } = table
        const submersibles = session.gameState.supply.vessels.submersible
        await raiseWrit(session, 'writ.mandate.6')
        const halves = matOf(session).raised?.halves ?? []
        // R-4.4.2
        expect(halves.map(({ key, label }) => [key, label])).toEqual([
            ['alchemist:ship', 'Mandate 6, Alchemist → ship · 1 left'],
            ['alchemist:submersible', `Mandate 6, Alchemist → submersible · ${submersibles} left`]
        ])
        await pressMat(session, halves[1].press)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.PlayMandate,
            writId: 'writ.mandate.6',
            rewardGuild: 'alchemist',
            vessel: 'submersible'
        })
    })

    const [HalfA, HalfB] = ['writ.mandate.5.alt.1', 'writ.mandate.5.alt.2'] as const

    it('R-4.4-H1 one half short of a wood: the tiles glow at once, and a tile’s press picks that half and sends it', async () => {
        const table = await atWill((state, seat) => {
            holdWrit(state, seat, Mandate5)
            holdFood(state, seat, 1)
            giveTile(state, seat)
            giveTile(state, seat)
        })
        const { session } = table
        const tiles = session.gameState.getPlayerState(table.seat).regionTiles
        expect(tilesGlowing(session)).toEqual([])
        await raiseWrit(session, Mandate5)
        expect(tilesGlowing(session)).toEqual(tiles)
        expect(halfOf(session, HalfA)).toMatchObject({
            costs: [{ kind: 'good', good: 'food', count: 1 }]
        })
        const short = halfOf(session, HalfB)
        expect(short.press).toBeDefined()
        expect(short.picked).toBe(false)
        expect(short.awaited).toBe(true)
        expect(short.costs).toEqual([
            { kind: 'good', good: 'wood', count: 1, short: true },
            { kind: 'good', good: 'food', count: 1 }
        ])

        await pressTile(session, tiles[1])
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.PlayMandate,
            writId: Mandate5,
            alternative: HalfB,
            wildTiles: [{ tileId: tiles[1], good: 'wood' }]
        })
    })

    it('R-4.4-H1 the short half pressed is picked and sends nothing; pressed again it is let go', async () => {
        const table = await atWill((state, seat) => {
            holdWrit(state, seat, Mandate5)
            holdFood(state, seat, 1)
            giveTile(state, seat)
        })
        const { session } = table
        const count = table.host.actions.length
        await raiseWrit(session, Mandate5)
        await pressMat(session, halfOf(session, HalfB).press)
        expect(halfOf(session, HalfB).picked).toBe(true)
        expect(tilesGlowing(session)).toHaveLength(1)
        await pressMat(session, halfOf(session, HalfB).press)
        expect(halfOf(session, HalfB).picked).toBe(false)
        expect(table.host.actions).toHaveLength(count)
    })

    it('R-4.4-H1 both halves short: nothing glows until one is pressed; two goods take two tiles, each the next good owed', async () => {
        const table = await atWill((state, seat) => {
            holdWrit(state, seat, Mandate5)
            giveTile(state, seat)
            giveTile(state, seat)
        })
        const { session } = table
        const count = table.host.actions.length
        const [first, second] = session.gameState.getPlayerState(table.seat).regionTiles
        await raiseWrit(session, Mandate5)
        expect(tilesGlowing(session)).toEqual([])
        await pressMat(session, halfOf(session, HalfB).press)
        expect(tilesGlowing(session)).toEqual([first, second])

        await pressTile(session, second)
        expect(tilesGlowing(session)).toEqual([first])
        expect(
            halfOf(session, HalfB).costs.map((piece) => 'short' in piece && piece.short === true)
        ).toEqual([false, true])
        expect(table.host.actions).toHaveLength(count)

        await undo(session)
        expect(tilesGlowing(session)).toEqual([first, second])
        expect(halfOf(session, HalfB).picked).toBe(true)

        await pressTile(session, second)
        await pressTile(session, first)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.PlayMandate,
            alternative: HalfB,
            wildTiles: [
                { tileId: second, good: 'wood' },
                { tileId: first, good: 'food' }
            ]
        })
    })

    it('R-4.4-H1 a half no tile can pay is dark: with one tile for two goods, or the haversack out of the good', async () => {
        const table = await atWill((state, seat) => {
            holdWrit(state, seat, Mandate5)
            giveTile(state, seat)
        })
        await raiseWrit(table.session, Mandate5)
        expect(halfOf(table.session, HalfA).press).toBeDefined()
        expect(halfOf(table.session, HalfB).press).toBeUndefined()
        expect(tilesGlowing(table.session)).toHaveLength(1)

        const out = await atWill((state, seat) => {
            holdWrit(state, seat, Mandate5)
            holdFood(state, seat, 1)
            giveTile(state, seat)
            state.supply.haversack.wood = 0
        })
        const raised = await raiseWrit(out.session, Mandate5)
        const wants = halfOf(out.session, HalfB)
        expect(wants.press).toBeUndefined()
        expect(wants.costs[0]).toMatchObject({ good: 'wood', short: true })
        expect(tilesGlowing(out.session)).toEqual([])
        expect(raised.under).toBeDefined()
    })

    /** R-4.4.2 Mandate 2: a food for a flying machine, a wood for a ship, both from the supply. */
    const Mandate2 = 'writ.mandate.2'
    const [ForFood, ForWood] = ['writ.mandate.2.alt.1', 'writ.mandate.2.alt.2'] as const

    function shipsOut(state: HydratedFeudumGameState, seat: string) {
        state.getPlayerState(seat).vessels.ship += state.supply.vessels.ship
        state.supply.vessels.ship = 0
    }

    it('R-4.4-H1 a half short of a wood whose ship the supply is out of is not offered, and no tile glows for it', async () => {
        const table = await atWill((state, seat) => {
            holdWrit(state, seat, Mandate2)
            holdFood(state, seat, 1)
            giveTile(state, seat)
            shipsOut(state, seat)
        })
        const { session } = table
        const count = table.host.actions.length
        await raiseWrit(session, Mandate2)
        expect(matOf(session).raised?.halves.map(({ key }) => key)).toEqual([ForFood])
        expect(tilesGlowing(session)).toEqual([])
        expect(halfOf(session, ForFood).awaited).toBeUndefined()
        expect(table.host.actions).toHaveLength(count)
    })

    it('R-4.4-H1 with the ships out and no food either, the tile glows for the flying machine alone, and its press sends that half', async () => {
        const table = await atWill((state, seat) => {
            holdWrit(state, seat, Mandate2)
            giveTile(state, seat)
            shipsOut(state, seat)
        })
        const { session } = table
        const [tile] = session.gameState.getPlayerState(table.seat).regionTiles
        await raiseWrit(session, Mandate2)
        expect(halfOf(session, ForFood).awaited).toBe(true)
        expect(tilesGlowing(session)).toEqual([tile])
        await pressTile(session, tile)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.PlayMandate,
            alternative: ForFood,
            wildTiles: [{ tileId: tile, good: 'food' }]
        })
    })

    it('R-4.4-H1 with only the wood missing the half is lit, and its tile sends it', async () => {
        const table = await atWill((state, seat) => {
            holdWrit(state, seat, Mandate2)
            holdFood(state, seat, 1)
            giveTile(state, seat)
        })
        const { session } = table
        const [tile] = session.gameState.getPlayerState(table.seat).regionTiles
        await raiseWrit(session, Mandate2)
        expect(halfOf(session, ForWood).press).toBeDefined()
        expect(tilesGlowing(session)).toEqual([tile])
        await pressTile(session, tile)
        expect(lastByUser(table)).toMatchObject({ alternative: ForWood })
    })

    it('R-4.4.2 a mandate paid by stars alone, with too few, offers nothing and asks for no tile', async () => {
        const { session } = await atWill((state, seat) => {
            holdWrit(state, seat, 'writ.mandate.6')
            giveTile(state, seat)
        })
        const raised = await raiseWrit(session, 'writ.mandate.6')
        expect(raised.halves).toEqual([])
        expect(tilesGlowing(session)).toEqual([])
    })
})

describe('R-4.4.3 no seal during play, and R-4.4.4 DiscardWrit', () => {
    it('S51 R-4.4.3 a charter held with a seal rises with only its discard: it is sealed at game end', async () => {
        const { session } = await atWill((state, seat) => {
            holdWrit(state, seat, Charter)
            giveSeal(state, seat)
        })
        const raised = await raiseWrit(session, Charter)
        expect(raised.halves).toEqual([])
        expect(raised.under).toBeDefined()
    })

    it('R-4.4.4 the under-the-deck chip sends DiscardWrit', async () => {
        const table = await atWill((state, seat) => {
            holdWrit(state, seat, Mandate5)
        })
        const { session } = table
        await underTheDeck(session, Mandate5)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.DiscardWrit,
            writId: Mandate5,
            outOfTurn: true,
            sequenced: true
        })
    })
})

describe('R-4.4-H5 a writ discarded at any time', () => {
    it('R-4.4-H5 a seat off its turn holding a writ has it on its mat; its chip sends DiscardWrit', async () => {
        const table = await seatedAtCards(['tax', 'move', 'guild'], (state, { other }) => {
            holdWrit(state, other, Mandate5)
        })
        host = table.host
        const other = await table.host.openSeat(table.other)
        await settled(other)
        expect(other.bandWaiting).toEqual([table.seat])
        expect(rowLabels(other.actionPanel, 'at-will')).toEqual([])
        const raised = await raiseWrit(other, Mandate5)
        expect(raised.halves.filter(({ press }) => press)).toEqual([])
        await pressMat(other, raised.under)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.DiscardWrit,
            playerId: table.other,
            writId: Mandate5,
            outOfTurn: true,
            sequenced: true
        })
        expect(other.gameState.getPlayerState(table.other).writs).toEqual([])
        expect(cardTurnSeat(other.gameState)).toBe(table.seat)
    })

    it('R-3.1, R-4.4-H5 a seat that has finalised its hand keeps the row; the top bar waits on the rest', async () => {
        const table = new FeudumHost(3)
        host = table
        await table.playStartingGoods()
        await table.playStartingPawns()
        const [first, second, third] = table.order
        table.edit((state) => holdWrit(state, first, Mandate5))
        await table.send(first, {
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards: ['move', 'tax', 'guild', 'explore']
        })
        const session = await table.openSeat(first)
        await settled(session)
        expect(session.gameState.machineState).toBe(MachineState.SelectingHands)
        expect(session.handPanel?.waitingOn).toEqual([second, third])
        expect(writOf(session, Mandate5).press).toBeDefined()
    })

    it('R-4.4-H5 a seat over the limit is asked alone: another seat holding a writ keeps its row', async () => {
        const table = await seatedAtCards(['tax', 'move'], (state, { seat, other }) => {
            holdFood(state, seat, 1)
            for (const writId of [
                'writ.mandate.2',
                'writ.mandate.4',
                'writ.mandate.7',
                'writ.mandate.8'
            ] as const) {
                holdWrit(state, seat, writId)
            }
            holdWrit(state, other, Mandate5)
        })
        host = table.host
        const { session } = table
        await pressCard(session, 'tax')
        await session.forfeitTurnCard()
        await settled(session)
        expect(session.gameState.machineState).toBe(MachineState.DiscardingWrits)
        const other = await table.host.openSeat(table.other)
        await settled(other)
        expect(other.writsOverLimit).toBeUndefined()
        expect(writOf(other, Mandate5).press).toBeDefined()
        expect(writOf(other, Mandate5).discard).toBeUndefined()
        expect(session.mat?.writs.filter(({ discard }) => discard)).toHaveLength(4)
    })

    async function sharedScreen(options?: { readonly developerHarness: true }) {
        const table = await seatedAtCards(['tax', 'move', 'guild'], (state, { seat, other }) => {
            holdWrit(state, seat, 'writ.mandate.4')
            holdWrit(state, other, Mandate5)
            holdWrit(state, other, 'writ.mandate.8')
        })
        host = table.host
        const screen = await table.host.openHotseat(options)
        return { table, screen, press: () => pressDraft(screen, screen.writsPressOf(table.other)) }
    }

    const lastSent = (session: FeudumGameSession) =>
        session.actions.findLast(({ source }) => source === ActionSource.User)

    it('R-4.4-H5 on a shared screen the writs in another seat’s panel open and close at a press; no other screen has one', async () => {
        const { table, screen, press } = await sharedScreen()
        expect(table.session.writsPressOf(table.other)).toBeUndefined()
        expect(screen.myPlayerId).toBe(table.seat)
        expect(screen.writsPressOf(table.seat)).toBeUndefined()
        expect(screen.writsPressOf(table.other)?.open).toBe(false)
        expect(screen.theirWrits).toBeUndefined()
        await press()
        expect(screen.writsPressOf(table.other)?.open).toBe(true)
        expect(screen.theirWrits).toMatchObject({
            playerId: table.other,
            whose: screen.getPlayerName(table.other),
            writs: [{ writId: Mandate5 }, { writId: 'writ.mandate.8' }]
        })
        expect(screen.theirWrits?.writs.every(({ press: raises }) => raises === undefined)).toBe(
            true
        )
        expect(screen.mapVeiled).toBe(false)
        await press()
        expect(screen.theirWrits).toBeUndefined()
    })

    it.each([undefined, { developerHarness: true }] as const)(
        'R-4.4-H5 a tab there sends as that seat; the rest stay open, and close with the last (%j)',
        async (options) => {
            const { table, screen, press } = await sharedScreen(options)
            await press()
            const discard = async (at: number) => {
                await pressDraft(screen, { press: screen.theirWrits?.writs[at].discard })
                await settled(screen)
            }
            await discard(0)
            expect(lastSent(screen)).toMatchObject({
                type: ActionType.DiscardWrit,
                playerId: table.other,
                writId: Mandate5,
                outOfTurn: true,
                sequenced: true
            })
            expect(cardTurnSeat(screen.gameState)).toBe(table.seat)
            expect(screen.theirWrits?.writs.map(({ writId }) => writId)).toEqual(['writ.mandate.8'])
            expect(screen.offTurnDiscard.value('writ')).toBeUndefined()
            await discard(0)
            expect(screen.gameState.getPlayerState(table.other).writs).toEqual([])
            expect(screen.theirWrits).toBeUndefined()
            expect(screen.writsPressOf(table.other)).toBeUndefined()
        }
    )

    it('R-4.4-H5 they stay open through the seat’s own sends, and close as its turn passes, for good', async () => {
        const { table, screen, press } = await sharedScreen()
        await press()
        await underTheDeck(screen, 'writ.mandate.4')
        expect(lastSent(screen)).toMatchObject({
            playerId: table.seat,
            writId: 'writ.mandate.4'
        })
        expect(screen.theirWrits).toBeDefined()
        await pressCard(screen, 'tax')
        await screen.forfeitTurnCard()
        await settled(screen)
        expect(screen.myPlayerId).not.toBe(table.seat)
        expect(screen.theirWrits).toBeUndefined()
        expect(screen.offTurnDiscard.value('seat')).toBeUndefined()
        await screen.undo()
        await settled(screen)
        expect(screen.myPlayerId).toBe(table.seat)
        expect(screen.theirWrits).toBeUndefined()
    })

    it('R-4.4-H5 a discard that could not be sent leaves nothing the next press would send', async () => {
        const { table, screen, press } = await sharedScreen()
        await press()
        vi.spyOn(screen, 'applyAction').mockRejectedValueOnce(new Error('Not sent'))
        await expect(
            screen.pressDraftChoice({ press: screen.theirWrits?.writs[0].discard })
        ).rejects.toThrow('Not sent')
        expect(screen.offTurnDiscard.value('writ')).toBeUndefined()
        expect(screen.theirWrits?.writs).toHaveLength(2)
        await raiseWrit(screen, 'writ.mandate.4')
        expect(screen.gameState.getPlayerState(table.other).writCount).toBe(2)
        expect(lastSent(screen)?.type).not.toBe(ActionType.DiscardWrit)
    })
})

describe('R-4.3.3 SpendRegionTile', () => {
    const otherThan = (state: HydratedFeudumGameState, seat: string) => {
        const other = state.players.find(({ playerId }) => playerId !== seat)
        assertExists(other, 'Another seat plays')
        return other.playerId
    }
    const twoTiles: Arrange = (state, seat) => {
        giveTile(state, seat)
        giveTile(state, seat)
    }

    it("A tile pressed on the plate opens the goods with the haversack's counts; a good press sends", async () => {
        const table = await atWill(twoTiles)
        const { session } = table
        const tiles = plateCells(session, 'tile')
        expect(tiles).toHaveLength(2)
        const [first] = tiles
        assertExists(first, 'R-4.3.3 A held tile is offered')
        expect(first.kind === 'tile' && first.choice?.label).toBe(
            first.kind === 'tile' ? `Spend ${tileName(first.tileId)}` : ''
        )
        await pressPlate(session, 'tile')
        const goods = session.ownPlate?.goods
        const haversack = session.gameState.supply.haversack
        // R-4.3.3
        expect(goods?.map(({ label }) => label)).toEqual([
            `saltpeter ${haversack.saltpeter}`,
            `sulfur ${haversack.sulfur}`,
            'Into the barrel',
            `iron ${haversack.iron}`,
            `wood ${haversack.wood}`,
            `food ${haversack.food}`
        ])
        expect(blocksOf(session.actionPanel, 'rows')).toEqual([])
        await pressDraft(
            session,
            goods?.find(({ label }) => label.startsWith('food'))
        )
        await settled(session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.SpendRegionTile,
            good: 'food'
        })
    })

    it('R-4.10.2 "Into the barrel" sends the sulfur there', async () => {
        const table = await atWill(twoTiles)
        const { session } = table
        await pressPlate(session, 'tile', 1)
        await pressDraft(
            session,
            session.ownPlate?.goods?.find(({ label }) => label === 'Into the barrel')
        )
        await settled(session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.SpendRegionTile,
            good: 'sulfur',
            sulfurToBarrel: true
        })
    })

    it('R-4.10-H1 a full barrel offers no "Into the barrel"', async () => {
        const { session } = await atWill((state, seat) => {
            twoTiles(state, seat)
            fillBarrel(state, seat, 3)
        })
        await pressPlate(session, 'tile')
        expect(session.ownPlate?.goods?.map(({ label }) => label)).not.toContain('Into the barrel')
    })

    it('R-4.3.3 a good the haversack has none of is not offered', async () => {
        const { session } = await atWill((state, seat) => {
            twoTiles(state, seat)
            takeEvery(state, 'iron', otherThan(state, seat))
        })
        await pressPlate(session, 'tile')
        expect(session.ownPlate?.goods?.map(({ good, intoBarrel }) => [good, intoBarrel])).toEqual([
            ['saltpeter', undefined],
            ['sulfur', undefined],
            ['sulfur', true],
            ['wood', undefined],
            ['food', undefined]
        ])
    })

    it('Contract, The own plate: a vessel pressed puts the goods away, and a tile the pawns', async () => {
        const { session } = await atWill((state, seat) => {
            twoTiles(state, seat)
            giveVessel(state, seat, 'ship')
        })
        await pressPlate(session, 'tile')
        await pressPlate(session, 'vessel')
        expect(session.ownPlate?.goods).toBeUndefined()
        expect(session.atWill.pick?.targets).not.toEqual([])
        await pressPlate(session, 'tile')
        expect(session.ownPlate?.goods).toBeDefined()
        expect(session.atWill.pick).toBeUndefined()
    })

    it('A lone tile is pressed on the plate like any other: no auto stage, and no primary', async () => {
        const table = await atWill((state, seat) => {
            giveTile(state, seat)
        })
        const { session } = table
        expect(session.atWill.value('tile')).toBeUndefined()
        await pressPlate(session, 'tile')
        expect(session.atWill.entry('tile')?.source).toBe('manual')
        expect(session.atWillPanel?.primary).toBeUndefined()
        await session.undo()
        expect(session.atWill.value('tile')).toBeUndefined()
        expect(session.ownPlate?.goods).toBeUndefined()
    })
})

describe('R-4.2.2 PlaceVessel', () => {
    const vessels: Arrange = (state, seat) => {
        const player = state.getPlayerState(seat)
        state.supply.vessels.ship -= 1
        state.supply.vessels['flying-machine'] -= 1
        player.vessels.ship = 1
        player.vessels['flying-machine'] = 1
    }

    it('A vessel press lights the pawns on the board; a pawn press sends', async () => {
        const table = await atWill(vessels)
        const { session, seat } = table
        // R-4.2.2
        expect(plateCells(session, 'vessel').map((cell) => cell.choice?.label)).toEqual([
            'Place ship',
            'Place flying machine'
        ])
        await pressPlate(session, 'vessel')
        const pawn = session.gameState.getPlayerState(seat).pawns.find((row) => row.spaceId)
        assertExists(pawn, 'A pawn stands on the board')
        const target = pawnTarget(seat, pawn.n)
        expect(roleOf(session.boardOffer, target)).toBe('lit')
        await session.pressTurnTarget(target)
        await settled(session)
        expect(lastByUser(table)).toMatchObject({ type: ActionType.PlaceVessel, pawn: pawn.n })
    })

    it('R-4.2-H4 a pawn already on a vessel is lit too, and its press sends the swap', async () => {
        const table = await atWill((state, seat) => {
            vessels(state, seat)
            state.supply.vessels.submersible -= 1
            const [pawn] = state.getPlayerState(seat).pawns.filter((row) => row.spaceId)
            pawn.vessel = 'submersible'
        })
        const { session, seat } = table
        const pawns = session.gameState.getPlayerState(seat).pawns.filter((row) => row.spaceId)
        const [onVessel] = pawns
        expect(onVessel.vessel).toBe('submersible')
        await pressPlate(session, 'vessel')
        for (const { n } of pawns) {
            expect(roleOf(session.boardOffer, pawnTarget(seat, n))).toBe('lit')
        }
        await session.pressTurnTarget(pawnTarget(seat, onVessel.n))
        await settled(session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.PlaceVessel,
            vesselType: 'ship',
            pawn: onVessel.n,
            metadata: { left: 'submersible' }
        })
        expect(session.gameState.getPlayerState(seat).pawns[onVessel.n - 1].vessel).toBe('ship')
    })

    it("R-4.2.2 outside the seat's own turn its vessels take no press on the plate", async () => {
        const table = await atNourishing((state, { seat }) => {
            vessels(state, seat)
            holdFood(state, seat, 0)
            giveTile(state, seat)
        })
        host = table.host
        const shown = plateCells(table.session, 'vessel')
        expect(shown).toHaveLength(2)
        expect(shown.every(({ choice }) => choice === undefined)).toBe(true)
    })
})

describe('R-3.14.2 ReclaimImmunitySeal', () => {
    async function sealed() {
        let spaceId: SpaceId = 'space.desert.1'
        const table = await seatedAtCards(['tax', 'move'], (state, { seat, other }) => {
            spaceId = emptySpace(state, 'outpost')
            placeMarker(state, other, spaceId)
            placeMarker(state, seat, spaceId)
            sealMarker(state, spaceId, 'serf')
            state.recomputeRanks()
        })
        host = table.host
        return { ...table, spaceId, seal: sealTarget(spaceId, 'serf') }
    }

    const sentSince = (table: { readonly host: FeudumHost }, at: number) =>
        table.host.actions.slice(at).filter(({ source }) => source === ActionSource.User)

    it('S39 in its own turn the seat\u2019s seal is lit on the board; the row has no Immunity chip, and nothing dims', async () => {
        const { session, seal } = await sealed()
        expect(roleOf(session.boardOffer, seal)).toBe('lit')
        expect(session.boardOffer.dimsRest).toBe(false)
        expect(chipOf(session.boardOffer, seal)).toBeUndefined()
        expect(declinesOf(session.boardOffer, seal)).toBe(false)
        expect(session.atWillPanel).toBeUndefined()
    })

    it('S39 one press on the seal sends ReclaimImmunitySeal, once, and the seal goes home', async () => {
        const table = await sealed()
        const { session, seal, spaceId, seat } = table
        const at = table.host.actions.length
        await session.pressTurnTarget(seal)
        await settled(session)
        expect(sentSince(table, at)).toMatchObject([
            { type: ActionType.ReclaimImmunitySeal, playerId: seat, spaceId, role: 'serf' }
        ])
        expect(session.gameState.spaces[spaceId].serf?.immune).toBeFalsy()
        expect(session.boardOffer.targets.has(seal)).toBe(false)
    })

    it('R-X.2 Undo puts the seal back under the marker, lit again', async () => {
        const table = await sealed()
        const { session, seal, spaceId } = table
        await session.pressTurnTarget(seal)
        await settled(session)
        await session.undo()
        await settled(session)
        expect(session.gameState.spaces[spaceId].serf?.immune).toBe(true)
        expect(roleOf(session.boardOffer, seal)).toBe('lit')
    })

    it('S39 during a card pick the seal stays lit under the dim, and its press still sends', async () => {
        const table = await sealed()
        const { session, seal, seat, spaceId } = table
        session.pressTurnCard('move')
        flushSync()
        expect(session.boardOffer.dimsRest).toBe(true)
        expect(roleOf(session.boardOffer, markerTarget(spaceId, seat, 'serf'))).toBe('dimmed')
        expect(roleOf(session.boardOffer, seal)).toBe('lit')
        const at = table.host.actions.length
        await session.pressTurnTarget(seal)
        await settled(session)
        expect(sentSince(table, at)).toMatchObject([{ type: ActionType.ReclaimImmunitySeal }])
    })

    it('R-X.1 another seat sees no lit seal and nothing to press', async () => {
        const table = await sealed()
        const other = await table.host.openSeat(table.other)
        await settled(other)
        expect(other.boardOffer.targets.has(table.seal)).toBe(false)
        const at = table.host.actions.length
        await other.pressTurnTarget(table.seal)
        expect(table.host.actions).toHaveLength(at)
    })

    const sealAShared = (state: HydratedFeudumGameState, seat: string, other: string): SpaceId => {
        const space = emptySpace(state, 'outpost')
        placeMarker(state, other, space)
        placeMarker(state, seat, space)
        sealMarker(state, space, 'serf')
        state.recomputeRanks()
        return space
    }

    it('R-4.10 while seats feed the seal is lit on the map and its press sends ReclaimImmunitySeal; no Immunity chip', async () => {
        let spaceId: SpaceId = 'space.desert.1'
        const table = await atNourishing((state, { seat, other }) => {
            spaceId = sealAShared(state, seat, other)
            holdFood(state, seat, 0)
            giveTile(state, seat)
        })
        host = table.host
        const { session, seat } = table
        expect(
            session.actionPanel.blocks.some((block) => 'name' in block && block.name === 'at-will')
        ).toBe(false)
        const seal = sealTarget(spaceId, 'serf')
        expect(roleOf(session.boardOffer, seal)).toBe('lit')
        await session.pressTurnTarget(seal)
        await settled(session)
        expect(allSentBy(table)).toEqual([
            expect.objectContaining({
                type: ActionType.ReclaimImmunitySeal,
                playerId: seat,
                spaceId,
                role: 'serf'
            })
        ])
        expect(session.gameState.machineState).toBe(MachineState.Nourishing)
    })

    it('R-3.1-H1 while hands are chosen the seal is lit on the map and its press sends ReclaimImmunitySeal', async () => {
        const turn = await atPlayingCards(['tax', 'move'])
        host = turn.host
        let spaceId: SpaceId = 'space.desert.1'
        turn.host.edit((state) => {
            spaceId = sealAShared(state, turn.seat, turn.other)
            state.machineState = MachineState.SelectingHands
            state.flow.turn = undefined
            state.flow.selection = { finalised: [] }
            state.activePlayerIds = [...turn.host.order]
            for (const playerId of turn.host.order) {
                const player = state.getPlayerState(playerId)
                player.played = []
                player.pouch = undefined
            }
        })
        const session = await turn.host.openSeat(turn.seat)
        await settled(session)
        const seal = sealTarget(spaceId, 'serf')
        expect(roleOf(session.boardOffer, seal)).toBe('lit')
        session.toggleHandCard('tax')
        flushSync()
        await session.pressTurnTarget(seal)
        await settled(session)
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({
                type: ActionType.ReclaimImmunitySeal,
                playerId: turn.seat,
                spaceId,
                role: 'serf'
            })
        ])
        expect(session.gameState.machineState).toBe(MachineState.SelectingHands)
        expect(session.handPanel?.drafting?.picked.includes('tax')).toBe(true)
    })
})

describe('R-4.4-H1 The other windows', () => {
    it('R-3.1-H1 a seat yet to finalise has its mat, and its hand draft outlives its own at-will Action', async () => {
        const turn = await atPlayingCards(['tax', 'move'])
        host = turn.host
        turn.host.edit((state) => {
            state.machineState = MachineState.SelectingHands
            state.flow.turn = undefined
            state.flow.selection = { finalised: [] }
            state.activePlayerIds = [...turn.host.order]
            for (const playerId of turn.host.order) {
                const player = state.getPlayerState(playerId)
                player.played = []
                player.pouch = undefined
            }
            holdWrit(state, turn.seat, Mandate5)
        })
        const session = await turn.host.openSeat(turn.seat)
        session.toggleHandCard('tax')
        flushSync()
        expect(session.handPanel?.drafting?.picked.includes('tax')).toBe(true)
        await raiseWrit(session, Mandate5)
        await session.undo()
        expect(matOf(session).raised).toBeUndefined()
        expect(session.handPanel?.drafting?.picked.includes('tax')).toBe(true)
        await underTheDeck(session, Mandate5)
        expect(
            turn.host.actions.findLast(({ source }) => source === ActionSource.User)
        ).toMatchObject({ type: ActionType.DiscardWrit })
        expect(session.handPanel?.drafting?.picked.includes('tax')).toBe(true)
    })

    it('R-4.4-H1 part-way through its own card the turn seat has its mat live; a mandate leaves the follow-up asked', async () => {
        const turn = await atPlayingCards(['tax', 'move'])
        host = turn.host
        turn.host.edit((state) => {
            returnGoods(state, turn.seat)
            holdWrit(state, turn.seat, Mandate5)
            holdFood(state, turn.seat, 1)
            // R-3.7.5 The first placement: a later step is taken unasked (R-3.7-H1).
            state.flow.turn?.followUps.push({ kind: 'voyage' })
            state.machineState = MachineState.PlacingDisc
            state.activePlayerIds = [turn.seat]
        })
        const session = await turn.host.openSeat(turn.seat)
        expect(session.discPanel).toBeDefined()
        expect(writOf(session, Mandate5).press).toBeDefined()
        await playHalf(session, Mandate5, 'writ.mandate.5.alt.1')
        expect(lastByUser(turn)).toMatchObject({ type: ActionType.PlayMandate })
        expect(session.gameState.machineState).toBe(MachineState.PlacingDisc)
        expect(session.discPanel).toBeDefined()
    })

    it('R-4.4-H1 a seat asked for Royal Immunity has its mat beside its answer, its mandates lit', async () => {
        const turn = await atPlayingCards(['tax', 'move'])
        host = turn.host
        const { other } = turn
        turn.host.edit((state) => {
            returnGoods(state, other)
            holdWrit(state, other, Mandate5)
            holdFood(state, other, 2)
            giveTile(state, other)
            state.flow.starve = { targetPlayerId: other, spaceId: 'space.desert.3', role: 'serf' }
            state.machineState = MachineState.AwaitingImmunity
            state.activePlayerIds = [other]
        })
        const session = await turn.host.openSeat(other)
        expect(session.boardAnswer?.kind).toBe('starve')
        expect(writOf(session, Mandate5).press).toBeDefined()
        await playHalf(session, Mandate5, 'writ.mandate.5.alt.1')
        expect(lastByUser(turn)).toMatchObject({ type: ActionType.PlayMandate })
        expect(session.gameState.machineState).toBe(MachineState.AwaitingImmunity)
        expect(session.boardAnswer?.kind).toBe('starve')
    })

    it('R-4.10 a seat nourishing spends a tile from the plate; Undo lets it go before touching the feeding', async () => {
        const table = await atNourishing((state, { seat }) => {
            holdFood(state, seat, 0)
            giveTile(state, seat)
        })
        host = table.host
        const { session, seat } = table
        await pressTile(session, session.gameState.getPlayerState(seat).regionTiles[0])
        expect(session.ownPlate?.goods?.length).toBeGreaterThan(1)
        await session.undo()
        expect(session.ownPlate?.goods).toBeUndefined()
        expect(session.atWill.value('tile')).toBeUndefined()
        expect(session.nourishPanel?.pawns.every(({ answer }) => !answer)).toBe(true)
    })
})

describe('The five minimum tests', () => {
    const tiles: Arrange = (state, seat) => {
        giveTile(state, seat)
        giveTile(state, seat)
        holdFood(state, seat, 1)
        holdWrit(state, seat, Mandate5)
    }

    it('1 a writ raised clears everything under it, the picked tile too', async () => {
        const { session } = await atWill(tiles)
        await pressPlate(session, 'tile')
        expect(session.atWill.value('tile')).toBeDefined()
        await raiseWrit(session, Mandate5)
        expect(session.atWill.value('writ')).toBe(Mandate5)
        expect(session.atWill.value('tile')).toBeUndefined()
        expect(plateCells(session, 'tile').every(({ choice }) => choice === undefined)).toBe(true)
    })

    it('2 Undo pops the highest manual stage and undoes no action', async () => {
        const table = await atWill(tiles)
        const { session } = table
        const count = table.host.actions.length
        await pressPlate(session, 'tile')
        await session.undo()
        expect(session.atWill.value('tile')).toBeUndefined()
        expect(table.host.actions).toHaveLength(count)
    })

    it('3 with no manual stage, Undo goes on to the action', async () => {
        const table = await atWill(tiles)
        const { session } = table
        expect(session.atWill.hasManual).toBe(false)
        expect(session.atWill.localSelection.undo()).toBe(false)
        await pressPlate(session, 'tile')
        await pressDraft(
            session,
            session.ownPlate?.goods?.find(({ label }) => label.startsWith('wood'))
        )
        await settled(session)
        expect(lastByUser(table)?.type).toBe(ActionType.SpendRegionTile)
        expect(session.atWill.hasManual).toBe(false)
        await session.undo()
        await settled(session)
        expect(lastByUser(table)?.type).not.toBe(ActionType.SpendRegionTile)
    })

    it('4 a stage out of the order throws', () => {
        const draft = new StagedDraft<AtWillValues>(
            AtWillStageOrder.filter((stage) => stage !== 'tile')
        )
        expect(() => {
            draft.set('tile', 'tile.sea.i')
        }).toThrow(/does not exist in stage order/)
    })

    it("5 another tile pressed takes the first one's place and clears the good; pressed again it goes", async () => {
        const { session } = await atWill(tiles)
        await pressPlate(session, 'tile')
        await pressPlate(session, 'tile', 1)
        expect(plateCells(session, 'tile').map(({ choice }) => choice?.picked)).toEqual([
            false,
            true
        ])
        expect(session.atWill.value('good')).toBeUndefined()
        await pressPlate(session, 'tile', 1)
        expect(session.atWill.value('tile')).toBeUndefined()
    })

    it("8 ended by the seat's own Action; kept for the hand alone", async () => {
        const { session } = await atWill(tiles)
        await playHalf(session, Mandate5, 'writ.mandate.5.alt.1')
        expect(session.atWill.selection).toEqual({})
    })
})
