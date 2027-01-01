import { buildFeudum, giveSeal, holdWrit } from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
    ActionType,
    DiscardAnyTime,
    MachineState,
    isBeginDawn,
    isRollProgressDie,
    isScoreGame,
    placeMarker,
    type WritId
} from '@tabletop/feudum'
import { assertExists } from '@tabletop/common'
import { AnimationContext } from '@tabletop/frontend-components'
import { blockOf, linesOf } from '$lib/testing/actionPanelView.js'
import {
    askedToDefend,
    askedToStarve,
    pickedConquer,
    type AskTable
} from '$lib/testing/askTable.js'
import {
    atCollecting,
    atNourishing,
    fillBarrel,
    holdFood,
    seatedAtCards,
    threePawns
} from '$lib/testing/followUpTable.js'
import { playOutRound, tendLandscape, type DawnEpoch } from '$lib/testing/roundEndTable.js'
import { describeAction } from './actionDescription.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { atPlayingCards, emptySpaces, giveGood, returnGoods } from '$lib/testing/turnTable.js'

import { dawnTableRows, ScoreColumns, scoresIn } from './dawnScores.js'
import { tileName } from './tileName.js'
import type { FeudumGameSession } from './session.svelte.js'
import { answerOnBoard } from '$lib/testing/sessionSteps.js'

/** R-4.11 */
function rollLinesOf(view: Parameters<typeof linesOf>[0]): readonly string[] {
    return linesOf(view).filter((text) => /removed|dawns/.test(text))
}

const hosts: FeudumHost[] = []

function hold<T extends { host: FeudumHost }>(table: T): T {
    hosts.push(table.host)
    return table
}

afterEach(() => {
    for (const host of hosts.splice(0)) {
        host.close()
    }
})

/**
 * Differ between any two tables: the checksum hashes each Action's generated id and index
 * (`calculateActionChecksum`).
 */
const Generated = ['id', 'createdAt', 'updatedAt', 'actionChecksum']

function isChecksumPatch(entry: unknown): boolean {
    return (
        typeof entry === 'object' &&
        entry !== null &&
        'path' in entry &&
        entry.path === '/actionChecksum'
    )
}

/** What survives in markup and on the wire. */
function plain(value: unknown): unknown {
    return JSON.parse(
        JSON.stringify(value, (key, entry: unknown) => {
            if (Generated.includes(key) || isChecksumPatch(entry)) {
                return undefined
            }
            return entry instanceof Map ? [...entry.entries()] : entry
        })
    )
}

function seen(session: FeudumGameSession, order: readonly string[]) {
    return plain({
        panel: session.actionPanel,
        watching: session.watchingPanel,
        band: session.bandWaiting,
        tally: session.boardFight?.tally,
        answer: session.boardAnswer,
        hand: session.bottomHand,
        board: session.boardOffer,
        seats: order.map((playerId) => session.seatPanel(playerId)),
        isMyTurn: session.isMyTurn,
        valid: session.validActionTypes,
        undo: session.undoableAction,
        popup: session.boardPopup,
        state: session.gameState.dehydrate(),
        actions: session.actions
    })
}

/** R-4.4-H5 Its holder may discard it at any time. */
const AnyTimeWrit: WritId = 'writ.mandate.1'

/** R-3.14-H1 The asked seat's hand is the one difference: the hand's size is the same. */
const Held = ['defend', 'tax'] as const
const NotHeld = ['tax', 'guild'] as const

/**
 * One world at a time: the harness's notification service is shared, so two open tables would hear
 * each other.
 */
async function worldOf<T extends { host: FeudumHost }, R>(
    build: () => Promise<T>,
    read: (table: T) => R | Promise<R>
): Promise<R> {
    const table = await build()
    const result = await read(table)
    table.host.close()
    return result
}

describe('S34, R-3.14-H1 no other seat depends on whether Defend is held', () => {
    const others = ({ session, third, host }: AskTable) =>
        [session, third].map((seat) => seen(seat, host.order))

    it('S34 before the send: the attacker reads the same chip and board offer, which send the ask', async () => {
        const read = ({ session, host }: AskTable) => ({
            board: plain(session.boardOffer),
            seen: seen(session, host.order)
        })
        const held = await worldOf(() => pickedConquer(Held), read)
        const not = await worldOf(() => pickedConquer(NotHeld), read)
        expect(JSON.stringify(held.board)).toMatch(/attack \d+ against defence \d+/)
        expect(not).toEqual(held)
    })

    it('S34 while asked: the attacker and the third seat derive the same in every field', async () => {
        const read = (table: AskTable) => ({
            others: others(table),
            asked: plain(table.asked.boardAnswer)
        })
        const held = await worldOf(() => askedToDefend(Held), read)
        const not = await worldOf(() => askedToDefend(NotHeld), read)
        expect(not.others).toEqual(held.others)
        expect(not.asked).not.toEqual(held.asked)
    })

    it('S34 once it stands: the same, whichever hand let it stand', async () => {
        const read = async (table: AskTable) => {
            await answerOnBoard(table.asked, 'cross')
            await settled(table.asked)
            await settled(table.session)
            await settled(table.third)
            return others(table)
        }
        const held = await worldOf(() => askedToDefend(Held), read)
        const not = await worldOf(() => askedToDefend(NotHeld), read)
        expect(not).toEqual(held)
    })

    it('S38 starving: the attacker and the third seat derive the same in every field', async () => {
        const read = (table: AskTable) => ({
            others: others(table),
            asked: plain(table.asked.boardAnswer)
        })
        const held = await worldOf(() => askedToStarve(Held), read)
        const not = await worldOf(() => askedToStarve(NotHeld), read)
        expect(not.others).toEqual(held.others)
        expect(not.asked).not.toEqual(held.asked)
    })

    it('S38 once let go: the same, whichever hand let it go', async () => {
        const read = async (table: AskTable) => {
            await answerOnBoard(table.asked, 'cross')
            await settled(table.asked)
            await settled(table.session)
            await settled(table.third)
            return others(table)
        }
        const held = await worldOf(() => askedToStarve(Held), read)
        const not = await worldOf(() => askedToStarve(NotHeld), read)
        expect(not).toEqual(held)
    })

    it("R-3.14.1 no line, button or chip elsewhere names the asked seat's hand", async () => {
        const table = hold(await askedToDefend(Held))
        for (const seat of [table.session, table.third]) {
            expect(JSON.stringify(plain(seat.actionPanel))).not.toMatch(/Defend|holds?\b/)
        }
    })

    it('R-3.14.1 the seat is asked in both worlds: nothing goes for it, however long it waits', async () => {
        for (const hand of [Held, NotHeld]) {
            await worldOf(
                () => askedToDefend(hand),
                async (table) => {
                    const before = table.host.actions.length
                    await settled(table.asked)
                    await settled(table.session)
                    expect(table.host.actions).toHaveLength(before)
                    expect(table.asked.gameState.machineState).toBe(MachineState.AwaitingDefence)
                    expect(table.asked.isMyTurn).toBe(true)
                }
            )
        }
    })
})

/** A spoken one is a screen reader's alone. */
function drawnLines({ actionPanel }: FeudumGameSession): readonly string[] {
    return actionPanel.blocks.flatMap((block) =>
        block.kind === 'line' && block.role !== 'spoken' ? [block.text] : []
    )
}

describe('Render ownership: each shared row reads the same for every seat', () => {
    it('the combat tally at the fight: the same for attacker, defender and third seat', async () => {
        const table = hold(await askedToDefend(Held))
        const { session, asked, third } = table
        const tally = third.boardFight?.tally
        expect(tally?.attack.length).toBeGreaterThan(0)
        expect(plain(session.boardFight?.tally)).toEqual(plain(tally))
        expect(plain(asked.boardFight?.tally)).toEqual(plain(tally))
        // R-4.8.2
        for (const seat of [session, asked, third]) {
            expect(seat.actionPanel.blocks.map(({ kind }) => kind)).not.toContain('tally')
        }
    })

    it('R-3.14.1 "Waiting on" the defender reads once for every seat but the defender, who reads it nowhere', async () => {
        const table = hold(await askedToDefend(Held))
        const { session, asked, third } = table
        const answers = `Waiting on ${asked.getPlayerName(table.other)}.`
        const timesRead = (seat: FeudumGameSession) =>
            JSON.stringify(plain(seat.actionPanel)).split(answers).length - 1
        expect(timesRead(session)).toBe(1)
        expect(timesRead(third)).toBe(1)
        expect(timesRead(asked)).toBe(0)
    })

    it('R-4.8 a flipped Defend is what the tally reads, once it has been shown', async () => {
        const table = hold(
            await askedToDefend(Held, (state, seat) => {
                giveGood(state, seat, 'saltpeter')
            })
        )
        const { session, asked, third } = table
        await answerOnBoard(asked, 'chip')
        await settled(asked)
        await settled(session)
        await settled(third)
        const defend = third.boardFight?.tally.defence.find(({ art }) => art.kind === 'defend')
        expect(defend?.value).toBe(1)
        expect(plain(asked.boardFight?.tally)).toEqual(plain(third.boardFight?.tally))
    })

    it('S53 R-4.10-H4 while a seat feeds the band names it, and no panel says anything', async () => {
        const table = hold(
            await atNourishing((state, { seat }) => {
                threePawns(state, seat)
                holdFood(state, seat, 1)
                fillBarrel(state, seat, 1)
            })
        )
        const other = await table.host.openSeat(table.other)
        await settled(other)
        expect(other.bandWaiting).toEqual([table.seat])
        const name = other.getPlayerName(table.seat)
        expect(linesOf(other.actionPanel, 'spoken')[0]).toBe(`Waiting on ${name}.`)
        expect(
            other.actionPanel.blocks.every(
                (block) => block.kind === 'line' && block.role === 'spoken'
            )
        ).toBe(true)
        expect(table.session.bandWaiting).toBeUndefined()
        expect(table.session.actionPanel.blocks).toEqual([])
    })

    it('S55 a seat collecting has no list, nor has one who waits: the band names who still collects', async () => {
        const table = hold(await atCollecting())
        const other = await table.host.openSeat(table.other)
        await settled(other)
        expect(table.session.actionPanel.blocks).toEqual([])
        const name = other.getPlayerName(table.seat)
        expect(linesOf(other.actionPanel, 'spoken')[0]).toBe(`Waiting on ${name}.`)
        expect(
            other.actionPanel.blocks.every(
                (block) => block.kind === 'line' && block.role === 'spoken'
            )
        ).toBe(true)
        expect(table.session.bandWaiting).toBeUndefined()
        expect(other.bandWaiting).toEqual([table.seat])
    })

    it('R-3.1-H1 the seats waited on: the same for a seat that has finalised and a watcher', async () => {
        const { host } = await atPlayingCards(['move', 'tax'])
        hosts.push(host)
        const [first, ...rest] = host.order
        host.edit((state) => {
            state.flow.selection = { finalised: [first] }
            state.machineState = MachineState.SelectingHands
            state.activePlayerIds = rest
        })
        const done = await host.openSeat(first)
        const watching = await host.openSpectator()
        await settled(done)
        await settled(watching)
        expect(done.handPanel?.waitingOn).toEqual(rest)
        expect(watching.handPanel?.waitingOn).toEqual(rest)
        expect(done.actionPanel.blocks.some(({ kind }) => kind === 'line')).toBe(false)
    })
})

describe('R-X.1 the waiting view names who decides and what', () => {
    it('S32 the asked seat, never the one whose turn it is, for the attacker and the third seat', async () => {
        const table = hold(await askedToDefend(Held))
        const { session, asked, third } = table
        expect(session.bandWaiting).toEqual([table.other])
        expect(third.bandWaiting).toEqual([table.other])
        expect(asked.bandWaiting).toBeUndefined()
        for (const seat of [session, asked, third]) {
            expect(drawnLines(seat)).toEqual([])
        }
    })

    it('S18 the drawn count as backs, "keeps 1"; a hidden hand gives no line', async () => {
        const table = hold(
            await seatedAtCards(['explore', 'tax'], (state, { seat }) => {
                placeMarker(state, seat, emptySpaces(state, 'outpost')[0])
                buildFeudum(state, seat, emptySpaces(state, 'farm')[0])
                state.recomputeRanks()
                returnGoods(state, seat)
            })
        )
        const other = await table.host.openSeat(table.other)
        table.session.pressTurnCard('explore')
        flushSync()
        await table.session.sendTurnCard()
        await settled(table.session)
        await settled(other)
        expect(blockOf(other.actionPanel, 'backs')?.count).toBe(3)
        expect(other.bandWaiting).toEqual([table.seat])
    })

    it.each([
        MachineState.PlayingCards,
        MachineState.PlacingDisc,
        MachineState.InspectingHarvest,
        MachineState.DiscardingWrits
    ])('%s reads "Waiting on" and the seat, nothing of what it decides', async (machine) => {
        const table = hold(await atPlayingCards(['tax', 'move']))
        table.host.edit((state) => {
            state.machineState = machine
            state.activePlayerIds = [table.seat]
        })
        const other = await table.host.openSeat(table.other)
        await settled(other)
        expect(other.bandWaiting).toEqual([table.seat])
        expect(drawnLines(other)).toEqual([])
        const name = other.getPlayerName(table.seat)
        expect(linesOf(other.actionPanel, 'spoken')[0]).toBe(`Waiting on ${name}.`)
    })
})

describe('S54 R-4.11, R-4.12 the round’s end and the dawn', () => {
    it('S54 every seat’s places in the dawn’s table add up to its Action’s points', async () => {
        const { host } = hold(await playOutRound(2))
        const dawn = host.actions.find((action) => isBeginDawn(action))
        const record = isBeginDawn(dawn) ? dawn.metadata : undefined
        assertExists(record, 'The dawn played')
        expect(record.epoch).toBe('track.epoch.ii')
        const scores = ScoreColumns.flatMap((column) => scoresIn(record, column))
        const rows = dawnTableRows(record, scores, ScoreColumns)
        expect(rows.map(({ total }) => total)).toEqual(record.sheet.map(({ total }) => total))
        expect(rows.map(({ playerId }) => playerId)).toEqual(
            record.sheet.map(({ playerId }) => playerId)
        )
    })

    it('S54 the roll that takes a tile is told in the history, not the panel, to every seat', async () => {
        // No epoch change: the tile removed is whichever the die names.
        const table = hold(await playOutRound(undefined))
        const { host, sessions } = table
        const roll = host.actions.findLast((action) => isRollProgressDie(action))
        assertExists(roll, 'The round ended with a roll')
        const removed = isRollProgressDie(roll) ? roll.metadata?.removed : undefined
        assertExists(removed, 'R-4.11 With a stack showing, the fixed die takes a tile')
        const name = tileName(removed.tileId)
        for (const seat of sessions) {
            expect(rollLinesOf(seat.actionPanel)).toEqual([])
            const told = describeAction(roll, {
                viewerId: seat.myPlayerId,
                nameOf: (playerId) => seat.getPlayerName(playerId),
                dummyName: String
            })
            expect(told).toContain(`${name} removed`)
        }
    })

    it("R-4.12.4 the map's new goods and (III) the guild refill read in the history", async () => {
        const table = hold(await playOutRound(3))
        const { session, host } = table
        const told = (type: ActionType) => {
            const action = host.actions.findLast((each) => each.type === type)
            assertExists(action, `The dawn played ${type}`)
            return describeAction(action, {
                viewerId: session.myPlayerId,
                nameOf: (playerId) => session.getPlayerName(playerId),
                dummyName: String
            })
        }
        expect(told(ActionType.ReplenishMap)).toMatch(/new goods/i)
        expect(told(ActionType.ReplenishGuilds)).toMatch(/guilds refilled/i)
    })

    it('R-4.12.3 a serf asked to collect has no table of the dawn, and its place is kept till all have answered', async () => {
        const table = hold(
            await playOutRound(2, (state, { seat, other }) => {
                tendLandscape(state, other, seat)
            })
        )
        const { session, sessions } = table
        expect(session.gameState.machineState).toBe(MachineState.CollectingLandscapes)
        expect(session.dawnTable).toBeUndefined()
        expect(session.dawnPlaceKept).toBe(true)
        for (const spaceId of session.landscapes.open) {
            await session.pressCollect(spaceId, 'leave')
        }
        for (const seat of sessions) {
            await settled(seat)
        }
        flushSync()
        expect(session.gameState.machineState).toBe(MachineState.SelectingHands)
        expect(session.dawnPlaceKept).toBe(false)
    })

    it('R-4.12.3 two serfs asked at once: every other seat reads whom it waits on, and after one answers the other alone', async () => {
        const table = hold(
            await playOutRound(2, (state, { seat, other }) => {
                const ruler = state.players.find(
                    ({ playerId }) => ![seat, other].includes(playerId)
                )
                assertExists(ruler, 'R-1.4 A third seat rules them')
                tendLandscape(state, ruler.playerId, seat)
                tendLandscape(state, ruler.playerId, other)
            })
        )
        const { host, seat, other, sessions } = table
        const sessionOf = (playerId: string) => {
            const own = sessions.find(({ myPlayerId }) => myPlayerId === playerId)
            assertExists(own, 'Each seat has its screen')
            return own
        }
        const [first, last] = host.order.filter((playerId) => [seat, other].includes(playerId))
        const third = sessions.find(({ myPlayerId }) => ![first, last].includes(myPlayerId ?? ''))
        assertExists(third, 'A third seat watches')
        const nameOf = (playerId: string) => third.getPlayerName(playerId)
        expect(third.gameState.machineState).toBe(MachineState.CollectingLandscapes)
        expect(third.bandWaiting).toEqual([first, last])
        expect(linesOf(third.actionPanel, 'spoken')).toContain(
            `Waiting on ${nameOf(first)} and ${nameOf(last)}.`
        )
        for (const [asked, awaited] of [
            [first, last],
            [last, first]
        ]) {
            expect(sessionOf(asked).watchingPanel?.waitingOn).toEqual([awaited])
            expect(sessionOf(asked).isMyTurn).toBe(true)
            expect(sessionOf(asked).bandWaiting).toBeUndefined()
        }

        await host.send(first, { type: ActionType.CollectLandscapes, spaceIds: [] })
        for (const one of sessions) {
            await settled(one)
        }
        flushSync()

        expect(third.gameState.machineState).toBe(MachineState.CollectingLandscapes)
        expect(third.bandWaiting).toEqual([last])
        expect(sessionOf(first).bandWaiting).toEqual([last])
        expect(sessionOf(last).watchingPanel).toBeUndefined()
        expect(sessionOf(last).isMyTurn).toBe(true)
    })

    it('R-4.4-H5, R-4.12.3 a writ discarded at any time while a serf collects leaves the collecting as it was', async () => {
        const table = hold(
            await playOutRound(2, (state, { seat, other }) => {
                tendLandscape(state, other, seat)
                holdWrit(state, other, AnyTimeWrit)
            })
        )
        const { session, sessions, host, other } = table
        expect(session.gameState.machineState).toBe(MachineState.CollectingLandscapes)
        const lines = rollLinesOf(session.actionPanel)

        await host.send(other, {
            type: ActionType.DiscardWrit,
            writId: AnyTimeWrit,
            ...DiscardAnyTime
        })
        for (const seat of sessions) {
            await settled(seat)
        }
        flushSync()
        expect(host.actions.at(-1)).toMatchObject({ type: ActionType.DiscardWrit, playerId: other })
        expect(session.gameState.machineState).toBe(MachineState.CollectingLandscapes)
        expect(rollLinesOf(session.actionPanel)).toEqual(lines)
    })

    it('R-X.1 History View draws no table of the dawn', async () => {
        const table = hold(await playOutRound(2))
        await table.session.history.goToPreviousAction()
        await settled(table.session)
        expect(table.session.dawnTable).toBeUndefined()
        expect(table.session.dawnPlaceKept).toBe(false)
    })
})

describe('S56 R-6.2, R-6.3 the end table', () => {
    const finalEpoch: DawnEpoch = 5
    const clock = () => new AnimationContext().actionTimeline.parent

    // The final scores play for some seconds, so their clock runs faster here.
    beforeEach(() => {
        clock()?.timeScale(40)
    })
    afterEach(() => {
        clock()?.timeScale(1)
    })

    it('S56 it is the same for every seat, one row per seat, from ScoreGame, and leaves the panel empty', async () => {
        const table = hold(await playOutRound(finalEpoch))
        const { sessions, session, host } = table
        expect(session.gameState.machineState).toBe(MachineState.EndOfGame)
        const score = host.actions.find((action) => isScoreGame(action))
        assertExists(score, 'The game was scored')
        const { gameEnd: end } = session
        assertExists(end, 'The end table sums the game')
        for (const seat of sessions) {
            expect(seat.gameEnd).toEqual(end)
            expect(seat.actionPanel.blocks).toEqual([])
        }
        const rows = isScoreGame(score) ? score.metadata?.sheet : undefined
        assertExists(rows, 'ScoreGame carries the sheet')
        expect(end.rows.map(({ playerId }) => playerId).toSorted()).toEqual(
            rows.map(({ playerId }) => playerId).toSorted()
        )
        for (const column of end.rows) {
            const row = rows.find(({ playerId }) => playerId === column.playerId)
            expect(column.voyage.vp).toBe(row?.voyage.vp)
            expect(column.largeEmpire.vp).toBe(row?.largeEmpire.vp)
            expect(column.shillings.vp).toBe(row?.shillings.vp)
            expect(column.charters).toEqual(row?.charters)
            expect(column.score).toBe(row?.score)
            expect(column.fifthDawn).toBeTypeOf('number')
        }
        const winners = isScoreGame(score) ? score.metadata?.winners : []
        expect(end.rows.filter(({ winner }) => winner).map(({ playerId }) => playerId)).toEqual(
            winners
        )
        expect(end.winners).toEqual(winners)
    })

    it('S56 R-6.3 every row adds up to its total, with what was scored before the V dawn', async () => {
        const Banked = 11
        const table = hold(
            await playOutRound(finalEpoch, (state) => {
                for (const player of state.players) {
                    player.score += Banked
                }
            })
        )
        const end = table.session.gameEnd
        assertExists(end, 'The game was scored')
        for (const column of end.rows) {
            const rows = [
                column.beforeDawn,
                column.fifthDawn ?? 0,
                column.voyage.vp,
                column.largeEmpire.vp,
                column.shillings.vp,
                ...column.charters.map(({ vp }) => vp)
            ]
            expect(rows.reduce((sum, vp) => sum + vp, 0)).toBe(column.score)
            expect(column.beforeDawn).toBeGreaterThanOrEqual(Banked)
        }
    })

    it('S56 R-4.4.3 a charter held with a seal is sealed at the end, and its points are in the table for every seat', async () => {
        const Sealed = 'writ.charter.monster-defeat'
        const table = hold(
            await playOutRound(finalEpoch, (state, { seat }) => {
                giveSeal(state, seat)
                holdWrit(state, seat, Sealed)
            })
        )
        for (const seat of table.sessions) {
            const column = seat.gameEnd?.rows.find(({ playerId }) => playerId === table.seat)
            expect(column?.charters.map(({ writId }) => writId)).toEqual([Sealed])
            expect(column?.charters[0].vp).toBeTypeOf('number')
        }
    })

    it('S56 R-6.3 the barrel that breaks a tie is named, and the winner is the fuller barrel', async () => {
        // A first table reads what each seat scores; the second starts each so that all three tie.
        const untied = await worldOf(
            () => playOutRound(finalEpoch),
            ({ host }) => {
                const final = host.actions.find((action) => isScoreGame(action))
                const sheet = isScoreGame(final) ? final.metadata?.sheet : undefined
                assertExists(sheet, 'ScoreGame carries the sheet')
                return sheet
            }
        )
        const best = Math.max(...untied.map(({ score }) => score))
        const table = hold(
            await playOutRound(finalEpoch, (state, { seat }) => {
                for (const { playerId, score } of untied) {
                    state.getPlayerState(playerId).score += best - score
                }
                fillBarrel(state, seat, 2)
            })
        )
        const score = table.host.actions.find((action) => isScoreGame(action))
        const metadata = isScoreGame(score) ? score.metadata : undefined
        assertExists(metadata?.barrelTieBreak, 'The vp were tied')
        const barrel = metadata.barrelTieBreak.find(({ playerId }) => playerId === table.seat)
        expect(barrel?.barrel).toBeGreaterThan(0)
        for (const seat of table.sessions) {
            const summary = seat.gameEnd
            expect(summary?.tieBreak?.broken).toBe(true)
            expect(summary?.tieBreak?.seats).toContainEqual({
                playerId: table.seat,
                barrel: barrel?.barrel
            })
            expect(summary?.winners).toEqual([table.seat])
            expect(seat.endWinners).toEqual([table.seat])
        }
    })

    it('S56 R-6.3 one step back in History has no table and names no winner; the last step has both', async () => {
        const { session } = hold(await playOutRound(finalEpoch))
        const { gameEnd, endWinners } = session
        assertExists(gameEnd, 'The game was scored')
        await session.history.goToPreviousAction()
        await settled(session)
        expect(session.gameEnd).toBeUndefined()
        expect(session.endWinners).toEqual([])
        await session.history.goToNextAction()
        await settled(session)
        expect(session.gameEnd).toEqual(gameEnd)
        expect(session.endWinners).toEqual(endWinners)
    })
})
