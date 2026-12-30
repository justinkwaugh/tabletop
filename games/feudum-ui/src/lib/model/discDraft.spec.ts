import {
    addPawn,
    holdWrit,
    setBarn,
    setCarts,
    setJourneyman,
    setMarket,
    setMaster
} from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { ActionSource, assertExists } from '@tabletop/common'
import {
    ActionType,
    Goods,
    isNourishPawns,
    MachineState,
    returnGoodToHaversack,
    Spaces,
    type HydratedFeudumGameState,
    type SpaceId
} from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    atDisc,
    fillBarrel,
    holdFood,
    seatedAtCards,
    threePawns
} from '$lib/testing/followUpTable.js'
import { guildTable } from '$lib/testing/guildTable.js'
import { atPlayingCards, emptySpaces, giveGood, returnGoods } from '$lib/testing/turnTable.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import {
    chipOf,
    declinesOf,
    guildTarget,
    militaryTarget,
    pawnTarget,
    roleOf,
    spaceTarget,
    voyageTarget,
    type BoardTarget
} from './boardOffer.js'
import { GuildAreaHeight, GuildAreaWidth, GuildAreas } from '$lib/utils/boardGeometry.js'
import { ownChipBoxes } from './ownChips.js'
import { DiscStageOrder, type DiscAsk, type DiscValues } from './discDraft.svelte.js'
import type { FeudumGameSession } from './session.svelte.js'
import { StagedDraft } from './stagedDraft.svelte.js'
import { holdRank } from '$lib/testing/reeves.js'
import { allSentBy, lastByUser } from '$lib/testing/sessionSteps.js'
import { linesOf, rowLabels, rowsOf } from '$lib/testing/actionPanelView.js'

const OutOfOrder = /does not exist in stage order/
const Inland: SpaceId = 'space.desert.3'
const RoadEnd: SpaceId = 'space.desert.1'

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

function hold<T extends { readonly host: FeudumHost }>(table: T): T {
    host = table.host
    return table
}

function askOf(session: FeudumGameSession): DiscAsk | undefined {
    const panel = session.discPanel
    return panel && 'line' in panel ? panel : undefined
}

const voyage = (space?: number, arrange?: (state: HydratedFeudumGameState, seat: string) => void) =>
    atDisc({ kind: 'voyage' }, (state, { seat }) => {
        if (space !== undefined) {
            state.voyageTrack[seat] = `track.voyage.${space}`
        }
        arrange?.(state, seat)
    })

const military = (arrange?: (state: HydratedFeudumGameState, seat: string) => void) =>
    atDisc({ kind: 'military' }, (state, { seat }) => {
        arrange?.(state, seat)
    })

function oneFarmerInland(state: HydratedFeudumGameState, seat: string) {
    for (const { id } of Spaces) {
        const { goods } = state.spaces[id]
        for (const good of Goods) {
            returnGoodToHaversack(state, good, goods[good])
            goods[good] = 0
        }
    }
    returnGoods(state, seat)
    state.getPlayerState(seat).pawns.forEach((pawn, index) => {
        if (index === 0) {
            pawn.spaceId = Inland
            pawn.character = 'farmer'
        } else {
            delete pawn.spaceId
            delete pawn.character
        }
    })
    state.recomputeRanks()
}

/** R-3.7.5, R-3.15.1, R-3.7-H1 */
async function afterRepeatedMove(arrange?: (state: HydratedFeudumGameState, seat: string) => void) {
    const table = hold(
        await seatedAtCards(['repeat', 'tax'], (state, { seat }) => {
            const player = state.getPlayerState(seat)
            player.played.push({ kind: 'move', use: 'regular' })
            player.successfulMoves = 1
            oneFarmerInland(state, seat)
            arrange?.(state, seat)
        })
    )
    const { session, seat } = table
    session.pressTurnCard('repeat')
    flushSync()
    await session.replayFromHand('move')
    flushSync()
    await session.pressTurnTarget(spaceTarget(RoadEnd))
    await settled(session)
    if (!Object.hasOwn(session.gameState.voyageTrack, seat)) {
        expect(session.gameState.machineState).toBe(MachineState.PlacingDisc)
    }
    return table
}

/** R-4.7, R-4.6.5 */
async function afterMerchantPush(arrange?: (state: HydratedFeudumGameState, seat: string) => void) {
    const table = hold(
        await guildTable((state, { seat }) => {
            setMaster(state, seat, 'merchant')
            setMarket(state, { wood: 1 })
            setCarts(state, { wood: 2, iron: 3, food: 3, sulfur: 3, saltpeter: 3 })
            arrange?.(state, seat)
        })
    )
    await table.host.send(table.seat, {
        type: ActionType.GuildAction,
        guildId: 'merchant',
        fn: 'push',
        params: { goods: ['wood'] }
    })
    await settled(table.session)
    expect(table.session.gameState.machineState).toBe(MachineState.PlacingDisc)
    return table
}

/** R-4.7, R-4.7-H1, R-4.6.4 Below its threshold: no writ, and the reeve is offered. */
async function afterMerchantPull() {
    const table = hold(
        await guildTable((state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 1 })
            setMarket(state, { iron: 1 })
        })
    )
    await table.host.send(table.seat, {
        type: ActionType.GuildAction,
        guildId: 'merchant',
        fn: 'pull',
        params: { goods: ['iron'] }
    })
    await settled(table.session)
    expect(table.session.gameState.machineState).toBe(MachineState.PlacingDisc)
    return table
}

/** R-4.8, R-4.9-H1 */
async function afterWonConquer() {
    let spaceId: SpaceId = 'space.desert.1'
    const table = hold(
        await seatedAtCards(['conquer', 'tax', 'move'], (state, { seat, other }) => {
            spaceId = emptySpaces(state, 'outpost')[0]
            addPawn(state, seat, 'noble', spaceId)
            addPawn(state, other, 'knight', spaceId)
            state.recomputeRanks()
            state.getPlayerState(other).played.push({ kind: 'defend', use: 'regular' })
            returnGoods(state, seat)
            giveGood(state, seat, 'saltpeter')
            holdWrit(state, seat, 'writ.mandate.3')
        })
    )
    const { session, other } = table
    session.pressTurnCard('conquer')
    flushSync()
    const pawn = session.gameState
        .getPlayerState(other)
        .pawns.find((candidate) => candidate.spaceId === spaceId)
    assertExists(pawn, 'The other seat has a pawn there')
    await session.pressTurnTarget(pawnTarget(other, pawn.n))
    flushSync()
    await session.sendFight()
    await settled(session)
    const row = (key: string) => session.commitPanel?.rows.find((one) => one.key === key)
    row('saltpeter')?.choices[0]?.press?.()
    flushSync()
    row('writ.mandate.3')?.choices[0]?.press?.()
    flushSync()
    await session.sendFight()
    await settled(session)
    expect(session.gameState.machineState).toBe(MachineState.PlacingDisc)
    return table
}

describe('S31 R-3.7.5 The voyage disc, on the board', () => {
    const chipAt = (session: FeudumGameSession, space: number) =>
        chipOf(session.boardOffer, voyageTarget(space))

    it('S31 a Repeat of Move lights space 1 with the seat’s disc chip and a red cross; the panel asks nothing', async () => {
        const table = await afterRepeatedMove()
        const { session } = table
        expect(session.discPanel).toEqual({ onBoard: true })
        expect(linesOf(session.actionPanel)).toEqual([])
        expect(rowsOf(session.actionPanel, 'disc')).toEqual([])
        expect(roleOf(session.boardOffer, voyageTarget(1))).toBe('lit')
        expect(chipAt(session, 1)).toMatchObject({
            kind: 'role',
            label: 'Voyage space 1',
            art: [{ kind: 'seatDisc' }, { kind: 'word', word: 'Voyage' }]
        })
        expect(declinesOf(session.boardOffer, voyageTarget(1))).toBe(true)
        expect(roleOf(session.boardOffer, voyageTarget(2))).toBe('dimmed')
    })

    it('S31 the chip sends PlaceDisc place true at its press, and the disc lands on 1', async () => {
        const table = await afterRepeatedMove()
        const { session, seat } = table
        const count = table.host.actions.length
        await session.pressTurnTarget(voyageTarget(1))
        await settled(session)
        expect(
            table.host.actions.slice(count).filter(({ type }) => type === ActionType.PlaceDisc)
        ).toHaveLength(1)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.PlaceDisc,
            place: true,
            metadata: { disc: 'voyage', space: 'track.voyage.1' }
        })
        expect(lastByUser(table)?.revealsInfo).toBeFalsy()
        expect(session.gameState.voyageTrack[seat]).toBe('track.voyage.1')
        expect(session.discPanel).toBeUndefined()
    })

    it('S31 the red cross sends PlaceDisc place false at its press: the disc stays free', async () => {
        const table = await afterRepeatedMove()
        const { session, seat } = table
        const free = session.gameState.freeDiscs(seat)
        await session.declineBoardTarget(voyageTarget(1))
        await settled(session)
        expect(lastByUser(table)).toMatchObject({ type: ActionType.PlaceDisc, place: false })
        expect(Object.hasOwn(session.gameState.voyageTrack, seat)).toBe(false)
        expect(session.gameState.freeDiscs(seat)).toBe(free)
        expect(session.discPanel).toBeUndefined()
    })

    it('R-3.7-H1 a later second move steps the disc in the Move’s cascade: nothing is asked', async () => {
        const table = await afterRepeatedMove((state, seat) => {
            state.voyageTrack[seat] = 'track.voyage.2'
        })
        const { session, seat } = table
        expect(session.gameState.voyageTrack[seat]).toBe('track.voyage.3')
        expect(session.gameState.machineState).not.toBe(MachineState.PlacingDisc)
        expect(session.discPanel).toBeUndefined()
        const [move, step] = table.host.actions.slice(-3)
        expect(move).toMatchObject({ type: ActionType.Move, source: ActionSource.User })
        expect(step).toMatchObject({
            type: ActionType.PlaceDisc,
            source: ActionSource.System,
            metadata: { disc: 'voyage', space: 'track.voyage.3' }
        })
    })

    it('R-3.7-H1 a step onto 2 draws in the Move’s cascade, and the writ fan follows', async () => {
        const table = await afterRepeatedMove((state, seat) => {
            state.voyageTrack[seat] = 'track.voyage.1'
        })
        const { session, seat } = table
        expect(session.gameState.voyageTrack[seat]).toBe('track.voyage.2')
        expect(session.gameState.machineState).toBe(MachineState.KeepingWrits)
        expect(session.writFan?.writs).toHaveLength(2)
        expect(session.discPanel).toBeUndefined()
        // R-3.10.2
        expect(session.writFan?.shovels).toBeUndefined()
    })

    it('R-X.2 a step onto 2 that has dealt its writs leaves nothing to undo; one onto 1 leaves its own', async () => {
        const dealt = await afterRepeatedMove((state, seat) => {
            state.voyageTrack[seat] = 'track.voyage.1'
        })
        expect(dealt.session.writFan?.writs).toHaveLength(2)
        expect(dealt.session.undoableAction).toBeUndefined()
        dealt.host.close()
        const placed = await afterRepeatedMove()
        await placed.session.pressTurnTarget(voyageTarget(1))
        await settled(placed.session)
        expect(placed.session.undoableAction?.type).toBe(ActionType.PlaceDisc)
    })

    it('R-3.7-H1 a stored game stopped at a step’s ask: the chip by the next space still answers it', async () => {
        const table = hold(await voyage(2))
        const { session, seat } = table
        expect(session.discPanel).toEqual({ onBoard: true })
        expect(chipAt(session, 3)).toMatchObject({ label: 'Voyage space 3' })
        await session.pressTurnTarget(voyageTarget(3))
        await settled(session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.PlaceDisc,
            place: true,
            metadata: { space: 'track.voyage.3' }
        })
        expect(session.gameState.voyageTrack[seat]).toBe('track.voyage.3')
    })

    it('R-3.7-H1, R-X.2 a stored ask that draws sends on its chip, as a board pick in pictures', async () => {
        const table = hold(await voyage(1))
        const { session, seat } = table
        await session.pressTurnTarget(voyageTarget(2))
        await settled(session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.PlaceDisc,
            place: true,
            revealsInfo: true,
            metadata: { space: 'track.voyage.2', drawnCount: 2 }
        })
        expect(session.gameState.machineState).toBe(MachineState.KeepingWrits)
        expect(session.gameState.voyageTrack[seat]).toBe('track.voyage.2')
    })

    it('R-3.7-H1 a stored ask kept by its cross: no draw, the disc where it was', async () => {
        const table = hold(await voyage(1))
        const { session, seat } = table
        await session.declineBoardTarget(voyageTarget(2))
        await settled(session)
        expect(lastByUser(table)).toMatchObject({ type: ActionType.PlaceDisc, place: false })
        expect(lastByUser(table)?.revealsInfo).toBeFalsy()
        expect(session.gameState.voyageTrack[seat]).toBe('track.voyage.1')
    })

    it('R-3.7-H1 with no free disc, a disc on the track still steps from its chip', async () => {
        const table = hold(
            await voyage(2, (state, seat) => {
                state.militaryService[seat] = 'track.military.2'
            })
        )
        expect(roleOf(table.session.boardOffer, voyageTarget(3))).toBe('lit')
        await table.session.pressTurnTarget(voyageTarget(3))
        await settled(table.session)
        expect(table.session.gameState.voyageTrack[table.seat]).toBe('track.voyage.3')
    })
})

describe('S49 R-4.7 The reeve offer, on the board', () => {
    const MasterSpot: BoardTarget = 'reeve:guild.merchant.track.master'
    const JourneymanSpot: BoardTarget = 'reeve:guild.merchant.track.journeyman'
    const placed = (seat: string, place: boolean) =>
        expect.objectContaining({ type: ActionType.PlaceDisc, playerId: seat, place })

    it('S49 after a scoring push the master’s spot is lit with the seat’s reeve chip and a red cross; the tray asks nothing', async () => {
        const table = await afterMerchantPush()
        const { session } = table
        expect(session.discPanel).toEqual({ onBoard: true })
        expect(session.disc.reeve).toEqual({
            guild: 'merchant',
            space: 'guild.merchant.track.master'
        })
        expect(session.disc.answer).toBeUndefined()
        expect(session.reeveBoard).toBeUndefined()
        expect(linesOf(session.actionPanel)).toEqual([])
        expect(rowsOf(session.actionPanel, 'disc')).toEqual([])
        expect(roleOf(session.boardOffer, MasterSpot)).toBe('lit')
        expect(chipOf(session.boardOffer, MasterSpot)).toMatchObject({
            kind: 'role',
            label: 'Reeve in Merchant, +1 vp',
            art: [{ kind: 'reeve' }, { kind: 'seatDisc' }, { kind: 'bonus', count: 1 }]
        })
        expect(declinesOf(session.boardOffer, MasterSpot)).toBe(true)
        expect(roleOf(session.boardOffer, guildTarget('merchant'))).toBe('dimmed')
        expect(roleOf(session.boardOffer, JourneymanSpot)).toBe('dimmed')
    })

    it('Contract, Pick framing: a phone’s frame holds the board, its lit spot, the chip and the cross', async () => {
        const table = await afterMerchantPush()
        const frame = table.session.pickFrame
        assertExists(frame, 'The reeve ask frames its pick')
        const area = GuildAreas.merchant
        const boxes = [
            { ...area, width: GuildAreaWidth, height: GuildAreaHeight },
            ...ownChipBoxes(table.session.boardOffer, MasterSpot)
        ]
        // The chip, and the cross and its press area.
        expect(boxes).toHaveLength(3)
        for (const box of boxes) {
            expect(box.x).toBeGreaterThanOrEqual(frame.rect.x)
            expect(box.y).toBeGreaterThanOrEqual(frame.rect.y)
            expect(box.x + box.width).toBeLessThanOrEqual(frame.rect.x + frame.rect.width)
            expect(box.y + box.height).toBeLessThanOrEqual(frame.rect.y + frame.rect.height)
        }
    })

    it('S49 a press on the spot sends PlaceDisc place true, once: the reeve stands, +1 vp', async () => {
        const table = await afterMerchantPush()
        const { session, seat } = table
        const score = session.gameState.getPlayerState(seat).score
        await session.pressTurnTarget(MasterSpot)
        await settled(session)
        expect(allSentBy(table)).toEqual([placed(seat, true)])
        expect(lastByUser(table)).toMatchObject({
            metadata: { disc: 'reeve', guildId: 'merchant', reevePoints: 1 }
        })
        expect(session.gameState.guilds.tracks.merchant.master?.reeve).toBe(true)
        expect(session.gameState.getPlayerState(seat).score).toBe(score + 1)
        expect(session.gameState.freeDiscs(seat)).toBe(2)
        expect(session.discPanel).toBeUndefined()
    })

    it('S49 the red cross sends PlaceDisc place false, once: no reeve, no point, the disc still free', async () => {
        const table = await afterMerchantPush()
        const { session, seat } = table
        const score = session.gameState.getPlayerState(seat).score
        await session.declineBoardTarget(MasterSpot)
        await settled(session)
        expect(allSentBy(table)).toEqual([placed(seat, false)])
        expect(session.gameState.guilds.tracks.merchant.master?.reeve).toBeFalsy()
        expect(session.gameState.getPlayerState(seat).score).toBe(score)
        expect(session.gameState.freeDiscs(seat)).toBe(3)
        expect(session.discPanel).toBeUndefined()
    })

    it('S49 after a pull the journeyman’s spot is lit; its press places the reeve there', async () => {
        const table = await afterMerchantPull()
        const { session, seat } = table
        expect(session.discPanel).toEqual({ onBoard: true })
        expect(roleOf(session.boardOffer, JourneymanSpot)).toBe('lit')
        expect(roleOf(session.boardOffer, MasterSpot)).toBe('dimmed')
        await session.pressTurnTarget(JourneymanSpot)
        await settled(session)
        expect(allSentBy(table)).toEqual([placed(seat, true)])
        expect(session.gameState.guilds.tracks.merchant.journeyman).toEqual({
            playerId: seat,
            reeve: true
        })
    })

    it('S49 with the seat’s other reeve standing in another guild the chip reads +2', async () => {
        const table = await afterMerchantPush((state, seat) => {
            holdRank(state, seat, 'noble', true)
        })
        const { session, seat } = table
        expect(chipOf(session.boardOffer, MasterSpot)).toMatchObject({
            label: 'Reeve in Merchant, +2 vp',
            art: [{ kind: 'reeve' }, { kind: 'seatDisc' }, { kind: 'bonus', count: 2 }]
        })
        const score = session.gameState.getPlayerState(seat).score
        await session.pressTurnTarget(MasterSpot)
        await settled(session)
        expect(session.gameState.getPlayerState(seat).score).toBe(score + 2)
    })

    it('S49 another seat watching sees the spot being decided, with no chip and no cross', async () => {
        const table = await afterMerchantPush()
        const watcher = await table.host.openSeat(table.other)
        expect(roleOf(watcher.boardOffer, MasterSpot)).toBe('being-decided')
        expect(chipOf(watcher.boardOffer, MasterSpot)).toBeUndefined()
        expect(declinesOf(watcher.boardOffer, MasterSpot)).toBe(false)
    })

    it('R-4.7 a Place the logic refuses is not drawn, and only the keep is left to press', async () => {
        const table = hold(
            await atDisc({ kind: 'reeve', guildId: 'merchant' }, (state, { seat }) => {
                setMaster(state, seat, 'merchant')
                state.recomputeRanks()
                state.militaryService[seat] = 'track.military.3'
            })
        )
        const { session } = table
        expect(rowLabels(session.actionPanel, 'disc')).toEqual(['Keep the disc'])
        expect(roleOf(session.boardOffer, guildTarget('merchant'))).toBe('dimmed')
        expect(roleOf(session.boardOffer, MasterSpot)).toBe('dimmed')
        const count = table.host.actions.length
        await session.pressTurnTarget(MasterSpot)
        await session.sendFollowUp('disc')
        expect(table.host.actions).toHaveLength(count)
        expect(askOf(session)?.keep.press).toBeDefined()
    })

    it('R-4.7, R-4.4-H1 a seat asked with no rank left in the guild (an at-will mandate meanwhile) sees the guild unlit and keeps the disc', async () => {
        const table = hold(
            await atDisc({ kind: 'reeve', guildId: 'merchant' }, (state, { seat }) => {
                setMaster(state, seat, 'farmer')
                state.recomputeRanks()
            })
        )
        const { session, seat } = table
        expect(
            Object.values(session.gameState.guilds.tracks.merchant).some(
                (holder) => holder?.playerId === seat
            )
        ).toBe(false)
        expect(roleOf(session.boardOffer, guildTarget('merchant'))).toBe('dimmed')
        expect(chipOf(session.boardOffer, guildTarget('merchant'))).toBeUndefined()
        expect(rowLabels(session.actionPanel, 'disc')).toEqual(['Keep the disc'])
        expect(askOf(session)?.keep.press).toBeDefined()
    })
})

describe('S36 R-4.9-H1 The military service disc, on the board', () => {
    const chipAt = (session: FeudumGameSession, space: number) =>
        chipOf(session.boardOffer, militaryTarget(space))

    it('S36 after a won Conquer: the seat\u2019s disc chip and a red cross by the next space; the tray asks nothing', async () => {
        const table = await afterWonConquer()
        const { session } = table
        expect(session.discPanel).toEqual({ onBoard: true })
        expect(linesOf(session.actionPanel)).toEqual([])
        expect(rowsOf(session.actionPanel, 'disc')).toEqual([])
        expect(roleOf(session.boardOffer, militaryTarget(1))).toBe('lit')
        expect(chipAt(session, 1)).toMatchObject({
            kind: 'role',
            label: 'Service space 1',
            art: [{ kind: 'seatDisc' }]
        })
        expect(declinesOf(session.boardOffer, militaryTarget(1))).toBe(true)
        expect(roleOf(session.boardOffer, militaryTarget(2))).toBe('dimmed')
    })

    it('S36 the chip sends PlaceDisc place true, once, and the disc covers space 1', async () => {
        const table = await afterWonConquer()
        const { session, seat } = table
        const count = table.host.actions.length
        await session.pressTurnTarget(militaryTarget(1))
        await settled(session)
        expect(
            table.host.actions.slice(count).filter(({ source }) => source === ActionSource.User)
        ).toMatchObject([
            {
                type: ActionType.PlaceDisc,
                place: true,
                metadata: { disc: 'military', space: 'track.military.1' }
            }
        ])
        expect(session.gameState.militaryService[seat]).toBe('track.military.1')
    })

    it('R-4.9-H1 the red cross sends place false, once, and leaves the space uncovered', async () => {
        const table = hold(await military())
        const count = table.host.actions.length
        await table.session.declineBoardTarget(militaryTarget(1))
        await settled(table.session)
        expect(
            table.host.actions.slice(count).filter(({ source }) => source === ActionSource.User)
        ).toMatchObject([
            { type: ActionType.PlaceDisc, place: false, metadata: { disc: 'military' } }
        ])
        expect(table.session.gameState.militaryService[table.seat]).toBeUndefined()
    })

    it('R-4.9.1 a seat with a disc there is asked about its next space', async () => {
        const { session } = hold(
            await military((state, seat) => {
                state.militaryService[seat] = 'track.military.1'
            })
        )
        expect(session.discPanel).toEqual({ onBoard: true })
        expect(roleOf(session.boardOffer, militaryTarget(2))).toBe('lit')
        expect(chipAt(session, 2)).toMatchObject({ label: 'Service space 2' })
        expect(declinesOf(session.boardOffer, militaryTarget(2))).toBe(true)
    })

    it('R-X.1 a stored game waiting on the choice shows the chip and the cross from State alone', async () => {
        const table = hold(await military())
        const reopened = await table.host.openSeat(table.seat)
        await settled(reopened)
        expect(chipOf(reopened.boardOffer, militaryTarget(1))).toMatchObject({
            label: 'Service space 1'
        })
        expect(declinesOf(reopened.boardOffer, militaryTarget(1))).toBe(true)
        expect(rowsOf(reopened.actionPanel, 'disc')).toEqual([])
    })

    it('R-X.1 another seat sees the space being decided, with no chip and no cross', async () => {
        const table = hold(await military())
        const other = await table.host.openSeat(table.other)
        await settled(other)
        expect(chipOf(other.boardOffer, militaryTarget(1))).toBeUndefined()
        expect(declinesOf(other.boardOffer, militaryTarget(1))).toBe(false)
    })
})

describe('R-X.1 Who the question is for', () => {
    it('R-X.1 reads only for the decider: another seat has no panel, an outline and no press', async () => {
        const table = hold(await voyage())
        const other = await table.host.openSeat(table.other)
        await settled(other)
        const count = table.host.actions.length
        expect(other.discPanel).toBeUndefined()
        expect(other.disc.selection).toEqual({})
        expect(roleOf(other.boardOffer, voyageTarget(1))).toBe('being-decided')
        expect(chipOf(other.boardOffer, voyageTarget(1))).toBeUndefined()
        other.disc.set('place', true)
        flushSync()
        expect(other.disc.value('place')).toBeUndefined()
        await other.pressTurnTarget(voyageTarget(1))
        await other.declineBoardTarget(voyageTarget(1))
        expect(table.host.actions).toHaveLength(count)
    })

    it('R-X.1 reads only in its own state: another follow-up has no question', async () => {
        const table = await afterRepeatedMove()
        const { session } = table
        await session.pressTurnTarget(voyageTarget(1))
        await settled(session)
        expect(session.gameState.machineState).not.toBe(MachineState.PlacingDisc)
        expect(session.discPanel).toBeUndefined()
        expect(session.disc.selection).toEqual({})
    })

    it('R-X.1 an ask never answers itself: nothing is staged and nothing sent until a press', async () => {
        const table = hold(await voyage())
        const { session } = table
        const sent = table.host.sent.get(table.seat)
        expect(session.disc.selection).toEqual({})
        expect(session.disc.play).toBeUndefined()
        await session.sendFollowUp('disc')
        await settled(session)
        expect(table.host.sent.get(table.seat)).toEqual(sent)
        expect(session.discPanel).toBeDefined()
    })

    it('R-X.1 even where only the keep is legal, the keep is a press', async () => {
        const table = hold(
            await atDisc({ kind: 'voyage' }, (state, { seat }) => {
                state.militaryService[seat] = 'track.military.3'
            })
        )
        const { session } = table
        const count = table.host.actions.length
        // R-3.7.5 A voyage with no free disc lapses unasked, so play never asks this.
        expect(session.discPanel).toMatchObject({ line: 'Voyage space 1?' })
        expect(roleOf(session.boardOffer, voyageTarget(1))).toBe('dimmed')
        expect(session.disc.selection).toEqual({})
        await session.sendFollowUp('disc')
        expect(table.host.actions).toHaveLength(count)
    })
})

describe('DiscDraft minimum tests', () => {
    it('1 the one stage: each press completes the choice, so nothing is left staged', async () => {
        const table = await afterRepeatedMove()
        const { session } = table
        await session.pressTurnTarget(voyageTarget(1))
        await settled(session)
        expect(session.disc.selection).toEqual({})
        expect(session.disc.play).toBeUndefined()
    })

    it('3 with nothing staged, Undo goes on to the Action: the Move before the question', async () => {
        const table = await afterRepeatedMove()
        const { session } = table
        expect(session.disc.localSelection.undo()).toBe(false)
        await session.undo()
        await settled(session)
        expect(session.gameState.machineState).toBe(MachineState.PlayingCards)
        expect(session.discPanel).toBeUndefined()
        expect(table.host.actions.at(-1)?.type).not.toBe(ActionType.Move)
    })

    it('3 Undo after an undoable Place takes the disc back and asks again on the board', async () => {
        const table = await afterRepeatedMove()
        const { session, seat } = table
        await session.pressTurnTarget(voyageTarget(1))
        await settled(session)
        expect(session.gameState.voyageTrack[seat]).toBe('track.voyage.1')
        await session.undo()
        await settled(session)
        expect(session.gameState.voyageTrack[seat]).toBeUndefined()
        expect(session.discPanel).toEqual({ onBoard: true })
        expect(roleOf(session.boardOffer, voyageTarget(1))).toBe('lit')
        expect(session.disc.selection).toEqual({})
    })

    it('3 Undo after a step taken in the Move’s cascade takes back the Move and the step together', async () => {
        const table = await afterRepeatedMove((state, seat) => {
            state.voyageTrack[seat] = 'track.voyage.2'
        })
        const { session, seat } = table
        expect(session.gameState.voyageTrack[seat]).toBe('track.voyage.3')
        await session.undo()
        await settled(session)
        expect(session.gameState.voyageTrack[seat]).toBe('track.voyage.2')
        expect(session.gameState.machineState).toBe(MachineState.PlayingCards)
        expect(session.gameState.getPlayerState(seat).successfulMoves).toBe(1)
    })

    it('4 a stage out of the order throws', () => {
        const draft = new StagedDraft<DiscValues>(DiscStageOrder.filter((s) => s !== 'place'))
        expect(() => {
            draft.set('place', true)
        }).toThrow(OutOfOrder)
    })

    it('8 the draft ends with the displayed state: this seat answers from another browser', async () => {
        const table = hold(await voyage())
        const { session, seat } = table
        await table.host.send(seat, { type: ActionType.PlaceDisc, place: false })
        await settled(session)
        expect(session.discPanel).toBeUndefined()
        expect(session.disc.selection).toEqual({})
        await session.pressTurnTarget(voyageTarget(1))
        expect(table.host.sent.get(seat)).toBeUndefined()
    })
})
describe('S61 History View', () => {
    /** R-3.7.1 A second pawn, stuck at sea, gives a second step: the farmer is the lone piece. */
    async function pickedMove() {
        const table = hold(
            await seatedAtCards(['move', 'tax'], (state, { seat }) => {
                oneFarmerInland(state, seat)
                addPawn(state, seat, 'farmer', 'space.sea.3')
            })
        )
        table.session.pressTurnCard('move')
        flushSync()
        return table
    }

    it('S61 stepping back with a Move picked: no panel, no lit target, nothing dimmed, no send', async () => {
        const table = await pickedMove()
        const { session, seat } = table
        expect(session.movePanel).toBeDefined()
        expect(roleOf(session.boardOffer, spaceTarget(RoadEnd))).toBe('lit')
        expect(session.boardOffer.dimsRest).toBe(true)
        await session.history.goToPreviousAction()
        await settled(session)
        expect(session.isViewingHistory).toBe(true)
        expect(session.turnPanel).toBeUndefined()
        expect(session.movePanel).toBeUndefined()
        expect(session.watchingPanel).toBeUndefined()
        expect(session.boardOffer.targets.size).toBe(0)
        expect(session.boardOffer.dimsRest).toBe(false)

        session.pressTurnCard('move')
        await session.pressTurnTarget(spaceTarget(RoadEnd))
        await session.sendTurnCard()
        await session.sendFollowUp('disc')
        expect(table.host.sent.get(seat)).toBeUndefined()
    })

    it('S61 the staged steps and the card do not come back on leaving History View', async () => {
        const table = await pickedMove()
        const { session } = table
        await session.pressTurnTarget(spaceTarget(RoadEnd))
        flushSync()
        expect(session.boardOffer.trail).toHaveLength(1)
        await session.history.goToPreviousAction()
        await settled(session)
        expect(session.boardOffer.trail).toBeUndefined()

        session.history.goToEnd()
        await settled(session)
        expect(session.isViewingHistory).toBe(false)
        expect(session.turnPanel).toBeDefined()
        expect(session.turn.card).toBeUndefined()
        expect(session.movePanel).toBeUndefined()
        expect(session.boardOffer.trail).toBeUndefined()
    })

    it('S61 stepping back into the question itself: for the decider too it is the outline, with no panel and no press', async () => {
        const table = await afterRepeatedMove()
        const { session, seat } = table
        await session.pressTurnTarget(voyageTarget(1))
        await settled(session)
        const sent = table.host.sent.get(seat)?.length
        for (let steps = 0; steps < 5; steps += 1) {
            if (session.gameState.machineState === MachineState.PlacingDisc) {
                break
            }
            await session.history.goToPreviousAction()
            await settled(session)
        }
        expect(session.isViewingHistory).toBe(true)
        expect(session.gameState.machineState).toBe(MachineState.PlacingDisc)
        expect(session.discPanel).toBeUndefined()
        expect(roleOf(session.boardOffer, voyageTarget(1))).toBe('being-decided')
        expect(session.boardOffer.dimsRest).toBe(false)
        await session.pressTurnTarget(voyageTarget(1))
        await settled(session)
        expect(table.host.sent.get(seat)?.length).toBe(sent)
    })
})

describe('S53 R-4.10, R-4.10-H4 who is asked to feed, on the real session', () => {
    it('S53 the band names the seat asked: not one the NourishPawns Action fed, nor one with no pawn', async () => {
        const table = hold(await atPlayingCards(['tax'], { otherCards: [] }))
        const { host: game, seat, other } = table
        const third = game.order.find((id) => id !== seat && id !== other)
        assertExists(third, 'Three seats play')
        game.edit((state) => {
            threePawns(state, seat)
            holdFood(state, seat, 1)
            fillBarrel(state, seat, 1)
            for (const pawn of state.getPlayerState(third).pawns) {
                delete pawn.spaceId
                delete pawn.character
            }
            state.recomputeRanks()
        })
        const watcher = await game.openSeat(other)
        await game.send(seat, { type: ActionType.ForfeitCard, kind: 'tax' })
        await settled(watcher)
        expect(watcher.gameState.machineState).toBe(MachineState.Nourishing)
        const fed = watcher.actions.findLast((action) => isNourishPawns(action))
        expect(fed?.metadata).toMatchObject({ fed: [{ playerId: other }] })
        expect(watcher.bandWaiting).toEqual([seat])
    })

    it('R-4.10-H4, R-4.4-H1 a seat with no feeding choice but a writ is asked to feed all its pawns, one press each, beside its mat', async () => {
        const table = hold(await atPlayingCards(['tax'], { otherCards: [] }))
        const { host: game, seat } = table
        game.edit((state) => {
            threePawns(state, seat)
            holdFood(state, seat, 3)
            holdWrit(state, seat, 'writ.mandate.5')
        })
        const asked = await game.openSeat(seat)
        await game.send(seat, { type: ActionType.ForfeitCard, kind: 'tax' })
        await settled(asked)
        expect(asked.gameState.machineState).toBe(MachineState.Nourishing)
        expect(asked.gameState.activePlayerIds).toEqual([seat])
        expect(
            asked.nourishPanel?.pawns.map(({ ways }) =>
                ways.filter(({ spent }) => !spent).map(({ feed }) => feed)
            )
        ).toEqual([['food'], ['food'], ['food']])
        expect(asked.mat?.writs).toMatchObject([
            { writId: 'writ.mandate.5', press: expect.any(Function) }
        ])
    })
})
