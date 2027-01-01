import { addPawn, buildFeudum, giveTile, giveVessel, holdWrit } from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { ActionSource, assertExists } from '@tabletop/common'
import {
    ActionType,
    HydratedFeudumGameState,
    chooseFavoursOffer,
    keepWritsOffer,
    Mandates,
    MachineState,
    nourishGroup,
    placeMarker,
    playMandateOffers,
    type ActionCardKind,
    type SpaceId,
    type WritId,
    WineBarrelCapacity
} from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    atCollecting,
    atNourishing,
    atNourishingTogether,
    fillBarrel,
    holdFood,
    seatedAtCards,
    foodAloneLeft,
    threePawns,
    type SeatTable,
    atScarceNourishing
} from '$lib/testing/followUpTable.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { emptySpace, giveGood, returnGoods } from '$lib/testing/turnTable.js'
import { markerTarget, pawnTarget, roleOf, spaceTarget } from './boardOffer.js'
import { CommitAttackStageOrder, type CommitAttackValues } from './commitAttackDraft.svelte.js'
import { AnswerStarveStageOrder, type AnswerStarveValues } from './answerStarveDraft.svelte.js'
import { FavoursStageOrder, type FavoursValues } from './favoursDraft.svelte.js'
import { KeepWritsStageOrder, type KeepWritsValues } from './keepWritsDraft.svelte.js'
import type { CollectStep } from './landscapesDraft.svelte.js'
import type { Feed, FeedStep } from './nourishDraft.svelte.js'
import type { FeudumGameSession } from './session.svelte.js'
import { StagedDraft } from './stagedDraft.svelte.js'
import { StepsStageOrder, type StepsValues } from './stepsDraft.svelte.js'
import { tileName } from './tileName.js'
import { spaceLabel, type PanelChoice } from './cardFlows.js'
import {
    lastByUser,
    plateCells,
    pressDraft,
    pressPlate,
    pressTile,
    rowLabelled,
    tilePays,
    tilesGlowing,
    tilesOf,
    undo
} from '$lib/testing/sessionSteps.js'
import { halfOf, pressMat, raiseWrit } from '$lib/testing/matSteps.js'
import { linesOf, primaryLabels } from '$lib/testing/actionPanelView.js'

const OutOfOrder = /does not exist in stage order/

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

function hold<T extends SeatTable>(table: T): T {
    host = table.host
    return table
}

function holdNextSend(session: FeudumGameSession): () => void {
    const send = session.applyAction.bind(session)
    let lands = () => {}
    const held = new Promise<void>((resolve) => (lands = resolve))
    vi.spyOn(session, 'applyAction').mockImplementationOnce(async (action) => {
        await held
        await send(action)
    })
    return lands
}

/** R-3.10.1 */
async function explored(arrange?: (state: HydratedFeudumGameState, seat: string) => void) {
    const table = hold(
        await seatedAtCards(['explore', 'tax'] satisfies ActionCardKind[], (state, { seat }) => {
            placeMarker(state, seat, emptySpace(state, 'outpost'))
            buildFeudum(state, seat, emptySpace(state, 'farm'))
            state.recomputeRanks()
            returnGoods(state, seat)
            arrange?.(state, seat)
        })
    )
    table.session.pressTurnCard('explore')
    flushSync()
    await table.session.sendTurnCard()
    await settled(table.session)
    expect(table.session.gameState.machineState).toBe(MachineState.KeepingWrits)
    return table
}

function fanWrit(session: FeudumGameSession, at: number): WritId {
    const writ = session.writFan?.writs[at]
    assertExists(writ, `The fan holds a writ ${at}`)
    return writ.writId
}

async function keepWrit(session: FeudumGameSession, at: number) {
    await session.pressWrit(fanWrit(session, at))
    flushSync()
    await settled(session)
}

describe('R-4.4.1 The keep', () => {
    it('S18 the fan, one pick, the chip, the keep, the note; others see backs and no Undo', async () => {
        const table = await explored((state, seat) => {
            giveGood(state, seat, 'iron')
        })
        const { session, seat, other } = table
        const watcher = await table.host.openSeat(other)
        await settled(watcher)
        expect(session.writFan?.writs).toHaveLength(3)
        expect(session.writFan?.shovels).toBeUndefined()
        expect(session.playedControls).toBeUndefined()
        expect(watcher.writFan).toBeUndefined()
        expect(watcher.watchingPanel?.waitingOn).toEqual([seat])
        expect(watcher.watchingPanel?.backs).toBe(3)
        expect(watcher.gameState.getPlayerState(seat).writsDrawn).toBeUndefined()
        expect(session.undoableAction).toBeUndefined()

        await keepWrit(session, 0)
        expect(session.writFan?.writs[0].picked).toBe(true)
        expect(session.writFan?.shovels).toMatchObject({
            label: 'Keep, then Shovels & Swords · 1 iron · draw 2 more'
        })
        expect(session.playedControls?.shovels).toBeDefined()
        expect(lastByUser(table)?.type).not.toBe(ActionType.KeepWrits)
        const offer = keepWritsOffer(session.gameState, seat)
        assertExists(offer, 'R-3.10.1 The seat is asked to keep')
        const [kept] = offer.drawn

        await session.declineShovels()
        await settled(session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.KeepWrits,
            keep: [kept]
        })
        expect(session.deckNote).toBe('you know 2 under the deck')
        await settled(watcher)
        expect(watcher.deckNote).toBeUndefined()
        expect(session.undoableAction?.type).not.toBe(ActionType.Explore)
    })

    it('S19 Shovels & Swords draws two more, and the second keep has no chip: its press sends', async () => {
        const table = await explored((state, seat) => {
            giveGood(state, seat, 'iron')
        })
        const { session } = table
        await keepWrit(session, 0)
        await session.pressShovels()
        await settled(session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.KeepWrits,
            shovelsAndSwords: true,
            revealsInfo: true
        })
        expect(session.gameState.machineState).toBe(MachineState.KeepingWrits)
        expect(session.writFan?.writs).toHaveLength(2)
        expect(session.writFan?.shovels).toBeUndefined()
        expect(session.playedControls).toBeUndefined()
        const second = fanWrit(session, 1)
        await keepWrit(session, 1)
        expect(lastByUser(table)).toMatchObject({ type: ActionType.KeepWrits, keep: [second] })
        expect(session.writFan).toBeUndefined()
    })

    it('R-4.4-H1 with no iron and one tile, the chip rings the iron, asks, and takes no tile by itself', async () => {
        const table = await explored((state, seat) => {
            giveTile(state, seat)
        })
        const { session } = table
        const [tileId] = session.gameState.getPlayerState(table.seat).regionTiles
        await keepWrit(session, 0)
        expect(session.writFan?.shovels).toEqual({
            label: 'Keep, then Shovels & Swords · 1 iron, short · draw 2 more',
            art: [{ kind: 'good', good: 'iron' }],
            short: true
        })
        expect(session.keepWrits.entry('cover')).toBeUndefined()
        expect(tilesGlowing(session)).toEqual([])
        const count = table.host.actions.length
        await session.pressShovels()
        await settled(session)
        expect(table.host.actions).toHaveLength(count)
        expect(tilesGlowing(session)).toEqual([tileId])
    })

    it('R-4.4-H1 with no iron and two tiles, the chip asks and the tiles glow; the tile pressed sends', async () => {
        const table = await explored((state, seat) => {
            giveTile(state, seat)
            giveTile(state, seat)
        })
        const { session } = table
        const tiles = [...session.gameState.getPlayerState(table.seat).regionTiles]
        await keepWrit(session, 0)
        const count = table.host.actions.length
        await session.pressShovels()
        flushSync()
        expect(table.host.actions).toHaveLength(count)
        expect(session.writFan?.shovels).toMatchObject({ short: true, asks: true })
        expect(session.boardPopup).toBeUndefined()
        expect(tilesGlowing(session)).toEqual(tiles)
        await pressTile(session, tiles[1])
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.KeepWrits,
            shovelsAndSwords: true,
            wildTiles: [{ tileId: tiles[1], good: 'iron' }]
        })
    })

    it('R-4.4-H1 the chip pressed again, or Undo, takes the ask back, the writ still kept', async () => {
        const { session } = await explored((state, seat) => {
            giveTile(state, seat)
        })
        await keepWrit(session, 0)
        await session.pressShovels()
        flushSync()
        await session.pressShovels()
        flushSync()
        expect(tilesGlowing(session)).toEqual([])
        await session.pressShovels()
        flushSync()
        await undo(session)
        expect(tilesGlowing(session)).toEqual([])
        expect(session.writFan?.shovels).toMatchObject({ short: true })
    })

    it('R-4.4.1 without iron or tile, no Shovels & Swords chip: the writ press sends', async () => {
        const table = await explored()
        const { session } = table
        expect(session.writFan?.shovels).toBeUndefined()
        await keepWrit(session, 0)
        expect(lastByUser(table)?.type).toBe(ActionType.KeepWrits)
    })

    it('R-4.4.1 reads only in KeepingWrits and only for the drawer; History View sees no fan', async () => {
        const table = await explored((state, seat) => {
            giveGood(state, seat, 'iron')
        })
        const { session, seat } = table
        await keepWrit(session, 0)
        await session.history.goToPreviousAction()
        await settled(session)
        expect(session.writFan).toBeUndefined()
        expect(session.watchingPanel).toBeUndefined()
        expect(session.keepWrits.selection).toEqual({})
        session.history.goToEnd()
        await settled(session)
        expect(keepWritsOffer(session.gameState, seat)).toBeDefined()
        expect(session.writFan).toBeDefined()

        const other = await table.host.openSeat(table.other)
        await settled(other)
        expect(other.keepWrits.selection).toEqual({})
        other.keepWrits.push('keep', ['writ.mandate.1'])
        expect(other.keepWrits.selection).toEqual({})
    })

    describe('the five minimum tests', () => {
        async function twoTiles() {
            return explored((state, seat) => {
                giveTile(state, seat)
                giveTile(state, seat)
            })
        }

        it('1, 7 a keep press clears the later tile', async () => {
            const { session, seat } = await twoTiles()
            session.keepWrits.push('keep', [fanWrit(session, 0)])
            session.keepWrits.push('cover', [session.gameState.getPlayerState(seat).regionTiles[0]])
            expect(session.keepWrits.value('cover')).toHaveLength(1)
            await keepWrit(session, 0)
            expect(session.keepWrits.value('cover')).toBeUndefined()
        })

        it('2, 6 Undo pops the tile, then the latest pick, and undoes no action', async () => {
            const table = await twoTiles()
            const { session } = table
            const count = table.host.actions.length
            await keepWrit(session, 0)
            session.keepWrits.push('cover', [
                session.gameState.getPlayerState(table.seat).regionTiles[0]
            ])
            await session.undo()
            expect(session.keepWrits.value('cover')).toBeUndefined()
            expect(session.keepWrits.value('keep')).toHaveLength(1)
            await session.undo()
            expect(session.keepWrits.value('keep') ?? []).toHaveLength(0)
            expect(table.host.actions).toHaveLength(count)
        })

        it('3 with only an auto tile, Undo has nothing to pop', async () => {
            const { session } = await explored((state, seat) => {
                giveTile(state, seat)
            })
            expect(session.keepWrits.hasManual).toBe(false)
            expect(session.keepWrits.localSelection.undo()).toBe(false)
        })

        it('4 a stage out of the order throws', () => {
            const draft = new StagedDraft<KeepWritsValues>(
                KeepWritsStageOrder.filter((stage) => stage !== 'keep')
            )
            expect(() => {
                draft.set('keep', [])
            }).toThrow(OutOfOrder)
        })

        it('5 pressing a pick again unpicks it, so another may be picked', async () => {
            const table = await explored((state, seat) => {
                giveGood(state, seat, 'iron')
            })
            const { session } = table
            await keepWrit(session, 0)
            expect(session.writFan?.writs[1]).toMatchObject({ at: 'card' })
            await keepWrit(session, 1)
            expect(session.writFan?.writs[1].picked).toBe(false)
            await keepWrit(session, 0)
            await keepWrit(session, 1)
            expect(session.writFan?.writs[1].picked).toBe(true)
            expect(session.writFan?.writs[0].picked).toBe(false)
        })
    })
})

/** R-3.11.3 */
async function inspecting(edit?: (state: HydratedFeudumGameState) => void) {
    let spaceId: SpaceId = 'space.desert.1'
    const table = hold(
        await seatedAtCards(['harvest', 'tax'], (state, { seat }) => {
            spaceId = emptySpace(state, 'farm')
            placeMarker(state, seat, spaceId)
            state.getPlayerState(seat).pawns[0].character = 'farmer'
            state.recomputeRanks()
        })
    )
    const { session } = table
    session.pressTurnCard('harvest')
    flushSync()
    await session.pressTurnTarget(spaceTarget(spaceId))
    await settled(session)
    expect(session.gameState.machineState).toBe(MachineState.InspectingHarvest)
    if (!edit) {
        return table
    }
    table.host.edit(edit)
    return { ...table, session: await table.host.openSeat(table.seat) }
}

function goodsIn(session: FeudumGameSession, good?: string) {
    return (session.favoursPopup?.choices ?? []).filter(
        ({ art }) => art?.kind === 'good' && (good === undefined || art.good === good)
    )
}

async function pressPopup(session: FeudumGameSession, choice: PanelChoice | undefined) {
    assertExists(choice, 'The popup offers it')
    await session.pressPopupChoice(choice)
    flushSync()
    await settled(session)
}

async function pressGood(session: FeudumGameSession, good: string) {
    const goods = goodsIn(session, good)
    await pressPopup(session, goods.find(({ picked, press }) => !picked && press) ?? goods[0])
}

function pips(session: FeudumGameSession) {
    return session.favoursPopup?.cost?.find(({ kind }) => kind === 'pips')
}

describe('R-3.11.3 The favours', () => {
    it('S21 the drawn goods in the popup, the pips; the last pick sends, and Undo takes back a pick, not the Harvest', async () => {
        const table = await inspecting((state) => {
            drawnIs(state, { food: 2, iron: 1 }, 2)
        })
        const { session } = table
        expect(session.favoursPopup?.goods).toBe(true)
        expect(goodsIn(session)).toHaveLength(3)
        expect(pips(session)).toEqual({ kind: 'pips', filled: 0, of: 2 })
        expect(session.favoursPopup?.decline?.label).toBe('No favours')
        await pressGood(session, 'food')
        expect(pips(session)).toEqual({ kind: 'pips', filled: 1, of: 2 })
        expect(session.favoursPopup?.decline).toBeUndefined()
        await session.undo()
        expect(pips(session)).toEqual({ kind: 'pips', filled: 0, of: 2 })
        expect(lastByUser(table)?.type).not.toBe(ActionType.ChooseFavours)
        await pressGood(session, 'food')
        await pressGood(session, 'iron')
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.ChooseFavours,
            favours: { food: 1, iron: 1 }
        })
        expect(session.favoursPopup).toBeUndefined()
        expect(session.undoableAction?.type).not.toBe(ActionType.Harvest)
    })

    it('S21 the red cross sends null', async () => {
        const table = await inspecting()
        await table.session.favoursPopup?.decline?.press()
        await settled(table.session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.ChooseFavours,
            favours: null
        })
    })

    /** The draw and the count fixed by hand, keeping totals: the goods are already off the bag. */
    function drawnIs(
        state: HydratedFeudumGameState,
        drawn: Partial<Record<'food' | 'iron' | 'sulfur', number>>,
        favours: number
    ) {
        const { harvest } = state.flow
        assertExists(harvest, 'The harvest is open')
        harvest.drawn = { food: 0, iron: 0, sulfur: 0, wood: 0, saltpeter: 0, ...drawn }
        harvest.favours = favours
    }

    it('R-3.11.3 the only way to take them is still the seat’s to press: none picked, no tick, a cross', async () => {
        const table = await inspecting((state) => {
            drawnIs(state, { food: 2 }, 2)
        })
        const { session } = table
        expect(session.favours.entry('goods')).toBeUndefined()
        expect(goodsIn(session).map(({ picked, spent }) => [picked, spent])).toEqual([
            [false, undefined],
            [false, undefined]
        ])
        expect(session.favoursPopup?.send).toBeUndefined()
        expect(session.favoursPopup?.decline?.label).toBe('No favours')
        await pressGood(session, 'food')
        expect(session.favoursPopup?.send).toBeUndefined()
        expect(session.favoursPopup?.decline).toBeUndefined()
        expect(lastByUser(table)?.type).not.toBe(ActionType.ChooseFavours)
        await pressGood(session, 'food')
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.ChooseFavours,
            favours: { food: 2 }
        })
    })

    it('R-3.11.3 the good pressed is the one ringed, whichever of its kind it is', async () => {
        const table = await inspecting((state) => {
            drawnIs(state, { food: 3, iron: 1 }, 2)
        })
        const { session } = table
        await pressPopup(session, goodsIn(session, 'food')[2])
        expect(goodsIn(session, 'food').map(({ picked }) => picked)).toEqual([false, false, true])
    })

    it('R-3.11.3, R-4.10.2 at the count a sulfur may go in the barrel: a small popup asks, and its pick sends', async () => {
        const table = await inspecting((state) => {
            drawnIs(state, { sulfur: 2, food: 1 }, 2)
        })
        const { session } = table
        await pressGood(session, 'sulfur')
        await pressGood(session, 'sulfur')
        expect(lastByUser(table)?.type).not.toBe(ActionType.ChooseFavours)
        const barrel = session.favoursPopup?.choices
        expect(barrel?.map(({ label }) => label)).toEqual([
            'Keep it all',
            '1 into the barrel',
            '2 into the barrel'
        ])
        await pressPopup(session, rowLabelled(barrel, '1 into the barrel'))
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.ChooseFavours,
            sulfurToBarrel: 1
        })
    })

    it('R-4.10.2 the only way takes sulfur with barrel room: the barrel is asked after the last pick, and its pick sends', async () => {
        const table = await inspecting((state) => {
            drawnIs(state, { sulfur: 2 }, 2)
        })
        const { session, seat } = table
        expect(chooseFavoursOffer(session.gameState, seat)?.sulfurToBarrel).toBe(2)
        expect(goodsIn(session)).toHaveLength(2)
        await pressGood(session, 'sulfur')
        expect(goodsIn(session)).toHaveLength(2)
        await pressGood(session, 'sulfur')
        expect(session.favoursPopup?.choices.map(({ label }) => label)).toEqual([
            'Keep it all',
            '1 into the barrel',
            '2 into the barrel'
        ])
        expect(session.favoursPopup?.goods).toBeUndefined()
        expect(lastByUser(table)?.type).not.toBe(ActionType.ChooseFavours)
        await pressPopup(session, rowLabelled(session.favoursPopup?.choices, '1 into the barrel'))
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.ChooseFavours,
            favours: { sulfur: 2 },
            sulfurToBarrel: 1
        })
    })

    it('R-X.1 another seat and History View have no popup', async () => {
        const table = await inspecting()
        const other = await table.host.openSeat(table.other)
        await settled(other)
        expect(other.favoursPopup).toBeUndefined()
        await table.session.history.goToPreviousAction()
        await settled(table.session)
        expect(table.session.favoursPopup).toBeUndefined()
    })

    describe('the five minimum tests', () => {
        const sulfurDraw = () =>
            inspecting((state) => {
                drawnIs(state, { sulfur: 2, food: 1 }, 2)
            })

        it('1, 7 a further press on the goods clears the barrel', async () => {
            const { session } = await sulfurDraw()
            await pressGood(session, 'sulfur')
            await pressGood(session, 'sulfur')
            session.favours.set('barrel', 0)
            session.favours.push('goods', [{ row: 'Sulfur 1', good: 'sulfur' }])
            expect(session.favours.value('barrel')).toBeUndefined()
        })

        it('2, 6 Undo pops the latest good, undoing no action', async () => {
            const table = await sulfurDraw()
            const { session } = table
            const count = table.host.actions.length
            await pressGood(session, 'sulfur')
            await session.undo()
            expect(session.favours.value('goods') ?? []).toEqual([])
            expect(table.host.actions).toHaveLength(count)
        })

        it('3 with nothing picked, nothing pops, the lone way to take them included', async () => {
            const { session } = await inspecting((state) => {
                drawnIs(state, { food: 2 }, 2)
            })
            expect(session.favours.localSelection.undo()).toBe(false)
        })

        it('4 a stage out of the order throws', () => {
            const draft = new StagedDraft<FavoursValues>(
                FavoursStageOrder.filter((stage) => stage !== 'goods')
            )
            expect(() => {
                draft.set('goods', [])
            }).toThrow(OutOfOrder)
        })

        it('5 a press on a taken good puts it back', async () => {
            const { session } = await sulfurDraw()
            await pressGood(session, 'sulfur')
            const taken = goodsIn(session, 'sulfur').find(({ picked }) => picked)
            await pressPopup(session, taken)
            expect(session.favours.value('goods')).toEqual([])
        })
    })
})

/** R-3.13, R-4.8 */
async function committing(arrange?: (state: HydratedFeudumGameState, seat: string) => void) {
    let spaceId: SpaceId = 'space.desert.1'
    const table = hold(
        await seatedAtCards(['conquer', 'tax', 'move'], (state, { seat, other }) => {
            spaceId = emptySpace(state, 'outpost')
            addPawn(state, seat, 'noble', spaceId)
            addPawn(state, other, 'knight', spaceId)
            state.recomputeRanks()
            state.getPlayerState(other).played.push({ kind: 'defend', use: 'regular' })
            returnGoods(state, seat)
            arrange?.(state, seat)
        })
    )
    const { session, other } = table
    session.pressTurnCard('conquer')
    flushSync()
    const n = session.gameState.getPlayerState(other).pawns.find((pawn) => pawn.spaceId === spaceId)
    assertExists(n, 'The other seat has a pawn there')
    await session.pressTurnTarget(pawnTarget(other, n.n))
    flushSync()
    await session.sendFight()
    await settled(session)
    expect(session.gameState.machineState).toBe(MachineState.CommittingAttack)
    return { ...table, spaceId }
}

function commitRow(session: FeudumGameSession, key: 'saltpeter' | WritId) {
    return session.commitPanel?.rows.find((row) => row.key === key)
}

function pressChip(choice: { readonly press?: () => void } | undefined): void {
    assertExists(choice?.press, 'The chip can be pressed')
    choice.press()
    flushSync()
}

describe('R-4.8 The commit', () => {
    const swordAndSaltpeter = (state: HydratedFeudumGameState, seat: string) => {
        giveGood(state, seat, 'saltpeter')
        holdWrit(state, seat, 'writ.mandate.3')
    }
    const attack = (session: FeudumGameSession) => {
        const total = session.commitPanel?.strength.attack.total
        assertExists(total, 'R-4.8 The preview totals the attack')
        return total
    }
    const salt = (session: FeudumGameSession) => commitRow(session, 'saltpeter')?.choices[0]
    const saltCount = (session: FeudumGameSession) => session.commitPanel?.extras.saltpeter

    it('S36 saltpeter and the free sword raise the attack; Undo removes the sword, then the saltpeter', async () => {
        const table = await committing(swordAndSaltpeter)
        const { session } = table
        const before = attack(session)
        expect(saltCount(session)).toBe(0)
        pressChip(salt(session))
        expect(attack(session)).toBe(before + 1)
        const sword = commitRow(session, 'writ.mandate.3')
        expect(sword?.choices.map(({ label }) => label)).toContain('Use sword for free: +1 attack')
        pressChip(sword?.choices[0])
        expect(attack(session)).toBe(before + 2)
        expect(commitRow(session, 'writ.mandate.3')).toBeUndefined()
        const fight = session.boardFight
        expect(fight?.tally.strength.attack.total).toBe(before + 2)
        expect(fight?.tally.attack.map(({ art }) => art.kind)).toEqual(
            expect.arrayContaining(['saltpeter', 'weapon'])
        )
        expect(fight?.send?.broken).toBe(!session.commitPanel?.strength.attackerWins)
        await session.undo()
        expect(attack(session)).toBe(before + 1)
        expect(saltCount(session)).toBe(1)
        expect(commitRow(session, 'writ.mandate.3')).toBeDefined()
        await session.undo()
        expect(attack(session)).toBe(before)
        expect(saltCount(session)).toBe(0)
        expect(session.gameState.machineState).toBe(MachineState.CommittingAttack)
    })

    it('S36 the sword sends what was added; S37 a loss or a win comes from the logic package', async () => {
        const table = await committing(swordAndSaltpeter)
        const { session } = table
        pressChip(salt(session))
        pressChip(commitRow(session, 'writ.mandate.3')?.choices[0])
        const count = table.host.actions.length
        await session.sendFight()
        await settled(session)
        expect(table.host.actions.slice(count).map(({ type }) => type)).toContain(
            ActionType.CommitAttack
        )
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.CommitAttack,
            saltpeter: 1,
            weapons: [{ writId: 'writ.mandate.3', alternative: 'writ.mandate.3.alt.1' }]
        })
        expect(session.commitPanel).toBeUndefined()
    })

    it('R-4.8.2 one saltpeter without a knight; at the most the chip greys, with no press', async () => {
        const { session } = await committing((state, seat) => {
            giveGood(state, seat, 'saltpeter')
            giveGood(state, seat, 'saltpeter')
        })
        pressChip(salt(session))
        expect(salt(session)).toMatchObject({ spent: true })
        expect(salt(session)?.press).toBeUndefined()
        expect(saltCount(session)).toBe(1)
    })

    it('R-4.8.2 the saltpeter cross puts every saltpeter back and closes the row; Undo opens it', async () => {
        const { session } = await committing((state, seat) => {
            giveGood(state, seat, 'saltpeter')
        })
        pressChip(salt(session))
        expect(saltCount(session)).toBe(1)
        commitRow(session, 'saltpeter')?.cross.press()
        flushSync()
        expect(saltCount(session)).toBe(0)
        expect(commitRow(session, 'saltpeter')).toBeUndefined()
        await session.undo()
        flushSync()
        expect(saltCount(session)).toBe(1)
        expect(commitRow(session, 'saltpeter')).toBeDefined()
        expect(session.gameState.machineState).toBe(MachineState.CommittingAttack)
    })

    it("R-4.8.2 a weapon row's cross closes it, taking nothing; Undo opens it again", async () => {
        const { session } = await committing(swordAndSaltpeter)
        const before = attack(session)
        commitRow(session, 'writ.mandate.3')?.cross.press()
        flushSync()
        expect(commitRow(session, 'writ.mandate.3')).toBeUndefined()
        expect(attack(session)).toBe(before)
        expect(session.commitPanel?.extras.weapons).toEqual([])
        await session.undo()
        flushSync()
        expect(commitRow(session, 'writ.mandate.3')).toBeDefined()
    })

    it('R-4.8.2 two weapon writs: a row each, both may be taken', async () => {
        const table = await committing((state, seat) => {
            holdWrit(state, seat, 'writ.mandate.1')
            holdWrit(state, seat, 'writ.mandate.3')
        })
        const { session } = table
        expect(session.commitPanel?.rows.map(({ key }) => key)).toEqual([
            'writ.mandate.1',
            'writ.mandate.3'
        ])
        pressChip(commitRow(session, 'writ.mandate.1')?.choices[0])
        pressChip(commitRow(session, 'writ.mandate.3')?.choices[0])
        expect(session.commitPanel?.rows).toEqual([])
        await session.sendFight()
        await settled(session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.CommitAttack,
            weapons: [
                { writId: 'writ.mandate.1', alternative: 'writ.mandate.1.alt.1' },
                { writId: 'writ.mandate.3', alternative: 'writ.mandate.3.alt.1' }
            ]
        })
    })

    it('R-4.8.2 with no saltpeter and no tile to bring one, there is no saltpeter row', async () => {
        const { session } = await committing((state, seat) => {
            holdWrit(state, seat, 'writ.mandate.1')
        })
        expect(session.commitPanel?.rows.map(({ key }) => key)).toEqual(['writ.mandate.1'])
        expect(saltCount(session)).toBe(0)
    })

    it('R-4.8.2 one tile for two turn-ins: once it is held, the other greys, with no press', async () => {
        const { session } = await committing((state, seat) => {
            holdWrit(state, seat, 'writ.mandate.1')
            holdWrit(state, seat, 'writ.mandate.3')
            giveTile(state, seat)
        })
        const turnIn = (writId: WritId) => commitRow(session, writId)?.choices[1]
        expect(turnIn('writ.mandate.3')?.press).toBeDefined()
        pressChip(turnIn('writ.mandate.1'))
        expect(turnIn('writ.mandate.3')).toMatchObject({ spent: true })
        expect(turnIn('writ.mandate.3')?.press).toBeUndefined()
        expect(salt(session)).toMatchObject({ spent: true })
    })

    it('R-4.3-H3 the tiles stop at the shortfall: one brings the good, the others wait, and one is sent', async () => {
        const table = await committing((state, seat) => {
            holdWrit(state, seat, 'writ.mandate.3')
            giveTile(state, seat)
            giveTile(state, seat)
            giveTile(state, seat)
        })
        const { session } = table
        const tiles = [...session.gameState.getPlayerState(table.seat).regionTiles]
        const longsword = () => commitRow(session, 'writ.mandate.3')?.choices[1]
        expect(longsword()?.art).toContainEqual({ kind: 'good', good: 'iron', short: true })
        expect(tilesGlowing(session)).toEqual([])
        pressChip(longsword())
        // R-4.4-H1
        expect(longsword()?.art).toContainEqual({ kind: 'good', good: 'iron', short: true })
        expect(tilesGlowing(session)).toEqual(tiles)
        await pressTile(session, tiles[1])
        expect(commitRow(session, 'writ.mandate.3')).toBeUndefined()
        expect(tilesGlowing(session)).toEqual([])
        expect(tiles.map((tileId) => tilePays(session, tileId)?.brings)).toEqual([
            undefined,
            'iron',
            undefined
        ])
        await session.sendFight()
        await settled(session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.CommitAttack,
            wildTiles: [{ tileId: tiles[1], good: 'iron' }]
        })
    })

    it('R-4.4-H1 a turn-in short of a good: the tally counts it, the sword waits for the tile, then spends it', async () => {
        const table = await committing((state, seat) => {
            holdWrit(state, seat, 'writ.mandate.3')
            giveTile(state, seat)
            giveTile(state, seat)
        })
        const { session } = table
        const [tileId] = session.gameState.getPlayerState(table.seat).regionTiles
        pressChip(commitRow(session, 'writ.mandate.3')?.choices[1])
        expect(session.boardFight?.tally.attack.map(({ art }) => art.kind)).toContain('weapon')
        expect(session.commitPanel?.enabled).toBe(false)
        expect(session.boardFight?.send?.press).toBeUndefined()
        await pressTile(session, tileId)
        expect(session.commitPanel?.enabled).toBe(true)
        await session.sendFight()
        await settled(session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.CommitAttack,
            wildTiles: [{ tileId, good: 'iron' }]
        })
    })

    it('R-4.4-H1 a lone tile is not taken by itself', async () => {
        const { session } = await committing((state, seat) => {
            holdWrit(state, seat, 'writ.mandate.3')
            giveTile(state, seat)
        })
        pressChip(commitRow(session, 'writ.mandate.3')?.choices[1])
        expect(session.commitPanel?.enabled).toBe(false)
        expect(tilesGlowing(session)).toHaveLength(1)
    })

    async function bothOwed() {
        const table = await committing((state, seat) => {
            holdWrit(state, seat, 'writ.mandate.3')
            giveTile(state, seat)
            giveTile(state, seat)
        })
        const { session } = table
        const [first, second] = tilesOf(session)
        pressChip(salt(session))
        pressChip(commitRow(session, 'writ.mandate.3')?.choices[1])
        expect(tilesGlowing(session)).toEqual([first, second])
        const commits = async () => {
            await session.sendFight()
            await settled(session)
            return table.host.actions.filter(({ type }) => type === ActionType.CommitAttack)
        }
        return { session, first, second, commits }
    }
    const Longsword = { writId: 'writ.mandate.3', alternative: 'writ.mandate.3.alt.2' }

    it('R-4.4-H1 the saltpeter and a weapon pressed before any tile: two tiles pay both, each sent once with its good', async () => {
        const { session, first, second, commits } = await bothOwed()
        await pressTile(session, first)
        expect(session.commitPanel?.enabled).toBe(false)
        await pressTile(session, second)
        expect(tilesGlowing(session)).toEqual([])
        expect(await commits()).toEqual([
            expect.objectContaining({
                saltpeter: 1,
                weapons: [Longsword],
                wildTiles: [
                    { tileId: first, good: 'saltpeter' },
                    { tileId: second, good: 'iron' }
                ]
            })
        ])
    })

    it('R-4.4-H1 the first tile taken back and pressed again pays what is owed then, and each still goes once', async () => {
        const { session, first, second, commits } = await bothOwed()
        await pressTile(session, first)
        await pressTile(session, second)
        await pressTile(session, first)
        expect(session.commitPanel?.enabled).toBe(false)
        expect(tilePays(session, second)?.brings).toBe('iron')
        expect(tilesGlowing(session)).toEqual([first])
        await pressTile(session, first)
        const sent = await commits()
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({ saltpeter: 1, weapons: [Longsword] })
        const wildTiles: unknown = Reflect.get(sent[0], 'wildTiles')
        expect(wildTiles).toHaveLength(2)
        expect(wildTiles).toEqual(
            expect.arrayContaining([
                { tileId: first, good: 'saltpeter' },
                { tileId: second, good: 'iron' }
            ])
        )
    })

    it('R-4.4-H1 a weapon short of its good says whether it is taken, and the saltpeter rings for its own good alone', async () => {
        const { session } = await committing((state, seat) => {
            holdWrit(state, seat, 'writ.mandate.3')
            giveGood(state, seat, 'saltpeter')
            giveTile(state, seat)
        })
        const longsword = () => commitRow(session, 'writ.mandate.3')?.choices[1]
        expect(longsword()).toMatchObject({ taken: false })
        expect(commitRow(session, 'writ.mandate.3')?.choices[0]).not.toHaveProperty('taken')
        pressChip(longsword())
        expect(longsword()).toMatchObject({ taken: true })
        expect(salt(session)?.art).toContainEqual({ kind: 'good', good: 'saltpeter' })
        pressChip(longsword())
        expect(longsword()).toMatchObject({ taken: false })
    })

    it('R-4.4.2 no weapon turns in a saltpeter, so only an added one is ever owed', () => {
        const weapons = Mandates.flatMap((mandate) =>
            mandate.weapon && mandate.kind === 'turn-in' ? [mandate] : []
        )
        expect(weapons.length).toBeGreaterThan(0)
        expect(
            weapons.flatMap(({ alternatives }) => alternatives.flatMap(({ turnedIn }) => turnedIn))
        ).not.toContain('saltpeter')
    })

    it('R-4.4-H1 the saltpeter’s cross, a weapon’s own chip and its cross each give back the tile that paid for it, and no other', async () => {
        const { session } = await committing((state, seat) => {
            holdWrit(state, seat, 'writ.mandate.3')
            giveTile(state, seat)
            giveTile(state, seat)
        })
        const brings = () => tilesOf(session).map((tileId) => tilePays(session, tileId)?.brings)
        const [first, second] = tilesOf(session)
        pressChip(salt(session))
        await pressTile(session, first)
        pressChip(commitRow(session, 'writ.mandate.3')?.choices[1])
        expect(brings()).toEqual(['saltpeter', undefined])
        await pressTile(session, second)
        expect(brings()).toEqual(['saltpeter', 'iron'])
        commitRow(session, 'saltpeter')?.cross.press()
        flushSync()
        expect(brings()).toEqual([undefined, 'iron'])
        expect(session.commitPanel?.enabled).toBe(true)
        await undo(session)
        expect(brings()).toEqual(['saltpeter', 'iron'])
        await undo(session)
        expect(brings()).toEqual(['saltpeter', undefined])
        commitRow(session, 'writ.mandate.3')?.cross.press()
        flushSync()
        expect(brings()).toEqual(['saltpeter', undefined])
        expect(session.commitPanel?.enabled).toBe(true)
        await undo(session)
        pressChip(commitRow(session, 'writ.mandate.3')?.choices[1])
        expect(commitRow(session, 'writ.mandate.3')?.choices[1].spent).toBe(false)
        expect(session.commitPanel?.extras.weapons).toEqual([])
        expect(brings()).toEqual(['saltpeter', undefined])
    })

    it('R-X.1 reads only for the attacker: others see the tally with no extras; History View sees no panel', async () => {
        const table = await committing(swordAndSaltpeter)
        const other = await table.host.openSeat(table.other)
        await settled(other)
        expect(other.commitPanel).toBeUndefined()
        pressChip(salt(table.session))
        await settled(other)
        expect(other.boardFight?.send).toBeUndefined()
        expect(other.boardFight?.rows).toEqual([])
        expect(other.boardFight?.tally.attack.map(({ art }) => art.kind)).not.toContain('saltpeter')
        await table.session.history.goToPreviousAction()
        await settled(table.session)
        expect(table.session.commitPanel).toBeUndefined()
        expect(table.session.boardFight).toBeUndefined()
    })

    describe('the five minimum tests', () => {
        const longswordCover = (state: HydratedFeudumGameState, seat: string) => {
            holdWrit(state, seat, 'writ.mandate.3')
            giveTile(state, seat)
            giveTile(state, seat)
            giveGood(state, seat, 'saltpeter')
        }
        const weapon = (session: FeudumGameSession, alternative: number) =>
            commitRow(session, 'writ.mandate.3')?.choices[alternative]

        it('1, 7 a further add keeps the tile on what it paid for', async () => {
            const { session } = await committing(longswordCover)
            const [first] = tilesOf(session)
            pressChip(weapon(session, 1))
            await pressTile(session, first)
            pressChip(salt(session))
            expect(tilePays(session, first)?.brings).toBe('iron')
            expect(session.commitPanel?.enabled).toBe(true)
        })

        it('2, 6 Undo pops the tile, then the latest add, and undoes no action', async () => {
            const table = await committing(longswordCover)
            const { session } = table
            const [first] = tilesOf(session)
            const count = table.host.actions.length
            pressChip(salt(session))
            pressChip(weapon(session, 1))
            await pressTile(session, first)
            await session.undo()
            expect(tilePays(session, first)?.brings).toBeUndefined()
            expect(session.commitPanel?.extras.weapons).toHaveLength(1)
            await session.undo()
            expect(session.commitAttack.value('adds')).toEqual([{ kind: 'saltpeter' }])
            expect(table.host.actions).toHaveLength(count)
        })

        it('3 with no manual stage, Undo takes back the Conquer', async () => {
            const table = await committing(swordAndSaltpeter)
            const { session } = table
            expect(session.undoableAction).toBeDefined()
            await session.undo()
            await settled(session)
            expect(session.gameState.machineState).toBe(MachineState.PlayingCards)
        })

        it('4 a stage out of the order throws', () => {
            const draft = new StagedDraft<CommitAttackValues>(
                CommitAttackStageOrder.filter((stage) => stage !== 'adds')
            )
            expect(() => {
                draft.set('adds', [])
            }).toThrow(OutOfOrder)
        })

        it('5 taking a weapon closes its row, once a tile has paid for it; Undo puts it back', async () => {
            const { session } = await committing(longswordCover)
            pressChip(weapon(session, 1))
            expect(session.commitAttack.value('adds')).toEqual([
                { kind: 'weapon', writId: 'writ.mandate.3', alternative: 'writ.mandate.3.alt.2' }
            ])
            expect(weapon(session, 0)).toMatchObject({ spent: true })
            const [first] = tilesOf(session)
            await pressTile(session, first)
            expect(weapon(session, 0)).toBeUndefined()
            await session.undo()
            await session.undo()
            expect(session.commitAttack.value('adds')).toBeUndefined()
            expect(weapon(session, 0)?.press).toBeDefined()
        })
    })
})

/** R-3.14.1 */
async function askedToDefend(
    otherCards: ActionCardKind[],
    before?: (defender: FeudumGameSession) => void
) {
    let spaceId: SpaceId = 'space.desert.1'
    const table = hold(
        await seatedAtCards(
            ['conquer', 'tax', 'move'],
            (state, { seat, other }) => {
                spaceId = emptySpace(state, 'outpost')
                addPawn(state, seat, 'knight', spaceId)
                addPawn(state, other, 'knight', spaceId)
                state.recomputeRanks()
            },
            { otherCards }
        )
    )
    const { session, other, host: game } = table
    const third = game.order.find((id) => id !== table.seat && id !== other)
    assertExists(third, 'Three seats')
    const defender = await game.openSeat(other)
    const watcher = await game.openSeat(third)
    before?.(defender)
    session.pressTurnCard('conquer')
    flushSync()
    const pawn = session.gameState
        .getPlayerState(other)
        .pawns.find((row) => row.spaceId === spaceId)
    assertExists(pawn, 'The defender has a pawn there')
    await session.pressTurnTarget(pawnTarget(other, pawn.n))
    flushSync()
    await session.sendFight()
    await settled(session)
    await settled(defender)
    await settled(watcher)
    expect(session.gameState.machineState).toBe(MachineState.AwaitingDefence)
    return { ...table, spaceId, defender, watcher, pawnN: pawn.n }
}

describe('R-3.14.1 AnswerAttack', () => {
    const since = (table: { readonly host: FeudumHost }, at: number) => table.host.actions.slice(at)

    it('S33 with Defend: the piece raised and still, the Defend chip and the cross on the board; each sends one Action', async () => {
        const table = await askedToDefend(['defend', 'tax'])
        const { defender, other, pawnN } = table
        const target = pawnTarget(other, pawnN)
        expect(roleOf(defender.boardOffer, target)).toBe('picked')
        expect(defender.boardOffer.targets.get(target)?.still).toBe(true)
        expect(defender.boardOffer.dimsRest).toBe(true)
        expect(defender.boardAnswer).toMatchObject({
            kind: 'attack',
            target,
            holds: true,
            chip: { label: 'Flip Defend', art: [{ kind: 'card', card: 'defend' }] },
            cross: { label: 'Let it stand' }
        })
        expect(defender.fightPlace?.answer).toBeDefined()
        expect(defender.actionPanel.blocks.map(({ kind }) => kind)).not.toContain('tally')
        expect(primaryLabels(defender.actionPanel)).toEqual([])
        expect(linesOf(defender.actionPanel, 'flow')).toEqual([])
        expect(lastByUser(table)?.type).toBe(ActionType.Conquer)
        const at = table.host.actions.length
        defender.boardAnswer?.press?.()
        await settled(defender)
        await settled(table.session)
        expect(since(table, at)).toMatchObject([
            { type: ActionType.AnswerAttack, flipDefend: true, revealsInfo: true }
        ])
        expect(since(table, at)).toHaveLength(1)
        expect(defender.boardAnswer).toBeUndefined()
    })

    it('S33 the cross lets it stand: one Action', async () => {
        const table = await askedToDefend(['defend', 'tax'])
        const at = table.host.actions.length
        table.defender.boardAnswer?.cross.press()
        await settled(table.defender)
        expect(since(table, at)).toMatchObject([
            { type: ActionType.AnswerAttack, flipDefend: false }
        ])
        expect(since(table, at)).toHaveLength(1)
    })

    it('S33 the Defend card lit and raised in the hand; its press answers with Defend', async () => {
        const table = await askedToDefend(['defend', 'tax'])
        const { defender } = table
        expect(defender.bottomHand).toMatchObject({
            answering: { lit: 'defend' },
            drafting: false
        })
        expect(defender.bottomHand?.cards.map(({ kind, picked }) => [kind, picked])).toEqual([
            ['tax', false],
            ['defend', true]
        ])
        expect(table.session.bottomHand?.answering).toBeUndefined()
        expect(table.watcher.bottomHand).toBeUndefined()
        const at = table.host.actions.length
        await defender.answerWithCard('defend')
        await settled(defender)
        expect(since(table, at)).toMatchObject([
            { type: ActionType.AnswerAttack, flipDefend: true }
        ])
        expect(since(table, at)).toHaveLength(1)
    })

    it('S34 without Defend: the same raised piece and the cross alone; no chip press, no lit card, nothing sent for the seat', async () => {
        const table = await askedToDefend(['tax', 'guild'])
        const { defender, other, pawnN } = table
        expect(roleOf(defender.boardOffer, pawnTarget(other, pawnN))).toBe('picked')
        expect(defender.boardAnswer).toMatchObject({
            holds: false,
            cross: { label: 'Let it stand' }
        })
        expect(defender.boardAnswer?.press).toBeUndefined()
        expect(defender.bottomHand?.answering).toEqual({})
        expect(defender.bottomHand?.cards.some(({ picked }) => picked)).toBe(false)
        expect(defender.gameState.machineState).toBe(MachineState.AwaitingDefence)
        const at = table.host.actions.length
        await defender.answerWithCard('tax')
        await defender.answerAttack(true)
        expect(since(table, at)).toEqual([])
        defender.boardAnswer?.cross.press()
        await settled(defender)
        expect(since(table, at)).toMatchObject([
            { type: ActionType.AnswerAttack, flipDefend: false }
        ])
    })

    it('S34 R-3.14-H1 the asked seat places its cross where it would with Defend; only the chip and the lit card differ', async () => {
        const held = await askedToDefend(['defend', 'tax'])
        const withPlace = held.defender.fightPlace
        const withOffer = held.defender.boardOffer
        held.host.close()
        const without = await askedToDefend(['tax', 'guild'])
        expect(without.defender.fightPlace).toEqual(withPlace)
        expect([...without.defender.boardOffer.targets]).toEqual([...withOffer.targets])
        expect(without.defender.boardOffer.dimsRest).toBe(withOffer.dimsRest)
    })

    it('S34 the attacker and the third seat see the same with or without Defend, asked and once let stand', async () => {
        // JSON keeps what a seat sees, not a function's identity.
        const seen = (table: Awaited<ReturnType<typeof askedToDefend>>): unknown =>
            JSON.parse(JSON.stringify(seenOf(table)))
        const seenOf = (table: Awaited<ReturnType<typeof askedToDefend>>) => ({
            panels: [table.session.watchingPanel, table.watcher.watchingPanel],
            offers: [table.session.boardOffer, table.watcher.boardOffer].map((offer) => ({
                targets: [...offer.targets],
                dimsRest: offer.dimsRest
            })),
            fights: [table.session.boardFight, table.watcher.boardFight].map((fight) => ({
                tally: fight?.tally,

                send: fight?.send
            })),
            answers: [table.session.boardAnswer, table.watcher.boardAnswer],
            hands: [table.session.bottomHand, table.watcher.bottomHand]
        })
        const letStand = async (table: Awaited<ReturnType<typeof askedToDefend>>) => {
            table.defender.boardAnswer?.cross.press()
            await settled(table.defender)
            await settled(table.session)
            await settled(table.watcher)
        }
        const held = await askedToDefend(['defend', 'tax'])
        const asked = seen(held)
        expect(seenOf(held).panels[0]?.waitingOn).toEqual([held.other])
        expect(seenOf(held).answers).toEqual([undefined, undefined])
        expect(held.defender.watchingPanel).toBeUndefined()
        await letStand(held)
        const answered = seen(held)
        held.host.close()

        const without = await askedToDefend(['tax', 'guild'])
        expect(seen(without)).toEqual(asked)
        await letStand(without)
        expect(seen(without)).toEqual(answered)
    })

    it('R-X.1 History View sees no answer, no line, only the outline', async () => {
        const { defender, other, pawnN } = await askedToDefend(['defend', 'tax'])
        await defender.history.goToPreviousAction()
        await settled(defender)
        expect(defender.boardAnswer).toBeUndefined()
        expect(defender.watchingPanel).toBeUndefined()
        defender.history.goToEnd()
        await settled(defender)
        expect(defender.boardAnswer).toBeDefined()
        expect(roleOf(defender.boardOffer, pawnTarget(other, pawnN))).toBe('picked')
    })

    it('Coexistence: a local draft held when the ask arrives is cleared with the new state', async () => {
        const table = await askedToDefend(['defend', 'tax'], (defender) => {
            defender.turn.set('card', 'tax')
        })
        const { defender, other } = table
        expect(defender.gameState.machineState).toBe(MachineState.AwaitingDefence)
        expect(defender.boardAnswer).toBeDefined()
        const onTurn = defender.gameState.dehydrate()
        onTurn.machineState = MachineState.PlayingCards
        onTurn.activePlayerIds = [other]
        assertExists(onTurn.flow.turn, 'The turn is still under way')
        const open = onTurn.turnManager.series.findLast((turn) => !turn.end)
        assertExists(open, 'The turn is still under way')
        open.end = onTurn.actionCount
        onTurn.turnManager.series.push({ type: 'turn', playerId: other, start: onTurn.actionCount })
        defender.gameState = new HydratedFeudumGameState(onTurn)
        flushSync()
        expect(defender.turnPanel).toBeDefined()
        expect(defender.turn.card).toBeUndefined()
        defender.turn.set('card', 'tax')
        expect(defender.turn.card).toBe('tax')
    })
})

/** R-3.13.2 */
async function askedToAnswerStarve(
    otherCards: ActionCardKind[],
    arrange?: (state: HydratedFeudumGameState, other: string) => void
) {
    let spaceId: SpaceId = 'space.desert.1'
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
                arrange?.(state, other)
            },
            { otherCards }
        )
    )
    const { session, other, host: game } = table
    const third = game.order.find((id) => id !== table.seat && id !== other)
    assertExists(third, 'Three seats')
    const answerer = await game.openSeat(other)
    const watcher = await game.openSeat(third)
    session.pressTurnCard('conquer')
    flushSync()
    await session.pressTurnTarget(markerTarget(spaceId, other, 'serf'))
    flushSync()
    await session.sendStarve()
    await settled(session)
    await settled(answerer)
    await settled(watcher)
    expect(session.gameState.machineState).toBe(MachineState.AwaitingImmunity)
    return { ...table, spaceId, answerer, watcher }
}

describe('R-3.14.2 AnswerStarve', () => {
    /** The system's own steps follow an answer. */
    const since = (table: { readonly host: FeudumHost }, at: number) =>
        table.host.actions.slice(at).filter(({ source }) => source === ActionSource.User)

    it('S38 with Defend and a food: the marker raised and still, the Royal Immunity chip and cross by it; the chip sends one Action', async () => {
        const table = await askedToAnswerStarve(['defend', 'tax'])
        const { answerer, spaceId, other } = table
        const target = markerTarget(spaceId, other, 'serf')
        expect(roleOf(answerer.boardOffer, target)).toBe('picked')
        expect(answerer.boardOffer.targets.get(target)?.still).toBe(true)
        expect(answerer.boardAnswer).toMatchObject({
            kind: 'starve',
            target,
            holds: true,
            chip: {
                label: 'Royal Immunity',
                art: [
                    { kind: 'card', card: 'defend' },
                    { kind: 'good', good: 'food' }
                ]
            },
            cross: { label: 'Let it go' }
        })
        expect(answerer.answerPlace).toBeDefined()
        expect(answerer.bottomHand?.answering).toEqual({ lit: 'defend' })
        expect(linesOf(answerer.actionPanel, 'flow')).toEqual([])
        expect(primaryLabels(answerer.actionPanel)).toEqual([])
        const at = table.host.actions.length
        answerer.boardAnswer?.press?.()
        await settled(answerer)
        expect(since(table, at)).toMatchObject([
            { type: ActionType.AnswerStarve, royalImmunity: true, revealsInfo: true }
        ])
        expect(since(table, at)).toHaveLength(1)
        expect(answerer.boardAnswer).toBeUndefined()
    })

    it('S38 the lit Defend card answers with Royal Immunity: one Action', async () => {
        const table = await askedToAnswerStarve(['defend', 'tax'])
        const at = table.host.actions.length
        await table.answerer.answerWithCard('defend')
        await settled(table.answerer)
        expect(since(table, at)).toMatchObject([
            { type: ActionType.AnswerStarve, royalImmunity: true }
        ])
        expect(since(table, at)).toHaveLength(1)
    })

    it('S38 the cross lets it go: one Action', async () => {
        const table = await askedToAnswerStarve(['defend', 'tax'])
        const at = table.host.actions.length
        table.answerer.boardAnswer?.cross.press()
        await settled(table.answerer)
        expect(since(table, at)).toMatchObject([
            { type: ActionType.AnswerStarve, royalImmunity: false }
        ])
        expect(since(table, at)).toHaveLength(1)
    })

    it('S38 without Defend: the cross alone, no lit card; nothing is sent for the seat', async () => {
        const table = await askedToAnswerStarve(['tax', 'guild'])
        const { answerer, spaceId, other } = table
        expect(answerer.boardAnswer).toMatchObject({ holds: false, cross: { label: 'Let it go' } })
        expect(answerer.boardAnswer?.press).toBeUndefined()
        expect(answerer.bottomHand?.answering).toEqual({})
        expect(answerer.gameState.machineState).toBe(MachineState.AwaitingImmunity)
        await answerer.answerStarveWith(true)
        await answerer.answerWithCard('tax')
        expect(lastByUser(table)?.type).toBe(ActionType.StarveThePeople)
        expect(roleOf(answerer.boardOffer, markerTarget(spaceId, other, 'serf'))).toBe('picked')
        answerer.boardAnswer?.cross.press()
        await settled(answerer)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.AnswerStarve,
            royalImmunity: false
        })
    })

    it('S38 R-3.14-H1 the asked seat places its cross where it would with Defend', async () => {
        const held = await askedToAnswerStarve(['defend', 'tax'])
        const place = held.answerer.answerPlace
        const offer = [...held.answerer.boardOffer.targets]
        held.host.close()
        const without = await askedToAnswerStarve(['tax', 'guild'])
        expect(without.answerer.answerPlace).toEqual(place)
        expect([...without.answerer.boardOffer.targets]).toEqual(offer)
    })

    it('S38 others see the waiting line and the marker being decided, whatever Ben holds', async () => {
        const seen = (table: Awaited<ReturnType<typeof askedToAnswerStarve>>): unknown =>
            JSON.parse(
                JSON.stringify({
                    panels: [table.watcher.watchingPanel, table.session.watchingPanel],
                    offers: [table.watcher.boardOffer, table.session.boardOffer].map((offer) => [
                        ...offer.targets
                    ]),
                    answers: [table.watcher.boardAnswer, table.session.boardAnswer],
                    hands: [table.watcher.bottomHand, table.session.bottomHand]
                })
            )
        const held = await askedToAnswerStarve(['defend', 'tax'])
        expect(held.watcher.watchingPanel?.waitingOn).toEqual([held.other])
        expect(
            roleOf(held.watcher.boardOffer, markerTarget(held.spaceId, held.other, 'serf'))
        ).toBe('being-decided')
        const asked = seen(held)
        held.answerer.boardAnswer?.cross.press()
        await settled(held.answerer)
        await settled(held.watcher)
        await settled(held.session)
        const letGo = seen(held)
        held.host.close()
        const without = await askedToAnswerStarve(['tax', 'guild'])
        expect(seen(without)).toEqual(asked)
        without.answerer.boardAnswer?.cross.press()
        await settled(without.answerer)
        await settled(without.watcher)
        await settled(without.session)
        expect(seen(without)).toEqual(letGo)
    })

    it('R-3.14-H3 no food and one tile: the chip rings the food and asks; the tile’s press sends', async () => {
        const table = await askedToAnswerStarve(['defend', 'tax'], (state, other) => {
            holdFood(state, other, 0)
            giveTile(state, other)
        })
        const { answerer } = table
        const [tileId] = tilesOf(answerer)
        expect(answerer.boardAnswer?.chip).toMatchObject({
            label: 'Royal Immunity · 1 food, short',
            art: [{ kind: 'card' }, { kind: 'good', good: 'food', short: true }]
        })
        expect(tilesGlowing(answerer)).toEqual([])
        const at = table.host.actions.length
        answerer.boardAnswer?.press?.()
        await settled(answerer)
        expect(since(table, at)).toEqual([])
        expect(tilesGlowing(answerer)).toEqual([tileId])
        await pressTile(answerer, tileId)
        expect(since(table, at)).toMatchObject([
            {
                type: ActionType.AnswerStarve,
                royalImmunity: true,
                wildTiles: [{ tileId, good: 'food' }]
            }
        ])
    })

    it('R-3.14-H3 no food and two tiles: the chip asks with no popup; the tile pressed sends, alone', async () => {
        const table = await askedToAnswerStarve(['defend', 'tax'], (state, other) => {
            holdFood(state, other, 0)
            giveTile(state, other)
            giveTile(state, other)
        })
        const { answerer } = table
        const tiles = tilesOf(answerer)
        const at = table.host.actions.length
        answerer.boardAnswer?.press?.()
        await settled(answerer)
        expect(since(table, at)).toEqual([])
        expect(answerer.boardPopup).toBeUndefined()
        expect(tilesGlowing(answerer)).toEqual(tiles)
        await pressTile(answerer, tiles[1])
        expect(since(table, at)).toMatchObject([
            {
                type: ActionType.AnswerStarve,
                royalImmunity: true,
                wildTiles: [{ tileId: tiles[1], good: 'food' }]
            }
        ])
    })

    it('R-3.14-H1 no food and a tile that could pay: no other page shows whether the asked seat holds Defend, nor that its tile was asked for', async () => {
        const seen = (table: Awaited<ReturnType<typeof askedToAnswerStarve>>): unknown =>
            [table.watcher, table.session].map((other) => ({
                offer: [...other.boardOffer.targets],
                answer: other.boardAnswer,
                popup: other.boardPopup,
                glows: tilesGlowing(other),
                waits: other.watchingPanel
            }))
        const hungry = (state: HydratedFeudumGameState, other: string) => {
            holdFood(state, other, 0)
            giveTile(state, other)
        }
        const without = await askedToAnswerStarve(['guild', 'tax'], hungry)
        expect(without.answerer.boardAnswer?.holds).toBe(false)
        const bare = seen(without)
        without.host.close()
        const table = await askedToAnswerStarve(['defend', 'tax'], hungry)
        expect(seen(table)).toEqual(bare)
        table.answerer.boardAnswer?.press?.()
        await settled(table.answerer)
        await settled(table.watcher)
        expect(tilesGlowing(table.answerer)).toHaveLength(1)
        expect(seen(table)).toEqual(bare)
    })

    it('R-X.1 History View has no answer', async () => {
        const { answerer } = await askedToAnswerStarve(['defend', 'tax'])
        await answerer.history.goToPreviousAction()
        await settled(answerer)
        expect(answerer.boardAnswer).toBeUndefined()
        expect(answerer.answerStarve.selection).toEqual({})
    })

    describe('the five minimum tests', () => {
        const twoTiles = () =>
            askedToAnswerStarve(['defend', 'tax'], (state, other) => {
                holdFood(state, other, 0)
                giveTile(state, other)
                giveTile(state, other)
            })

        it('1, 5 a tile pressed sends with it; the other tile is not taken', async () => {
            const table = await twoTiles()
            const { answerer } = table
            const [, second] = tilesOf(answerer)
            answerer.boardAnswer?.press?.()
            await settled(answerer)
            await pressTile(answerer, second)
            const sent = lastByUser(table)
            expect(sent).toMatchObject({ type: ActionType.AnswerStarve, royalImmunity: true })
            expect(sent && 'wildTiles' in sent ? sent.wildTiles : []).toHaveLength(1)
        })

        it('2, 6 Undo, or the chip pressed again, takes the ask back, and answers nothing', async () => {
            const table = await twoTiles()
            const { answerer } = table
            for (const takeBack of [
                () => undo(answerer),
                () => Promise.resolve(answerer.boardAnswer?.press?.())
            ]) {
                answerer.boardAnswer?.press?.()
                await settled(answerer)
                expect(tilesGlowing(answerer)).toHaveLength(2)
                await takeBack()
                flushSync()
                expect(tilesGlowing(answerer)).toEqual([])
            }
            expect(answerer.answerStarve.value('cover') ?? []).toHaveLength(0)
            expect(lastByUser(table)?.type).toBe(ActionType.StarveThePeople)
        })

        it('3 with nothing pressed, no stage is there to pop', async () => {
            const { answerer } = await askedToAnswerStarve(['defend', 'tax'], (state, other) => {
                holdFood(state, other, 0)
                giveTile(state, other)
            })
            expect(answerer.answerStarve.hasManual).toBe(false)
            expect(answerer.answerStarve.localSelection.undo()).toBe(false)
        })

        it('4 a stage out of the order throws', () => {
            const draft = new StagedDraft<AnswerStarveValues>(
                AnswerStarveStageOrder.filter((stage) => stage !== 'cover')
            )
            expect(() => {
                draft.set('cover', [])
            }).toThrow(OutOfOrder)
        })
    })
})

/** R-4.4.4 */
async function overLimit(
    arrange?: (state: HydratedFeudumGameState, seat: string) => void,
    kept: ActionCardKind = 'move'
) {
    const table = hold(
        await seatedAtCards(['tax', kept], (state, { seat }) => {
            holdFood(state, seat, 1)
            for (const writId of [
                'writ.mandate.5',
                'writ.mandate.2',
                'writ.mandate.4',
                'writ.mandate.7'
            ] as const) {
                holdWrit(state, seat, writId)
            }
            arrange?.(state, seat)
        })
    )
    const { session } = table
    session.pressTurnCard('tax')
    flushSync()
    await session.forfeitTurnCard()
    await settled(session)
    expect(session.gameState.machineState).toBe(MachineState.DiscardingWrits)
    return table
}

const tabbed = (session: FeudumGameSession) =>
    session.mat?.writs.filter(({ discard }) => discard) ?? []

async function pressTab(session: FeudumGameSession, writId: WritId) {
    const writ = tabbed(session).find((one) => one.writId === writId)
    assertExists(writ, 'R-4.4.4 The writ has its discard')
    await session.pressDraftChoice({ press: writ.discard })
    await settled(session)
}

describe('R-4.4.4 The writ limit', () => {
    it('S52 "Discard 1" is a screen reader’s alone; a tab’s press sends that writ, and the turn passes', async () => {
        const table = await overLimit()
        const { session, seat } = table
        expect(session.writsOverLimit).toBe(1)
        expect(session.mapVeiled).toBe(true)
        expect(tabbed(session)).toHaveLength(4)
        const lines = session.actionPanel.blocks.map((block) =>
            block.kind === 'line' && block.role === 'spoken' ? block.text : block.kind
        )
        expect(lines).toEqual(['Discard 1'])
        const count = table.host.actions.length
        await pressTab(session, 'writ.mandate.2')
        expect(
            table.host.actions.slice(count).filter(({ source }) => source === ActionSource.User)
        ).toEqual([
            expect.objectContaining({ type: ActionType.DiscardWrit, writId: 'writ.mandate.2' })
        ])
        expect(session.gameState.getPlayerState(seat).writCount).toBe(3)
        expect(session.gameState.machineState).not.toBe(MachineState.DiscardingWrits)
        expect(session.writsOverLimit).toBeUndefined()
        expect(session.mapVeiled).toBe(false)
    })

    it('S52 two over: one discard leaves the rest, each still with its tab', async () => {
        const { session } = await overLimit((state, seat) => {
            holdWrit(state, seat, 'writ.mandate.8')
        })
        expect(session.writsOverLimit).toBe(2)
        await pressTab(session, 'writ.mandate.8')
        expect(session.writsOverLimit).toBe(1)
        expect(tabbed(session)).toHaveLength(4)
    })

    it('R-4.4.4 a tab whose discard the host refuses is no pick left for Undo or for the next press', async () => {
        const table = await overLimit()
        const { session } = table
        const count = table.host.actions.length
        table.host.refuseNext()
        await pressTab(session, 'writ.mandate.4')
        expect(tabbed(session)).toHaveLength(4)
        expect(session.atWill.hasManual).toBe(false)
        await raiseWrit(session, 'writ.mandate.5')
        expect(table.host.actions).toHaveLength(count)
    })

    it('S52 playing a mandate from the hand’s place instead also brings it to 3', async () => {
        const table = await overLimit()
        const { session, seat } = table
        await raiseWrit(session, 'writ.mandate.5')
        expect(session.writsOverLimit).toBe(1)
        expect(tabbed(session)).toHaveLength(4)
        await pressMat(session, halfOf(session, 'writ.mandate.5.alt.1').press)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.PlayMandate,
            writId: 'writ.mandate.5'
        })
        expect(session.gameState.getPlayerState(seat).writCount).toBe(3)
    })

    it('R-4.4.4 a tab beside a raised writ sends its own writ, not the raised one', async () => {
        const table = await overLimit()
        const { session } = table
        await raiseWrit(session, 'writ.mandate.5')
        await pressTab(session, 'writ.mandate.4')
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.DiscardWrit,
            writId: 'writ.mandate.4'
        })
        expect(session.mat?.writs.map(({ writId }) => writId)).toContain('writ.mandate.5')
    })

    it('R-X.1 reads only in DiscardingWrits and only for the holder', async () => {
        const table = await overLimit()
        const other = await table.host.openSeat(table.other)
        await settled(other)
        expect(other.writsOverLimit).toBeUndefined()
        expect(other.mapVeiled).toBe(false)
        await table.session.history.goToPreviousAction()
        await settled(table.session)
        expect(table.session.writsOverLimit).toBeUndefined()
        expect(tabbed(table.session)).toEqual([])
    })

    it('R-4.4.4 in PlayingCards a writ has no tab at rest, and the map is lit', async () => {
        const { session } = hold(
            await seatedAtCards(['tax', 'move'], (state, { seat }) => {
                holdWrit(state, seat, 'writ.mandate.5')
            })
        )
        expect(session.gameState.machineState).toBe(MachineState.PlayingCards)
        expect(session.writsOverLimit).toBeUndefined()
        expect(tabbed(session)).toEqual([])
        expect(session.mapVeiled).toBe(false)
    })

    it('R-4.4.4, R-4.4-H1 with a tile that could pay for the next card, the limit comes first: no tile pays, and a tab sends the discard alone', async () => {
        const table = await overLimit((state, seat) => {
            returnGoods(state, seat)
            giveTile(state, seat)
        }, 'migrate')
        const { session } = table
        const tiles = [...session.gameState.getPlayerState(table.seat).regionTiles]
        expect(tiles).toHaveLength(1)
        expect(session.turnPanel?.flow).toBeUndefined()
        expect(tilesGlowing(session)).toEqual([])
        const count = table.host.actions.length
        await pressTab(session, 'writ.mandate.4')
        expect(
            table.host.actions.slice(count).filter(({ source }) => source === ActionSource.User)
        ).toMatchObject([{ type: ActionType.DiscardWrit, writId: 'writ.mandate.4' }])
        expect(session.gameState.getPlayerState(table.seat).regionTiles).toEqual(tiles)
    })

    it('R-4.4.4, R-4.4-H1 a mandate raised there and short of two goods: one tile staged goes with a tab’s press, and two send it', async () => {
        const arranged = () =>
            overLimit((state, seat) => {
                returnGoods(state, seat)
                giveTile(state, seat)
                giveTile(state, seat)
            })
        const HalfB = 'writ.mandate.5.alt.2'
        const picked = async ({ session, seat }: SeatTable) => {
            await raiseWrit(session, 'writ.mandate.5')
            await pressMat(session, halfOf(session, HalfB).press)
            const tiles = session.gameState.getPlayerState(seat).regionTiles
            expect(tilesGlowing(session)).toEqual(tiles)
            await pressTile(session, tiles[0])
            return tiles
        }

        const discards = await arranged()
        const tiles = await picked(discards)
        await pressTab(discards.session, 'writ.mandate.4')
        expect(lastByUser(discards)).toMatchObject({ type: ActionType.DiscardWrit })
        expect(discards.session.gameState.getPlayerState(discards.seat).regionTiles).toEqual(tiles)
        expect(discards.session.atWill.hasManual).toBe(false)
        discards.host.close()

        const plays = await arranged()
        const [first, second] = await picked(plays)
        await pressTile(plays.session, second)
        expect(lastByUser(plays)).toMatchObject({
            type: ActionType.PlayMandate,
            alternative: HalfB,
            wildTiles: [{ tileId: first }, { tileId: second }]
        })
        expect(plays.session.writsOverLimit).toBeUndefined()
        expect(plays.session.gameState.machineState).toBe(MachineState.PlayingCards)
    })

    it('Contract, At-will actions: a vessel picked there lights the map for its pawn, and its Undo darkens it', async () => {
        const table = await overLimit((state, seat) => {
            threePawns(state, seat)
            giveVessel(state, seat, 'ship')
        })
        const { session } = table
        const vessel = session.ownPlate?.cells.find(({ kind }) => kind === 'vessel')
        assertExists(vessel?.choice, 'R-4.2.2 The vessel may be placed at the limit')
        await pressDraft(session, vessel.choice)
        expect(session.mapVeiled).toBe(false)
        const count = table.host.actions.length
        await session.undo()
        expect(table.host.actions).toHaveLength(count)
        expect(session.mapVeiled).toBe(true)
    })
})

describe('R-4.10 Nourish', () => {
    function pawnsOf(session: FeudumGameSession) {
        const pawns = session.nourishPanel?.pawns
        assertExists(pawns, 'R-4.10 The seat nourishes')
        return pawns
    }

    const feeding = (session: FeudumGameSession) =>
        pawnsOf(session).map(({ answer }) => answer?.feed)

    async function feed(session: FeudumGameSession, pawn: number, way: Feed) {
        await session.pressFeed(pawnsOf(session)[pawn].n, way)
        await settled(session)
    }

    async function feedAll(session: FeudumGameSession, ...ways: readonly Feed[]) {
        const pawns = pawnsOf(session)
        for (const [index, way] of ways.entries()) {
            await session.pressFeed(pawns[index].n, way)
        }
        await settled(session)
    }

    const litWays = (session: FeudumGameSession, pawn = 0) =>
        pawnsOf(session)
            [pawn].ways.filter(({ spent }) => !spent)
            .map((way) => way.feed)

    const waysOf = (session: FeudumGameSession, pawn = 0) =>
        pawnsOf(session)[pawn].ways.map((way) => way.feed)

    const rolesOf = ({ boardOffer }: FeudumGameSession, playerId: string) =>
        [...boardOffer.targets].flatMap(([target, { role }]) =>
            target.startsWith(`pawn:${playerId}:`) ? [role] : []
        )

    const sent = ({ host }: SeatTable) =>
        host.actions.filter(({ type }) => type === ActionType.Nourish).length

    const shownFood = (session: FeudumGameSession) =>
        session.ownPlate?.cells.find(({ key }) => key === 'good:food')?.shown

    const barrelOf = (session: FeudumGameSession, playerId: string) =>
        session.shownState.getPlayerState(playerId).barrel

    const feeders = (session: FeudumGameSession) =>
        (session.ownPlate?.cells ?? []).flatMap((cell) => (cell.kind === 'tile' ? [cell.pays] : []))

    const brought = (session: FeudumGameSession) => feeders(session).map((pays) => pays?.brings)

    async function pressTile(session: FeudumGameSession, tile = 0) {
        const pays = feeders(session)[tile]
        assertExists(pays, 'R-4.3.3 The tile takes a press')
        await session.pressTilePays(pays)
        await settled(session)
    }

    async function bring(session: FeudumGameSession, good: 'food' | 'sulfur', tile = 0) {
        await pressTile(session, tile)
        const choice = session.ownPlate?.goods?.find((one) => one.good === good)
        if (choice) {
            await session.pressDraftChoice(choice)
        }
        await settled(session)
        expect(brought(session)[tile]).toBe(good)
    }

    it('S53 no meal is filled in: every hungry pawn is lit with its ways, and nothing is sent', async () => {
        const table = hold(await atScarceNourishing())
        const { session, seat } = table
        expect(session.gameState.machineState).toBe(MachineState.Nourishing)
        expect(session.nourish.hasManual).toBe(false)
        expect(feeding(session)).toEqual([undefined, undefined, undefined])
        expect(rolesOf(session, seat)).toEqual(['lit', 'lit', 'lit'])
        for (const pawn of [0, 1, 2]) {
            expect(litWays(session, pawn)).toEqual(['food', 'wine', 'unfed'])
        }
        const [first] = pawnsOf(session)
        expect(first.name).toBe(`${first.character} at ${spaceLabel(first.spaceId)}`)
        expect(sent(table)).toBe(0)
    })

    it('S53 each press answers one pawn, and the press that answers the last sends them all', async () => {
        const table = hold(await atScarceNourishing())
        const { session, seat } = table
        const pawns = pawnsOf(session)
        await feed(session, 1, 'food')
        await feed(session, 2, 'wine')
        expect(feeding(session)).toEqual([undefined, 'food', 'wine'])
        expect(rolesOf(session, seat)).toEqual(['lit', 'picked', 'picked'])
        expect(sent(table)).toBe(0)
        await feed(session, 0, 'unfed')
        expect(sent(table)).toBe(1)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.Nourish,
            unfed: [pawns[0].n],
            wineFed: [pawns[2].n],
            metadata: { foodFed: [pawns[1].n] }
        })
        expect(session.nourishPanel).toBeUndefined()
    })

    it('R-4.10-H3 any pawn may be the one that goes home, and no more than the seat is short of', async () => {
        for (const home of [0, 1, 2]) {
            const table = hold(await atScarceNourishing())
            const { session, seat } = table
            const { n } = pawnsOf(session)[home]
            await feed(session, home, 'unfed')
            const others = [0, 1, 2].filter((index) => index !== home)
            for (const index of others) {
                expect(litWays(session, index)).toEqual(['food', 'wine'])
            }
            expect(rolesOf(session, seat).filter((role) => role === 'leaving')).toHaveLength(1)
            await feed(session, others[0], 'wine')
            await feed(session, others[1], 'food')
            expect(lastByUser(table)).toMatchObject({ type: ActionType.Nourish, unfed: [n] })
        }
    })

    it('R-4.10-H3 a seat with enough sends none home; food is dark once other pawns have it', async () => {
        const { session } = hold(
            await atNourishing((state, { seat }) => {
                threePawns(state, seat)
                holdFood(state, seat, 2)
                fillBarrel(state, seat, 1)
            })
        )
        expect(waysOf(session)).toEqual(['food', 'wine', 'unfed'])
        expect(litWays(session)).toEqual(['food', 'wine'])
        await feedAll(session, 'food', 'food')
        expect(litWays(session, 2)).toEqual(['wine'])
        expect(feeding(session)).toEqual(['food', 'food', undefined])
    })

    it('R-4.10.2 a tab has no barrel with none in the barrel, and no food with none held', async () => {
        const dry = hold(
            await atNourishing((state, { seat }) => {
                threePawns(state, seat)
                holdFood(state, seat, 2)
            })
        )
        expect(waysOf(dry.session)).toEqual(['food', 'unfed'])
        const none = hold(
            await atNourishing((state, { seat }) => {
                threePawns(state, seat)
                holdFood(state, seat, 0)
                fillBarrel(state, seat, 1)
            })
        )
        expect(waysOf(none.session)).toEqual(['wine', 'unfed'])
    })

    it('R-4.10.2, R-4.10-H3 wine says what it does; every way names its pawn', async () => {
        const { session } = hold(await atScarceNourishing())
        for (const { name, ways } of pawnsOf(session)) {
            expect(ways.map(({ label }) => label)).toEqual([
                `Food for the ${name}`,
                `Wine for the ${name}: fed this round and the next, no strength while drunk`,
                `Send the ${name} home`
            ])
        }
    })

    it('Contract, The own plate: each press takes its food or sulfur, for this seat’s eyes alone', async () => {
        const table = hold(await atScarceNourishing())
        const { session, seat } = table
        const other = await table.host.openSeat(table.other)
        await settled(other)
        const seen = () => [
            JSON.stringify(other.seatPanel(seat)),
            JSON.stringify(other.ownPlate),
            JSON.stringify([...other.boardOffer.targets]),
            barrelOf(other, seat)
        ]
        const before = seen()
        expect([shownFood(session), barrelOf(session, seat)]).toEqual(['1', 1])
        await feed(session, 0, 'food')
        expect([shownFood(session), barrelOf(session, seat)]).toEqual(['0', 1])
        await feed(session, 1, 'wine')
        expect([shownFood(session), barrelOf(session, seat)]).toEqual(['0', 0])
        expect(seen()).toEqual(before)
        await session.undo()
        expect([shownFood(session), barrelOf(session, seat)]).toEqual(['0', 1])
        await session.undo()
        expect([shownFood(session), barrelOf(session, seat)]).toEqual(['1', 1])
        expect(session.gameState.getPlayerState(seat).goods.food).toBe(1)
        expect(seen()).toEqual(before)
    })

    it('Contract, Pick conventions: an answered pawn pressed again is asked again, and the last answer is sent', async () => {
        const table = hold(await atScarceNourishing())
        const { session, seat } = table
        const pawns = pawnsOf(session)
        await feedAll(session, 'food', 'wine')
        await session.pressBoardTarget(pawnTarget(seat, pawns[0].n))
        await settled(session)
        expect(feeding(session)).toEqual([undefined, 'wine', undefined])
        expect(shownFood(session)).toBe('1')
        await feed(session, 0, 'unfed')
        await feed(session, 2, 'food')
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.Nourish,
            unfed: [pawns[0].n],
            wineFed: [pawns[1].n],
            metadata: { foodFed: [pawns[2].n] }
        })
    })

    it('R-4.10.1 while the answers are on their way no press changes them', async () => {
        const table = hold(await atScarceNourishing())
        const { session } = table
        const pawns = pawnsOf(session)
        await feedAll(session, 'food', 'wine')
        const lands = holdNextSend(session)
        const sending = session.pressFeed(pawns[2].n, 'unfed')
        flushSync()
        session.askAgain(pawns[0].n)
        await session.pressFeed(pawns[0].n, 'unfed')
        flushSync()
        expect(feeding(session)).toEqual(['food', 'wine', 'unfed'])
        lands()
        await sending
        await settled(session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.Nourish,
            unfed: [pawns[2].n],
            wineFed: [pawns[1].n]
        })
    })

    it('Undo goes back one pawn at a time, a pawn answered twice by its last answer, and undoes no action', async () => {
        const table = hold(await atScarceNourishing())
        const { session, seat } = table
        const count = table.host.actions.length
        await feedAll(session, 'food', 'wine')
        session.askAgain(pawnsOf(session)[0].n)
        await feed(session, 0, 'unfed')
        expect(feeding(session)).toEqual(['unfed', 'wine', undefined])
        await session.undo()
        expect(feeding(session)).toEqual([undefined, 'wine', undefined])
        await session.undo()
        expect(feeding(session)).toEqual([undefined, undefined, undefined])
        expect(session.nourish.hasManual).toBe(false)
        expect(session.nourish.localSelection.undo()).toBe(false)
        expect(rolesOf(session, seat)).toEqual(['lit', 'lit', 'lit'])
        expect(table.host.actions).toHaveLength(count)
    })

    it('a press on a hungry pawn itself, or a way none is left for, changes nothing', async () => {
        const { session, seat } = hold(await atScarceNourishing())
        await session.pressBoardTarget(pawnTarget(seat, pawnsOf(session)[0].n))
        expect(session.nourish.hasManual).toBe(false)
        await feedAll(session, 'food', 'food')
        expect(feeding(session)).toEqual(['food', undefined, undefined])
    })

    it('R-4.10.2 a pawn whose wine still feeds it is not asked about', async () => {
        const { session, seat } = hold(
            await atNourishing((state, { seat: playerId }) => {
                threePawns(state, playerId)
                holdFood(state, playerId, 1)
                const pawn = state.getPlayerState(playerId).pawns.find(({ spaceId }) => spaceId)
                assertExists(pawn, 'R-4.1 A pawn stands on the board')
                pawn.wine = 'drunk'
                state.supply.haversack.sulfur -= 1
            })
        )
        const drunk = session.gameState.getPlayerState(seat).pawns.find(({ wine }) => wine)
        expect(pawnsOf(session)).toHaveLength(2)
        expect(pawnsOf(session).some(({ n }) => n === drunk?.n)).toBe(false)
        expect(rolesOf(session, seat)).toEqual(['lit', 'lit'])
    })

    /** R-4.3.3 Three pawns, no sulfur in the barrel. */
    const shortOf = (food: number, tiles: number) =>
        atNourishing((state, { seat }) => {
            threePawns(state, seat)
            holdFood(state, seat, food)
            for (let tile = 0; tile < tiles; tile += 1) {
                giveTile(state, seat)
            }
        })

    it('R-4.3.3 short with a tile that could bring either: a press asks which, food feeds one more pawn, and the last press sends it', async () => {
        const table = hold(await shortOf(1, 1))
        const { session } = table
        const [tileId] = session.gameState.getPlayerState(table.seat).regionTiles
        expect(feeders(session)).toMatchObject([
            { label: `${tileName(tileId)} tile brings food, wine or another good`, asking: false }
        ])
        expect(session.ownPlate?.goods).toBeUndefined()
        await pressTile(session)
        expect(feeders(session)).toMatchObject([{ asking: true }])
        const { haversack } = session.gameState.supply
        const spent = (['saltpeter', 'sulfur', 'iron', 'wood'] as const).map((good) => ({
            good,
            label: `${good} ${haversack[good]}, for your supply`
        }))
        expect(session.ownPlate?.goods).toMatchObject([
            { good: 'food', feeds: true, label: `food ${haversack.food}, to feed a pawn` },
            {
                good: 'sulfur',
                feeds: true,
                intoBarrel: true,
                label: 'Into the barrel, to feed a pawn'
            },
            ...spent
        ])
        expect(session.ownPlate?.goods?.filter(({ feeds }) => feeds)).toHaveLength(2)
        expect(waysOf(session)).toEqual(['food', 'unfed'])
        expect(sent(table)).toBe(0)
        await session.undo()
        expect(session.ownPlate?.goods).toBeUndefined()
        expect(session.nourish.hasManual).toBe(false)

        await feedAll(session, 'food', 'unfed')
        expect(litWays(session, 2)).toEqual(['unfed'])
        await bring(session, 'food')
        expect(session.ownPlate?.goods).toBeUndefined()
        expect(feeders(session)).toMatchObject([
            { label: `${tileName(tileId)} tile pays 1 food`, brings: 'food' }
        ])
        expect(feeding(session)).toEqual(['food', 'unfed', undefined])
        expect(litWays(session, 2)).toEqual(['food'])
        expect(sent(table)).toBe(0)
        await feed(session, 2, 'food')
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.Nourish,
            wildTiles: [{ tileId, good: 'food' }]
        })
        expect(sent(table)).toBe(1)
    })

    const iron = (session: FeudumGameSession) => {
        const choice = session.ownPlate?.goods?.find(({ good }) => good === 'iron')
        assertExists(choice, 'R-4.4-H1 The tile could go for iron')
        return choice
    }
    const spends = ({ host }: SeatTable) =>
        host.actions.filter(({ type }) => type === ActionType.SpendRegionTile).length

    it('R-4.4-H1 a good for the supply pressed while the table is busy sends nothing, and stays on no tile for a later press to send', async () => {
        const table = hold(await shortOf(1, 1))
        const { session } = table
        await pressTile(session)
        vi.spyOn(session, 'applyAction').mockImplementationOnce(async () => {})
        await session.pressDraftChoice(iron(session))
        await settled(session)
        expect(session.atWill.hasManual).toBe(false)
        const food = session.ownPlate?.goods?.find(({ good }) => good === 'food')
        assertExists(food, 'R-4.3.3 The tile still asks')
        await session.pressDraftChoice(food)
        await settled(session)
        expect(spends(table)).toBe(0)
        expect(brought(session)).toEqual(['food'])
    })

    it('R-4.4-H1 the same where the seat decides something else as the send comes back: nothing waits on the tile', async () => {
        const { session } = hold(await shortOf(1, 1))
        await pressTile(session)
        const { atWill } = session
        const reads = vi.spyOn(atWill, 'value')
        vi.spyOn(session, 'applyAction').mockImplementationOnce(async () => {
            reads.mockReturnValue(undefined)
        })
        await session.pressDraftChoice(iron(session))
        reads.mockRestore()
        await settled(session)
        expect(atWill.hasManual).toBe(false)
        expect(atWill.sendsNow).toBeUndefined()
    })

    it('R-4.4-H1 a good for the supply that is refused once it shows, a pawn answered and a tile brought: the answers stand, and the good is on no tile', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const table = hold(await shortOf(1, 2))
        const { session, seat, host } = table
        const held = () => session.gameState.getPlayerState(seat).regionTiles.length
        await feed(session, 0, 'food')
        await bring(session, 'food')
        await pressTile(session, 1)
        host.refuseNext()
        const sending = session.pressDraftChoice(iron(session))
        for (let turn = 0; turn < 100 && held() === 2; turn += 1) {
            await Promise.resolve()
        }
        expect(held()).toBe(1)
        await sending
        await settled(session)
        expect([spends(table), held()]).toEqual([0, 2])
        expect(session.atWill.hasManual).toBe(false)
        expect(session.atWill.sendsNow).toBeUndefined()
        expect(feeding(session)).toEqual(['food', undefined, undefined])
        expect(brought(session)).toEqual(['food', undefined])
    })

    it('R-4.4-H1 a good for the supply after a pawn is answered and a tile brought: both are asked again, and Undo gives back the tile, not them', async () => {
        const table = hold(await shortOf(1, 2))
        const { session, seat } = table
        const held = () => session.gameState.getPlayerState(seat).regionTiles.length
        await feed(session, 0, 'food')
        await bring(session, 'food')
        expect(feeding(session)).toEqual(['food', undefined, undefined])
        await pressTile(session, 1)
        await session.pressDraftChoice(iron(session))
        await settled(session)
        expect([spends(table), held()]).toEqual([1, 1])
        expect(feeding(session)).toEqual([undefined, undefined, undefined])
        expect(brought(session)).toEqual([undefined])
        await session.undo()
        await settled(session)
        expect([spends(table), held()]).toEqual([0, 2])
        expect(feeding(session)).toEqual([undefined, undefined, undefined])
        expect(brought(session)).toEqual([undefined, undefined])
    })

    it('R-4.10.2 a tile that brings wine puts a barrel on every open tab, for one pawn', async () => {
        const table = hold(await shortOf(1, 1))
        const { session } = table
        await feed(session, 0, 'food')
        expect(waysOf(session, 1)).toEqual(['food', 'unfed'])
        await bring(session, 'sulfur')
        expect(waysOf(session, 1)).toEqual(['food', 'wine', 'unfed'])
        expect(litWays(session, 1)).toEqual(['wine', 'unfed'])
        expect(litWays(session, 2)).toEqual(['wine', 'unfed'])
        const drinker = pawnsOf(session)[2].n
        await feed(session, 2, 'wine')
        expect(litWays(session, 1)).toEqual(['unfed'])
        await feed(session, 1, 'unfed')
        expect(lastByUser(table)).toMatchObject({
            wineFed: [drinker],
            wildTiles: [{ good: 'sulfur', sulfurToBarrel: true }]
        })
    })

    it('R-4.3.3, R-4.4-H1 a seat with no food and no wine spends a tile for iron at once, every pawn still to answer', async () => {
        const table = hold(await shortOf(0, 1))
        const { session, seat } = table
        const [tileId] = session.gameState.getPlayerState(seat).regionTiles
        await pressTile(session)
        await pressDraft(
            session,
            session.ownPlate?.goods?.find(({ good }) => good === 'iron')
        )
        await settled(session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.SpendRegionTile,
            tileId,
            good: 'iron'
        })
        const { goods, regionTiles } = session.gameState.getPlayerState(seat)
        expect([goods.iron, regionTiles]).toEqual([1, []])
        expect(session.ownPlate?.goods).toBeUndefined()
        expect(session.nourish.open).toHaveLength(3)
        expect(sent(table)).toBe(0)
        await session.undo()
        await settled(session)
        expect(session.gameState.getPlayerState(seat).regionTiles).toEqual([tileId])
    })

    it('R-4.3.3 with no good but food left in the haversack a tile brings it at one press, and asks nothing', async () => {
        const { session } = hold(
            await atNourishing((state, { seat }) => {
                threePawns(state, seat)
                holdFood(state, seat, 1)
                giveTile(state, seat)
                foodAloneLeft(state, seat)
            })
        )
        expect(feeders(session)).toMatchObject([
            { label: expect.stringMatching(/ tile pays 1 food$/) }
        ])
        await pressTile(session)
        expect(session.ownPlate?.goods).toBeUndefined()
        expect(brought(session)).toEqual(['food'])
    })

    it('R-4.3.3 a tile taken off asks again of the pawn it fed, not of the one fed from the plate', async () => {
        const { session } = hold(await shortOf(1, 1))
        await bring(session, 'food')
        await feedAll(session, 'food', 'food')
        expect(feeding(session)).toEqual(['food', 'food', undefined])
        await pressTile(session)
        expect(brought(session)).toEqual([undefined])
        expect(feeding(session)).toEqual(['food', undefined, undefined])
        expect(litWays(session, 1)).toEqual(['unfed'])
    })

    it('R-4.10.1 a tile whose good a pawn has eaten lies empty, and has it again once that pawn is asked anew; the plate’s count is the seat’s own', async () => {
        const { session } = hold(await shortOf(1, 1))
        await bring(session, 'food')
        expect(feeders(session)[0]?.eaten).toBeUndefined()
        await feed(session, 0, 'food')
        expect(shownFood(session)).toBe('0')
        expect(feeders(session)[0]?.eaten).toBeUndefined()
        await feed(session, 1, 'food')
        expect(feeders(session)).toMatchObject([{ brings: 'food', eaten: true }])
        session.askAgain(pawnsOf(session)[0].n)
        expect(shownFood(session)).toBe('1')
        expect(feeders(session)[0]?.eaten).toBe(true)
        session.askAgain(pawnsOf(session)[1].n)
        expect(feeders(session)[0]?.eaten).toBeUndefined()
        expect(brought(session)).toEqual(['food'])
    })

    it('R-4.3-H3 the cover stops at the shortfall: once a tile feeds the pawn, no other pays', async () => {
        const table = hold(await shortOf(2, 2))
        const { session } = table
        const tiles = session.gameState.getPlayerState(table.seat).regionTiles
        expect(tiles).toHaveLength(2)
        expect(feeders(session).filter(Boolean)).toHaveLength(2)
        await bring(session, 'food')
        expect(feeders(session)).toMatchObject([{ brings: 'food' }, undefined])
        await feedAll(session, 'food', 'food', 'food')
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.Nourish,
            wildTiles: [{ tileId: tiles[0], good: 'food' }]
        })
    })

    it('R-4.4-H1 once as many pawns go home as must, the seat is short no more: its tile is free for what it plays at will, and pays again once one is asked anew', async () => {
        const { session } = hold(await shortOf(2, 1))
        const plateTile = () => session.ownPlate?.cells.find(({ kind }) => kind === 'tile')
        expect(plateTile()?.pays).toBeDefined()
        await feed(session, 0, 'unfed')
        expect(plateTile()?.pays).toBeUndefined()
        expect(plateTile()?.choice?.label).toMatch(/^Spend /)
        session.askAgain(pawnsOf(session)[0].n)
        expect(plateTile()?.pays).toBeDefined()
    })

    it('R-4.3.3 a tile staged at will is let go as the seat falls short again: it feeds first, and is not staged once that is over', async () => {
        const { session } = hold(await shortOf(2, 1))
        await feed(session, 0, 'unfed')
        await pressPlate(session, 'tile')
        expect(session.ownPlate?.goods?.length).toBeGreaterThan(0)
        session.askAgain(pawnsOf(session)[0].n)
        expect(feeders(session)[0]?.press).toBeDefined()
        expect(session.ownPlate?.goods).toBeUndefined()
        expect(session.atWill.hasManual).toBe(false)
        await feed(session, 0, 'unfed')
        expect(session.ownPlate?.goods).toBeUndefined()
    })

    /** R-4.4.2 The seat's one food, and its first tile for the wood. */
    async function payMandateWithTile({ session, seat }: SeatTable) {
        const [tileId] = session.gameState.getPlayerState(seat).regionTiles
        await raiseWrit(session, 'writ.mandate.5')
        await pressTile(session)
        await settled(session)
        expect(session.gameState.getPlayerState(seat).regionTiles).not.toContain(tileId)
    }

    const shortWithMandate = () =>
        atNourishing((state, { seat }) => {
            threePawns(state, seat)
            holdFood(state, seat, 1)
            giveTile(state, seat)
            holdWrit(state, seat, 'writ.mandate.5')
        })

    it('R-4.3.3, R-4.4.2 a tile brought to feed and then spent on a mandate: every pawn is asked afresh, and the last answer sends', async () => {
        const table = hold(await shortWithMandate())
        const { session } = table
        await bring(session, 'food')
        await feedAll(session, 'food', 'food')
        await payMandateWithTile(table)
        expect(lastByUser(table)?.type).toBe(ActionType.PlayMandate)
        expect(feeding(session)).toEqual([undefined, undefined, undefined])
        await feedAll(session, 'unfed', 'unfed', 'unfed')
        expect(sent(table)).toBe(1)
        expect(lastByUser(table)).not.toHaveProperty('wildTiles')
    })

    it('R-4.3.3, R-4.4.2 a tile spent on a mandate while it asks which good asks no more', async () => {
        const table = hold(await shortWithMandate())
        const { session } = table
        await pressTile(session)
        expect(session.ownPlate?.goods).toHaveLength(6)
        await payMandateWithTile(table)
        expect(session.ownPlate?.goods).toBeUndefined()
        expect(session.nourish.hasManual).toBe(false)
    })

    it('R-4.10-H3 one sent home, then a tile that feeds one more: only as many go home as still must', async () => {
        const { session } = hold(await shortOf(1, 1))
        await feed(session, 0, 'unfed')
        expect(litWays(session, 1)).toContain('unfed')
        await bring(session, 'food')
        expect(feeding(session)).toEqual(['unfed', undefined, undefined])
        expect(litWays(session, 1)).toEqual(['food'])
        expect(litWays(session, 2)).toEqual(['food'])
    })

    it('R-4.3.3 a seat with food for every pawn is asked for no tile', async () => {
        const { session } = hold(
            await atNourishing((state, { seat }) => {
                threePawns(state, seat)
                holdFood(state, seat, 3)
                fillBarrel(state, seat, 1)
                giveTile(state, seat)
            })
        )
        expect(feeders(session)).toEqual([undefined])
    })

    it('S53 another seat has no panel and no row, and the band names who still feeds; History View none', async () => {
        const table = hold(await atScarceNourishing())
        const other = await table.host.openSeat(table.other)
        await settled(other)
        expect(other.nourishPanel).toBeUndefined()
        expect(other.bandWaiting).toEqual([table.seat])
        expect(table.session.bandWaiting).toBeUndefined()
        expect(table.session.isMyTurn).toBe(true)
        await table.session.history.goToPreviousAction()
        await settled(table.session)
        expect(table.session.nourishPanel).toBeUndefined()
    })

    describe('R-4.10-H4 two seats at once', () => {
        const together = () =>
            atNourishingTogether((state, { seat, other }) => {
                for (const playerId of [seat, other]) {
                    threePawns(state, playerId)
                    holdFood(state, playerId, 1)
                    fillBarrel(state, playerId, 1)
                }
            })

        function watcherOf(table: SeatTable): string {
            const watcher = table.host.order.find(
                (playerId) => playerId !== table.seat && playerId !== table.other
            )
            assertExists(watcher, 'A third seat watches')
            return watcher
        }

        it("each seat deciding has its own panel at once, and one's send keeps the other's draft", async () => {
            const table = hold(await together())
            const { session } = table
            const other = await table.host.openSeat(table.other)
            await settled(other)
            expect(session.nourishPanel).toBeDefined()
            expect(other.nourishPanel).toBeDefined()
            await feed(session, 0, 'unfed')

            await feedAll(other, 'food', 'wine', 'unfed')
            await settled(session)

            expect(lastByUser(table)).toMatchObject({
                type: ActionType.Nourish,
                playerId: table.other,
                simultaneousGroupId: nourishGroup(session.gameState)
            })
            expect(other.nourishPanel).toBeUndefined()
            expect(feeding(session)).toEqual(['unfed', undefined, undefined])
            const group = nourishGroup(session.gameState)
            await feed(session, 1, 'food')
            await feed(session, 2, 'wine')
            expect(lastByUser(table)).toMatchObject({
                type: ActionType.Nourish,
                playerId: table.seat,
                simultaneousGroupId: group
            })
        })

        it('Contract, Watching: the band names every seat still to feed, in turn order, none once it has sent', async () => {
            const table = hold(await together())
            const watcher = await table.host.openSeat(watcherOf(table))
            await settled(watcher)
            const [first, second] = table.host.order.filter(
                (playerId) => playerId === table.seat || playerId === table.other
            )
            expect(watcher.bandWaiting).toEqual([first, second])

            await feedAll(table.session, 'food', 'wine', 'unfed')
            await settled(watcher)

            const still = first === table.seat ? second : first
            expect(watcher.bandWaiting).toEqual([still])
            expect(table.session.bandWaiting).toEqual([still])
        })

        it("a hotseat serves each seat's panel in turn, each its own draft, never the last seat's", async () => {
            const table = hold(await together())
            const screen = await table.host.openHotseat()
            const [first, second] = table.host.state.activePlayerIds
            expect(screen.myPlayerId).toBe(first)

            await feedAll(screen, 'food', 'wine', 'unfed')

            expect(screen.myPlayerId).toBe(second)
            expect(feeding(screen)).toEqual([undefined, undefined, undefined])
            expect(screen.nourish.hasManual).toBe(false)
            expect(screen.nourish.tabled).toBeUndefined()
            expect(rolesOf(screen, second)).toEqual(['lit', 'lit', 'lit'])
        })

        it.each([
            ['shown', false],
            ['ended by a press', true]
        ])(
            'R-4.4-H5 on a shared screen the writs of a seat open as another feeds stay shut when that one’s turn to act comes round, the steps between %s',
            async (_, ended) => {
                const table = hold(
                    await atNourishingTogether((state, { seat, other }) => {
                        for (const playerId of [seat, other]) {
                            holdFood(state, playerId, 5)
                        }
                        holdWrit(state, seat, 'writ.mandate.4')
                        holdWrit(state, other, 'writ.mandate.5')
                    })
                )
                const screen = await table.host.openHotseat()
                const { stepSkip } = screen
                stepSkip.ended = ended
                vi.spyOn(stepSkip, 'settle').mockImplementation(() => {
                    stepSkip.ended = ended
                })
                const [first, second] = table.host.state.activePlayerIds
                await pressDraft(screen, screen.writsPressOf(second))
                expect(screen.theirWrits?.playerId).toBe(second)
                await feedAll(screen, 'food')
                expect(screen.myPlayerId).toBe(second)
                await feedAll(screen, 'food')
                expect(screen.gameState.machineState).toBe(MachineState.SelectingHands)
                expect(screen.myPlayerId).toBe(first)
                expect(screen.writsPressOf(second)?.open).toBe(false)
                expect(screen.theirWrits).toBeUndefined()
            }
        )

        it("R-4.4-H1 this seat's own at-will play starts its draft afresh, as another seat's send does not", async () => {
            const table = hold(
                await atNourishingTogether((state, { seat, other }) => {
                    for (const playerId of [seat, other]) {
                        threePawns(state, playerId)
                        holdFood(state, playerId, 1)
                        fillBarrel(state, playerId, 1)
                    }
                    giveTile(state, seat)
                })
            )
            const { session } = table
            await feed(session, 0, 'unfed')
            const [tileId] = session.gameState.getPlayerState(table.seat).regionTiles

            await table.host.send(table.seat, {
                type: ActionType.SpendRegionTile,
                tileId,
                good: 'food'
            })
            await settled(session)

            expect(session.nourish.hasManual).toBe(false)
            expect(feeding(session)).toEqual([undefined, undefined, undefined])
            expect(shownFood(session)).toBe('2')
        })

        /** R-4.3.3 `left` of each good in the haversack. */
        const shortWithTiles = (
            left: number,
            tiles = 1,
            { turnsIn = false, noOthers = false } = {}
        ) =>
            atNourishingTogether((state, { seat, other, host }) => {
                const watcher = host.order.find((id) => id !== seat && id !== other)
                assertExists(watcher, 'A third seat watches')
                for (const playerId of [seat, other]) {
                    threePawns(state, playerId)
                    holdFood(state, playerId, 0)
                    for (let tile = 0; tile < tiles; tile += 1) {
                        giveTile(state, playerId)
                    }
                }
                if (turnsIn) {
                    holdWrit(state, other, 'writ.mandate.7')
                    for (const good of ['iron', 'wood', 'food'] as const) {
                        giveGood(state, other, good)
                    }
                }
                const { goods } = state.getPlayerState(watcher)
                for (const good of ['food', 'sulfur'] as const) {
                    goods[good] += state.supply.haversack[good] - left
                    state.supply.haversack[good] = left
                }
                for (const good of noOthers ? (['saltpeter', 'iron', 'wood'] as const) : []) {
                    goods[good] += state.supply.haversack[good]
                    state.supply.haversack[good] = 0
                }
                state.recomputeRanks()
            })

        const nourishesSent = ({ host: game }: { readonly host: FeudumHost }) =>
            game.actions.filter(({ type }) => type === ActionType.Nourish)

        async function takeTheSulfur({ host: game, other, session }: SeatTable) {
            const [tileId] = game.state.players.find(({ playerId }) => playerId === other)
                ?.regionTiles ?? [undefined]
            await game.send(other, { type: ActionType.SpendRegionTile, tileId, good: 'sulfur' })
            await settled(session)
        }

        async function giveItBack({ host: game, other, session }: SeatTable) {
            await game.send(other, {
                type: ActionType.PlayMandate,
                writId: 'writ.mandate.7',
                alternative: 'writ.mandate.7.alt.2'
            })
            await settled(session)
        }

        it("R-4.3.3, R-4.10-H4 another seat's send takes the haversack's last sulfur: the drafted tile comes off, its pawn is asked again, and nothing is sent", async () => {
            const table = hold(await shortWithTiles(1))
            const { session } = table
            const other = await table.host.openSeat(table.other)
            await settled(other)
            await bring(session, 'sulfur')
            await feed(session, 0, 'unfed')
            await feed(session, 1, 'wine')
            expect(feeding(session)).toEqual(['unfed', 'wine', undefined])

            await bring(other, 'sulfur')
            await feedAll(other, 'wine', 'unfed', 'unfed')
            await settled(session)

            expect(lastByUser(table)?.playerId).toBe(table.other)
            expect(brought(session)).toEqual([undefined])
            expect(feeding(session)).toEqual(['unfed', undefined, undefined])
            expect(waysOf(session, 1)).toEqual(['unfed'])
            expect(session.nourish.tabled).toBeUndefined()

            await session.undo()
            expect(feeding(session)).toEqual([undefined, undefined, undefined])
            expect(session.nourish.hasManual).toBe(false)
            expect(lastByUser(table)?.playerId).toBe(table.other)

            await feedAll(session, 'unfed', 'unfed', 'unfed')
            expect(lastByUser(table)).toMatchObject({
                type: ActionType.Nourish,
                playerId: table.seat,
                wineFed: []
            })
        })

        it('R-4.3.3, R-4.10-H4 another seat takes the last sulfur while this one is asked which good: the question offers it no more, to drink or to keep', async () => {
            const table = hold(await shortWithTiles(1))
            const { session } = table
            await pressTile(session)
            expect(session.ownPlate?.goods).toHaveLength(6)
            await takeTheSulfur(table)
            expect(session.ownPlate?.goods?.map(({ good }) => good)).toEqual([
                'food',
                'saltpeter',
                'iron',
                'wood'
            ])
            expect(brought(session)).toEqual([undefined])
        })

        it('R-4.3.3, R-4.10-H4 the same with no good but those two left: the question closes, and the tile brings food at a press', async () => {
            const table = hold(await shortWithTiles(1, 1, { noOthers: true }))
            const { session } = table
            await pressTile(session)
            expect(session.ownPlate?.goods?.map(({ good }) => good)).toEqual([
                'food',
                'sulfur',
                'sulfur'
            ])
            await takeTheSulfur(table)
            expect(session.ownPlate?.goods).toBeUndefined()
            expect(session.nourish.hasManual).toBe(false)
            await pressTile(session)
            expect(brought(session)).toEqual(['food'])
        })

        it('R-4.10-H4 that seat’s send is undone: as at any Undo the feeding is asked afresh, and nothing is sent', async () => {
            const table = hold(await shortWithTiles(1))
            const { session } = table
            const other = await table.host.openSeat(table.other)
            await settled(other)
            await bring(session, 'sulfur')
            await feed(session, 0, 'unfed')
            await feed(session, 1, 'wine')
            await bring(other, 'sulfur')
            await feedAll(other, 'wine', 'unfed', 'unfed')
            await settled(session)
            await other.undo()
            await settled(session)
            expect(session.gameState.activePlayerIds).toEqual([table.seat, table.other])
            expect(brought(session)).toEqual([undefined])
            expect(feeding(session)).toEqual([undefined, undefined, undefined])
            expect(nourishesSent(table)).toEqual([])
        })

        it('R-4.3.3, R-4.4.2 the sulfur comes back to the haversack: the tile and its meal stand again, and nothing is sent until this seat’s last press', async () => {
            const table = hold(await shortWithTiles(1, 1, { turnsIn: true }))
            const { session } = table
            await bring(session, 'sulfur')
            await feed(session, 0, 'unfed')
            await feed(session, 1, 'wine')
            await takeTheSulfur(table)
            expect(brought(session)).toEqual([undefined])
            expect(feeding(session)).toEqual(['unfed', undefined, undefined])
            await giveItBack(table)
            expect(brought(session)).toEqual(['sulfur'])
            expect(feeding(session)).toEqual(['unfed', 'wine', undefined])
            expect(nourishesSent(table)).toEqual([])
            const drinker = pawnsOf(session)[1].n
            await feed(session, 2, 'unfed')
            expect(nourishesSent(table)).toMatchObject([
                { playerId: table.seat, wineFed: [drinker] }
            ])
        })

        it('R-4.3.3 a pawn answered anew while the sulfur was gone keeps that answer once it is back', async () => {
            const table = hold(await shortWithTiles(1, 1, { turnsIn: true }))
            const { session } = table
            await bring(session, 'sulfur')
            await feed(session, 0, 'wine')
            await takeTheSulfur(table)
            await feed(session, 0, 'unfed')
            await feed(session, 1, 'unfed')
            await giveItBack(table)
            expect(brought(session)).toEqual([undefined])
            expect(feeding(session)).toEqual(['unfed', 'unfed', undefined])
            expect(nourishesSent(table)).toEqual([])
        })

        const unsent: readonly (readonly [
            string,
            (table: { readonly host: FeudumHost; readonly session: FeudumGameSession }) => void
        ])[] = [
            ['the host refuses', ({ host: game }) => game.refuseNext()],
            [
                'an undo vote holds back',
                ({ session }) =>
                    vi.spyOn(session, 'heldUpByUndoVote', 'get').mockReturnValueOnce(true)
            ]
        ]
        for (const [how, holdBack] of unsent) {
            it(`R-4.10-H4 a last press whose send ${how} is taken off: its pawn is asked again, and nothing goes out by itself`, async () => {
                vi.spyOn(console, 'error').mockImplementation(() => undefined)
                const table = hold(await shortWithTiles(1, 1, { turnsIn: true }))
                const { session } = table
                await bring(session, 'sulfur')
                await feed(session, 0, 'wine')
                await feed(session, 1, 'unfed')
                holdBack(table)
                await feed(session, 2, 'unfed')
                expect(nourishesSent(table)).toEqual([])
                expect(feeding(session)).toEqual(['wine', 'unfed', undefined])
                expect(litWays(session, 2)).toEqual(['unfed'])

                await takeTheSulfur(table)
                expect(feeding(session)).toEqual([undefined, 'unfed', undefined])
                await giveItBack(table)
                expect(brought(session)).toEqual(['sulfur'])
                expect(feeding(session)).toEqual(['wine', 'unfed', undefined])
                expect(nourishesSent(table)).toEqual([])

                await feed(session, 2, 'unfed')
                expect(nourishesSent(table)).toMatchObject([{ playerId: table.seat }])
            })
        }

        it('R-4.10-H3 a pawn sent home while the seat is short, then tiles that feed: it goes home still, and once no more need go no tile is asked for', async () => {
            const table = hold(await shortWithTiles(2, 2))
            const { session } = table
            await feed(session, 0, 'unfed')
            await bring(session, 'sulfur')
            expect(feeding(session)).toEqual(['unfed', undefined, undefined])
            expect(litWays(session, 1)).toEqual(['wine', 'unfed'])
            await bring(session, 'sulfur', 1)
            expect(brought(session)).toEqual(['sulfur', 'sulfur'])
            expect(waysOf(session, 1)).toEqual(['wine', 'unfed'])
            expect(litWays(session, 1)).toEqual(['wine'])
            await pressTile(session, 1)
            await feed(session, 1, 'unfed')
            expect(feeders(session)).toMatchObject([{ brings: 'sulfur' }, undefined])
            expect(nourishesSent(table)).toEqual([])
        })

        it('R-4.3.3, R-4.10.1 a food another seat’s tile brings goes back to the haversack as it is eaten: this seat’s tile stands', async () => {
            const table = hold(await shortWithTiles(1))
            const { session } = table
            const other = await table.host.openSeat(table.other)
            await settled(other)
            await bring(session, 'food')
            await feed(session, 0, 'food')
            await bring(other, 'food')
            await feedAll(other, 'food', 'unfed', 'unfed')
            await settled(session)
            expect(lastByUser(table)?.playerId).toBe(table.other)
            expect(brought(session)).toEqual(['food'])
            expect(feeding(session)).toEqual(['food', undefined, undefined])
        })

        it('R-4.3.3, R-4.10-H4 with one sulfur left for two drafted tiles, the one pressed first stands with its pawn', async () => {
            const table = hold(await shortWithTiles(2, 2))
            const { session } = table
            const other = await table.host.openSeat(table.other)
            await settled(other)
            await bring(session, 'sulfur')
            await bring(session, 'sulfur', 1)
            await feed(session, 0, 'wine')
            await feed(session, 1, 'wine')

            await bring(other, 'sulfur')
            await feedAll(other, 'wine', 'unfed', 'unfed')
            await settled(session)

            expect(brought(session)).toEqual(['sulfur', undefined])
            expect(feeding(session)).toEqual(['wine', undefined, undefined])
            expect(lastByUser(table)?.playerId).toBe(table.other)
        })
    })

    it('a stage out of the order throws', () => {
        const draft = new StagedDraft<StepsValues<FeedStep>>(
            StepsStageOrder.filter((stage) => stage !== 'steps')
        )
        expect(() => {
            draft.set('steps', [])
        }).toThrow(OutOfOrder)
    })
})

describe('R-4.3.4 Collect landscapes', () => {
    const askedOf = (session: FeudumGameSession, spaceId: SpaceId) => {
        const asked = session.landscapes.panel?.spaces.find((space) => space.spaceId === spaceId)
        assertExists(asked, `The seat is asked about ${spaceId}`)
        return asked
    }

    const collected = (table: SeatTable) =>
        table.host.actions.filter(({ type }) => type === ActionType.CollectLandscapes)

    /** R-4.10.2 Both landscapes sulfur mines. */
    const atMines = async (inBarrel: number) =>
        hold(
            await atCollecting('sulfur-mine', (state, { seat }) =>
                fillBarrel(state, seat, inBarrel)
            )
        )

    it("S55 the serf's landscapes light; take one, leave one, sent in the dawn's group", async () => {
        const table = hold(await atCollecting())
        const { session, spaces } = table
        const [taken, left] = spaces
        expect(session.gameState.machineState).toBe(MachineState.CollectingLandscapes)
        expect(session.landscapes.panel?.spaces).toHaveLength(2)
        const { takeLabel, leaveLabel, paid, toPlate, kept } = askedOf(session, taken)
        expect(takeLabel).toMatch(/^Collect \d+ .+ at .+ · 1 to the ruler$/)
        expect(leaveLabel).toMatch(/^Leave .+$/)
        expect(paid).toBe(1)
        expect(toPlate).toBe(kept)
        expect(roleOf(session.boardOffer, spaceTarget(taken))).toBe('lit')
        await session.pressCollect(taken, 'take')
        flushSync()
        expect(roleOf(session.boardOffer, spaceTarget(taken))).toBe('picked')
        expect(roleOf(session.boardOffer, spaceTarget(left))).toBe('lit')
        expect(collected(table)).toEqual([])
        await session.pressCollect(left, 'leave')
        await settled(session)
        expect(collected(table)).toEqual([
            expect.objectContaining({
                spaceIds: [taken],
                simultaneousGroupId: expect.stringMatching(/^collect-\d+$/)
            })
        ])
        expect(session.landscapes.panel).toBeUndefined()
    })

    it('R-4.3.3 a seat with no food and tiles collects: no tile feeds, so nothing stands over its chips', async () => {
        const table = hold(
            await atCollecting('sulfur-mine', (state, { seat }) => {
                holdFood(state, seat, 0)
                giveTile(state, seat)
                giveTile(state, seat)
            })
        )
        const { session, spaces } = table
        const untouched = () => {
            expect(plateCells(session, 'tile').map(({ pays }) => pays)).toEqual([
                undefined,
                undefined
            ])
            expect(session.nourish.tileRoom).toBeUndefined()
            expect(session.ownPlate?.goods).toBeUndefined()
        }
        untouched()
        await session.pressCollect(spaces[0], 'take')
        untouched()
    })

    it('S55 a landscape left is dark; both left sends none', async () => {
        const table = hold(await atCollecting())
        const { session, spaces } = table
        await session.pressCollect(spaces[0], 'leave')
        flushSync()
        expect(roleOf(session.boardOffer, spaceTarget(spaces[0]))).toBe('leaving')
        await session.pressCollect(spaces[1], 'leave')
        await settled(session)
        expect(collected(table)).toEqual([expect.objectContaining({ spaceIds: [] })])
    })

    it('S55 another seat has no chip and an unlit map; so has History View', async () => {
        const table = hold(await atCollecting())
        const other = await table.host.openSeat(table.other)
        await settled(other)
        expect(other.collectChips).toBeUndefined()
        expect(roleOf(other.boardOffer, spaceTarget(table.spaces[0]))).toBe('plain')
        expect(table.session.collectChips).toBeDefined()
        await table.session.history.goToPreviousAction()
        await settled(table.session)
        expect(table.session.collectChips).toBeUndefined()
    })

    it.each([0, 1, 2, 3])(
        'R-4.10.2 with %i in the barrel each press puts one more in, up to its room, and the count and the barrel add up to what is kept',
        async (inBarrel) => {
            const { session, spaces } = await atMines(inBarrel)
            const [mine] = spaces
            const { kept } = askedOf(session, mine)
            const room = Math.min(WineBarrelCapacity - inBarrel, kept)
            if (room === 0) {
                expect(askedOf(session, mine).barrel).toBeUndefined()
                return
            }
            const counts = [...Array(room).keys()].map((index) => index + 1)
            for (const count of [...counts, 0, 1]) {
                await session.pressCollect(mine, 'barrel')
                flushSync()
                const { toPlate, barrel } = askedOf(session, mine)
                expect(barrel?.count).toBe(count)
                expect(toPlate + count).toBe(kept)
            }
        }
    )

    it('R-4.10.2 two mines share the room; the send carries the sum, and none of a mine left', async () => {
        const table = await atMines(0)
        const { session, spaces } = table
        const [one, other] = spaces
        for (const spaceId of [one, one, other]) {
            await session.pressCollect(spaceId, 'barrel')
        }
        flushSync()
        expect(askedOf(session, one).barrel).toMatchObject({ count: 2, spent: true })
        expect(askedOf(session, other).barrel).toMatchObject({ count: 1, spent: true })
        await session.pressCollect(one, 'leave')
        flushSync()
        expect(askedOf(session, other).barrel).toMatchObject({ count: 1, spent: false })
        await session.pressCollect(other, 'barrel')
        await session.pressCollect(other, 'take')
        await settled(session)
        expect(collected(table)).toEqual([
            expect.objectContaining({ spaceIds: [other], sulfurToBarrel: 2 })
        ])
    })

    it('R-4.3.4 the table as the answers leave it is the table the send leaves', async () => {
        const table = await atMines(1)
        const { session, spaces } = table
        await session.pressCollect(spaces[0], 'barrel')
        await session.pressCollect(spaces[0], 'take')
        flushSync()
        const shown = session.shownState
        const held = shown.players.map(({ goods, barrel, shillings, influenceSupply }) => ({
            goods,
            barrel,
            shillings,
            influenceSupply
        }))
        expect(shown).not.toBe(session.gameState)
        await session.pressCollect(spaces[1], 'leave')
        await settled(session)
        expect(session.gameState.players).toMatchObject(held)
    })

    it('R-4.5.2 targets whose markers bring a guild standing: the table shown, ranked anew, is the one the engine leaves', async () => {
        const table = hold(
            await atCollecting('archery-butt', (state, { seat }) => {
                const player = state.getPlayerState(seat)
                state.supply.influence[seat] += player.influenceSupply
                player.influenceSupply = 0
                state.recomputeRanks()
                player.pawns[1].character = 'monk'
                player.pawns[1].spaceId = 'space.desert.3'
            })
        )
        const { session, spaces, seat } = table
        await session.pressCollect(spaces[0], 'take')
        flushSync()
        const shown = new HydratedFeudumGameState(session.shownState.dehydrate())
        expect(shown.getPlayerState(seat).influenceSupply).toBe(askedOf(session, spaces[0]).toPlate)
        await session.pressCollect(spaces[1], 'leave')
        await settled(session)
        const [sent] = collected(table)
        expect(sent).toMatchObject({
            metadata: {
                rankChanges: [expect.objectContaining({ guildId: 'monk', playerId: seat })]
            }
        })
        shown.recomputeRanks(seat)
        const held = ({ players, guilds, spaces: map, supply }: HydratedFeudumGameState) =>
            structuredClone({
                players: players.map(({ goods, barrel, shillings, influenceSupply }) => ({
                    goods,
                    barrel,
                    shillings,
                    influenceSupply
                })),
                guilds,
                landscapes: spaces.map((spaceId) => map[spaceId].landscape),
                influence: supply.influence
            })
        expect(held(shown)).toEqual(
            held(new HydratedFeudumGameState(structuredClone(table.host.state)))
        )
    })

    it('R-4.12.3 while the answers are on their way no press changes them', async () => {
        const table = hold(await atCollecting())
        const { session, spaces } = table
        await session.pressCollect(spaces[0], 'take')
        const lands = holdNextSend(session)
        const sending = session.pressCollect(spaces[1], 'leave')
        flushSync()
        await session.pressTurnTarget(spaceTarget(spaces[0]))
        session.askCollectAgain(spaces[1])
        await session.pressCollect(spaces[1], 'take')
        flushSync()
        expect(session.landscapes.open).toEqual([])
        lands()
        await sending
        await settled(session)
        expect(collected(table)).toEqual([expect.objectContaining({ spaceIds: [spaces[0]] })])
    })

    describe('the five minimum tests', () => {
        it('1, 7 an answer leaves the others and their barrel counts as they are', async () => {
            const { session, spaces } = await atMines(0)
            await session.pressCollect(spaces[0], 'barrel')
            await session.pressCollect(spaces[1], 'take')
            flushSync()
            expect(askedOf(session, spaces[0]).barrel?.count).toBe(1)
            expect(askedOf(session, spaces[0]).answer).toBeUndefined()
        })

        it('2, 6 Undo pops the latest press, keeps the earlier, and undoes no action', async () => {
            const table = await atMines(0)
            const { session, spaces } = table
            const count = table.host.actions.length
            await session.pressCollect(spaces[0], 'barrel')
            await session.pressCollect(spaces[0], 'take')
            await session.undo()
            flushSync()
            expect(askedOf(session, spaces[0])).toMatchObject({ barrel: { count: 1 } })
            expect(session.landscapes.open).toEqual(spaces)
            await session.undo()
            flushSync()
            expect(askedOf(session, spaces[0])).toMatchObject({ barrel: { count: 0 } })
            expect(table.host.actions).toHaveLength(count)
        })

        it('3 with no manual stage, Undo reaches the action', async () => {
            const { session } = hold(await atCollecting())
            expect(session.landscapes.hasManual).toBe(false)
            expect(session.landscapes.localSelection.undo()).toBe(false)
        })

        it('4 a stage out of the order throws', () => {
            const draft = new StagedDraft<StepsValues<CollectStep>>(
                StepsStageOrder.filter((stage) => stage !== 'steps')
            )
            expect(() => {
                draft.set('steps', [])
            }).toThrow(OutOfOrder)
        })

        it('5 an answered landscape pressed again is asked again: a mine taken keeps its barrel, one left has it empty', async () => {
            const { session, spaces } = await atMines(0)
            for (const [answer, count] of [
                ['take', 1],
                ['leave', 0]
            ] as const) {
                await session.pressCollect(spaces[0], 'barrel')
                await session.pressCollect(spaces[0], answer)
                flushSync()
                await session.pressTurnTarget(spaceTarget(spaces[0]))
                flushSync()
                expect(session.landscapes.open).toEqual(spaces)
                expect(askedOf(session, spaces[0]).barrel?.count).toBe(count)
                if (count > 0) {
                    await session.undo()
                    flushSync()
                }
            }
        })
    })
})

describe('R-4.4-H1 Each primary sends its own Action', () => {
    /** R-4.4-H1 */
    function atWillRowShown(session: FeudumGameSession): boolean {
        return plateCells(session, 'tile').some(({ choice }) => choice?.press !== undefined)
    }

    async function stageFoodSpend(session: FeudumGameSession) {
        await pressPlate(session, 'tile')
        expect(session.ownPlate?.goods?.some(({ good }) => good === 'food')).toBe(true)
    }

    async function spendFood(session: FeudumGameSession) {
        await pressDraft(
            session,
            session.ownPlate?.goods?.find(({ good }) => good === 'food')
        )
        await settled(session)
    }

    /** R-4.4-H1 Food for two of three pawns and a tile, the third pawn sent home: short no more. */
    async function feedingWithATile() {
        const table = await atNourishing((state, { seat }) => {
            threePawns(state, seat)
            holdFood(state, seat, 2)
            giveTile(state, seat)
        })
        await table.session.pressFeed(table.session.nourish.open[0], 'unfed')
        await settled(table.session)
        return table
    }

    it('R-4.10.1 the last pawn answered sends Nourish while a tile spend stands staged; the spend goes with the decision', async () => {
        const table = hold(await feedingWithATile())
        const { session } = table
        await stageFoodSpend(session)
        const count = table.host.actions.length
        for (const n of session.nourish.open) {
            await session.pressFeed(n, 'food')
        }
        await settled(session)
        expect(lastByUser(table)?.type).toBe(ActionType.Nourish)
        expect(
            table.host.actions.slice(count).some(({ type }) => type === ActionType.SpendRegionTile)
        ).toBe(false)
        expect(session.atWill.play).toBeUndefined()
    })

    it("R-4.3.3 the staged tile's good still sends the spend while pawns are asked for", async () => {
        const table = hold(await feedingWithATile())
        const { session } = table
        await stageFoodSpend(session)
        await spendFood(session)
        expect(lastByUser(table)?.type).toBe(ActionType.SpendRegionTile)
        expect(session.gameState.machineState).toBe(MachineState.Nourishing)
        expect(session.gameState.getPlayerState(table.seat).goods.food).toBe(3)
        expect(session.nourish.open).toHaveLength(3)
    })

    it('R-4.4.4 a discard tab sends the discard while a tile spend stands staged', async () => {
        const table = await overLimit((state, seat) => {
            giveTile(state, seat)
        })
        const { session, seat } = table
        await stageFoodSpend(session)
        await pressTab(session, 'writ.mandate.2')
        expect(lastByUser(table)?.type).toBe(ActionType.DiscardWrit)
        expect(session.gameState.getPlayerState(seat).writCount).toBe(3)
    })

    it('R-4.4.4, R-X.2 at the limit a mandate that draws goods sends on its half, and no discard with it', async () => {
        const table = await overLimit((state, seat) => {
            holdWrit(state, seat, 'writ.mandate.6')
            threePawns(state, seat)
            for (const pawn of state.getPlayerState(seat).pawns) {
                pawn.character = 'farmer'
            }
            state.recomputeRanks()
        })
        const { session, seat } = table
        const revealing = playMandateOffers(session.gameState, seat).find(
            (offer) => offer.revealsInfo && !offer.refused
        )
        assertExists(revealing, 'R-4.4-H4 Three goods from the supply show what they are')
        assertExists(revealing.rewardGuild, 'Mandate 6 pays by a guild')
        await raiseWrit(session, revealing.writId)
        const count = table.host.actions.length
        await pressMat(session, halfOf(session, revealing.rewardGuild).press)
        await settled(session)
        expect(table.host.actions.slice(count).map(({ type }) => type)).toEqual([
            ActionType.PlayMandate
        ])
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.PlayMandate,
            writId: revealing.writId,
            revealsInfo: true
        })
        expect(session.undoableAction?.type).not.toBe(ActionType.PlayMandate)
    })

    it('R-3.11.3, R-4.4-H1 the favours have the at-will row; their cross never sends the tile staged beside it', async () => {
        const table = await inspecting()
        table.host.edit((state) => {
            giveTile(state, table.seat)
        })
        const session = await table.host.openSeat(table.seat)
        expect(session.favoursPopup).toBeDefined()
        expect(atWillRowShown(session)).toBe(true)
        await stageFoodSpend(session)
        const count = table.host.actions.length
        await session.favoursPopup?.decline?.press()
        await settled(session)
        expect(lastByUser(table)?.type).toBe(ActionType.ChooseFavours)
        expect(
            table.host.actions.slice(count).some(({ type }) => type === ActionType.SpendRegionTile)
        ).toBe(false)
    })

    it('R-4.8, R-4.4-H1 the commit has the at-will row; its sword never sends the tile staged beside it', async () => {
        const table = await committing((state, seat) => {
            giveTile(state, seat)
        })
        const { session } = table
        expect(session.commitPanel).toBeDefined()
        expect(atWillRowShown(session)).toBe(true)
        await stageFoodSpend(session)
        expect(session.commitPanel?.enabled).toBe(true)
        const count = table.host.actions.length
        await session.sendFight()
        await settled(session)
        expect(lastByUser(table)?.type).toBe(ActionType.CommitAttack)
        expect(
            table.host.actions.slice(count).some(({ type }) => type === ActionType.SpendRegionTile)
        ).toBe(false)
    })

    it('R-4.4.1, R-4.4-H1 the keep has the at-will row; the keep never sends the tile staged beside it', async () => {
        const table = await explored((state, seat) => {
            giveTile(state, seat)
        })
        const { session } = table
        expect(atWillRowShown(session)).toBe(true)
        await keepWrit(session, 0)
        await stageFoodSpend(session)
        const count = table.host.actions.length
        await session.declineShovels()
        await settled(session)
        expect(lastByUser(table)?.type).toBe(ActionType.KeepWrits)
        expect(
            table.host.actions.slice(count).some(({ type }) => type === ActionType.SpendRegionTile)
        ).toBe(false)
    })
})
