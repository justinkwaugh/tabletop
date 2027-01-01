import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import { GameSessionMode } from '@tabletop/frontend-components'
import { ActionType, MachineState } from '@tabletop/feudum'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { callTheGame } from '$lib/testing/callTheGame.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { recordedTable } from '$lib/testing/recordedGame.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { isHistoryGroup, type HistoryGroup } from '$lib/utils/actionAggregator.js'
import type { FeudumGameSession } from './session.svelte.js'
import { firstActiveSeat } from './whoLooks.js'

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

const hold = { holdMs: 0 }

const groupsOf = (session: FeudumGameSession) => session.historyLog.entries.filter(isHistoryGroup)

function told(session: FeudumGameSession) {
    const { currentAction, historyLog, ownPlate, mat, playedSlot } = session
    return {
        looks: session.myPlayerId,
        plate: ownPlate && {
            of: ownPlate.playerId,
            cells: ownPlate.cells.map(({ key, count }) => `${key} ${count}`)
        },
        writs: mat && { of: mat.playerId, held: mat.writs.map(({ writId }) => writId) },
        slot: playedSlot.map(({ key }) => key),
        panels: session.gameState.players.map(({ playerId }) => session.seatPanel(playerId)),
        line: currentAction && session.actionLine(currentAction),
        log: groupsOf(session).map(({ actions }) =>
            actions.map((action) => session.actionName(action, historyLog.viewerId))
        )
    }
}

async function stepTo(session: FeudumGameSession, index: number) {
    await session.history.goToActionIndex(index, { exact: true })
    await settled(session)
}

/** Its turn passed on by this many forfeits. */
async function sharedTable(forfeits = 0) {
    const { host: table } = recordedTable('Move')
    host = table
    for (let passed = 0; passed < forfeits; passed += 1) {
        const [asked] = table.state.activePlayerIds
        const card = table.state.players.find(({ playerId }) => playerId === asked)?.hand?.[0]
        assertExists(card, 'The seat on turn holds a card')
        await table.send(asked, { type: ActionType.ForfeitCard, kind: card })
    }
    const [live] = table.state.activePlayerIds
    const screen = await table.openHotseat()
    const own = await table.openSeat(live)
    flushSync()
    expect(screen.myPlayerId).toBe(live)
    return { host: table, live, screen, own }
}

/** R-4.4.4 The last step before the live one at which another seat was active and held a writ. */
function anothersMoment({ screen, live }: Awaited<ReturnType<typeof sharedTable>>) {
    const turn = groupsOf(screen).findLast(
        ({ kind, playerId, replays }) => kind === 'turn' && replays && playerId !== live
    )
    assertExists(turn?.playerId, 'Another seat has had a turn that can be replayed')
    return { turn, other: turn.playerId }
}

describe('R-5.1, R-4.4.4 Contract, Hidden information: who looks on one screen for all seats', () => {
    it("stepped back to another seat's turn, the page is still the live seat's: its plate, its writs, its hand", async () => {
        const table = await sharedTable()
        const { screen, live } = table
        const { turn, other } = anothersMoment(table)

        await stepTo(screen, turn.jumpIndex)
        await settled(screen)

        const theirs = screen.gameState.getPlayerState(other)
        expect(theirs.writs?.length).toBeGreaterThan(0)
        expect(screen.isViewingHistory).toBe(true)
        expect(screen.myPlayerId).toBe(live)
        expect(screen.historyLog.viewerId).toBe(live)
        expect(screen.ownPlate?.playerId).toBe(live)
        expect(screen.mat?.playerId ?? live).toBe(live)
        const panel = JSON.stringify(screen.seatPanel(other))
        for (const writId of theirs.writs ?? []) {
            expect(JSON.stringify(screen.mat ?? {})).not.toContain(writId)
            expect(panel).not.toContain(writId)
        }
    })

    it.each([0, 1, 2, 3, 4])(
        "by an entry's press and by the step buttons it tells what the live seat's own page tells, %i turns on",
        async (forfeits) => {
            const { screen, own } = await sharedTable(forfeits)
            const last = groupsOf(screen)
                .slice(-14)
                .map(({ lastIndex }) => lastIndex)
                .toReversed()
            for (const index of last) {
                await stepTo(screen, index)
                await stepTo(own, index)
                expect(told(screen)).toEqual(told(own))
            }
            for (const step of [
                'goToPreviousAction',
                'goToPreviousAction',
                'goToNextAction'
            ] as const) {
                await screen.history[step]()
                await settled(screen)
                assertExists(screen.currentAction?.index, 'A step stands')
                await stepTo(own, screen.currentAction.index)
                expect(told(screen)).toEqual(told(own))
            }
        },
        60_000
    )

    it("a replay of another seat's turn stays the live seat's through every change, and after it", async () => {
        const table = await sharedTable()
        const { screen, live } = table
        const { turn, other } = anothersMoment(table)
        const seen: { active: readonly string[]; looks: unknown }[] = []
        const { boardAnimator } = screen
        const change = boardAnimator.onGameStateChange.bind(boardAnimator)
        vi.spyOn(boardAnimator, 'onGameStateChange').mockImplementation(async (step) => {
            seen.push({
                active: step.from?.activePlayerIds ?? [],
                looks: [
                    screen.myPlayerId,
                    screen.ownPlate?.playerId,
                    screen.mat?.playerId ?? live,
                    screen.historyLog.viewerId
                ]
            })
            return change(step)
        })

        await screen.historyLog.replay(turn, hold)
        await settled(screen)

        expect(seen.some(({ active }) => active.includes(other))).toBe(true)
        expect(seen.map(({ looks }) => looks)).toEqual(seen.map(() => [live, live, live, live]))
        expect(screen.myPlayerId).toBe(live)
    })

    it('a hand another seat chose then is a row of backs, and the live seat’s its own cards', async () => {
        const { screen, live, own } = await sharedTable()
        const hands = groupsOf(screen).findLast(({ kind }) => kind === 'hands')
        assertExists(hands, 'The hands were chosen')
        const middle = hands.actions.find(
            ({ type, playerId }) => type === ActionType.FinaliseHand && playerId !== live
        )
        assertExists(middle?.index, 'Another seat chose its hand')

        await stepTo(screen, middle.index)
        await stepTo(own, middle.index)

        expect(screen.gameState.machineState).toBe(MachineState.SelectingHands)
        expect(told(screen)).toEqual(told(own))
    })

    it("a finished game is no seat's: stepped back and replayed it stays so, in the line under the map too", async () => {
        const { host: table } = recordedTable()
        host = table
        const screen = await table.openHotseat()
        const watcher = await table.openSpectator()
        expect(screen.myPlayerId).toBeUndefined()

        const drew = groupsOf(screen).findLast(({ actions }) =>
            actions.some(({ type }) => type === ActionType.KeepWrits)
        )
        assertExists(drew, 'A turn drew writs')
        const kept = drew.actions.find(({ type }) => type === ActionType.KeepWrits)
        assertExists(kept?.index, 'and kept some')
        for (const index of [kept.index, drew.lastIndex]) {
            await stepTo(screen, index)
            await stepTo(watcher, index)
            expect(told(screen)).toEqual(told(watcher))
        }

        const looks = new Set<string | undefined>()
        const { boardAnimator } = screen
        const change = boardAnimator.onGameStateChange.bind(boardAnimator)
        vi.spyOn(boardAnimator, 'onGameStateChange').mockImplementation(async (step) => {
            looks.add(screen.myPlayerId)
            looks.add(screen.ownPlate?.playerId)
            looks.add(screen.mat?.playerId)
            return change(step)
        })
        const turn = groupsOf(screen).findLast(({ replays }) => replays)
        assertExists(turn, 'A turn can be replayed')
        await screen.historyLog.replay(turn, hold)
        await settled(screen)
        expect([...looks]).toEqual([undefined])
    }, 60_000)
})

describe('R-X.1 A game called on one screen for all seats', () => {
    it.each([
        ['the first of its players', true],
        ['nobody', false]
    ])(
        'won by %s it is no seat’s: stepped back and replayed it tells what a watcher’s page does',
        async (_whom, won) => {
            const { host: table } = recordedTable('Move')
            host = table
            callTheGame(table, won ? table.game.players[0].id : undefined)
            const screen = await table.openHotseat()
            const watcher = await table.openSpectator()
            expect(screen.gameCall).toBeDefined()
            expect(screen.myPlayerId).toBeUndefined()
            const groups = groupsOf(screen)
            for (const { lastIndex } of groups.slice(-8).toReversed()) {
                await stepTo(screen, lastIndex)
                await stepTo(watcher, lastIndex)
                expect(screen.myPlayerId).toBeUndefined()
                expect(told(screen)).toEqual(told(watcher))
            }

            const looks = new Set<string | undefined>()
            const { boardAnimator } = screen
            const change = boardAnimator.onGameStateChange.bind(boardAnimator)
            vi.spyOn(boardAnimator, 'onGameStateChange').mockImplementation(async (step) => {
                looks.add(screen.myPlayerId)
                looks.add(screen.ownPlate?.playerId)
                looks.add(screen.mat?.playerId)
                return change(step)
            })
            screen.history.goToEnd()
            await settled(screen)
            const turn = groups.findLast(({ replays }) => replays)
            assertExists(turn, 'A turn can be replayed')
            await screen.historyLog.replay(turn, hold)
            await settled(screen)
            expect([...looks]).toEqual([undefined])
        },
        60_000
    )
})

describe('Contract, The own plate: the first of several active seats', () => {
    it('is the first of the table’s players, in whatever order the game names them', async () => {
        const { screen } = await sharedTable()
        const ids = screen.game.players.map(({ id }) => id)
        expect(firstActiveSeat(screen.game, ids.slice(1).toReversed())).toBe(ids[1])
        expect(firstActiveSeat(screen.game, [])).toBeUndefined()
    })
})

describe('Contract, The own plate: a page with a rule of its own keeps it', () => {
    async function steppedTo(session: FeudumGameSession, turn: HistoryGroup) {
        await stepTo(session, turn.jumpIndex)
        await settled(session)
        expect(session.isViewingHistory).toBe(true)
    }

    it('viewed as the other seat it is the platform’s other seat of the step', async () => {
        const table = await sharedTable()
        const { screen, live } = table
        screen.setViewingAsNonActivePlayer(true)
        await steppedTo(screen, anothersMoment(table).turn)

        expect(screen.myPlayerId).toBe(screen.myPlayer?.id)
        expect(screen.gameState.activePlayerIds).not.toContain(screen.myPlayerId)
        screen.setViewingAsNonActivePlayer(false)
        flushSync()
        expect(screen.myPlayerId).toBe(live)
    })

    it('exploring it is the seat active at the step, and a replay there stays who it was', async () => {
        const table = await sharedTable()
        const { screen, live } = table
        screen.mode = GameSessionMode.Explore
        const { turn, other } = anothersMoment(table)
        await steppedTo(screen, turn)
        expect(screen.myPlayerId).toBe(screen.gameState.activePlayerIds[0])
        screen.history.goToEnd()
        await settled(screen)

        const looks = new Set<string | undefined>()
        const { boardAnimator } = screen
        const change = boardAnimator.onGameStateChange.bind(boardAnimator)
        vi.spyOn(boardAnimator, 'onGameStateChange').mockImplementation(async (step) => {
            looks.add(screen.historyLog.viewerId)
            return change(step)
        })
        await screen.historyLog.replay(turn, hold)
        await settled(screen)
        expect(other).not.toBe(live)
        expect([...looks]).toEqual([live])
    })

    it('an administrator’s is the seat the platform has it act for', async () => {
        const table = await sharedTable()
        const { screen } = table
        Object.defineProperty(screen, 'isActingAdmin', { get: () => true })
        await steppedTo(screen, anothersMoment(table).turn)
        expect(screen.myPlayerId).toBe(screen.myPlayer?.id)
    })

    it('a seat’s own page is its own at every step', async () => {
        const table = await sharedTable()
        const { own, live } = table
        await steppedTo(own, anothersMoment(table).turn)
        expect(own.myPlayerId).toBe(live)
    })
})

describe('R-4.4-H5 Another seat’s writs lying open on a shared screen', () => {
    it('are put away by a step back, and stay away on the way back', async () => {
        const { host: table } = await fixtureNamed('writs-other').build()
        host = table
        const screen = await table.openHotseat()
        const [press] = screen.gameState.players.flatMap(
            ({ playerId }) => screen.writsPressOf(playerId) ?? []
        )
        assertExists(press, 'Another seat holds writs')
        press.press()
        flushSync()
        expect(screen.theirWrits).toBeDefined()

        await screen.history.goToPreviousAction()
        await settled(screen)
        expect(screen.isViewingHistory).toBe(true)
        expect(screen.theirWrits).toBeUndefined()
        screen.history.goToEnd()
        await settled(screen)
        expect(screen.theirWrits).toBeUndefined()
    })
})
