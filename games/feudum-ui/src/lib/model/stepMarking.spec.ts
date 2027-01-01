import { flushSync } from 'svelte'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { assertExists } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { recordedTable } from '$lib/testing/recordedGame.js'
import { pickCard } from '$lib/testing/sessionSteps.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { isHistoryGroup, type HistoryGroup } from '$lib/utils/actionAggregator.js'
import type { FeudumGameSession } from './session.svelte.js'
import { spacesOf } from './stepShown.js'

let host: FeudumHost | undefined

afterEach(() => {
    vi.restoreAllMocks()
    host?.close()
    host = undefined
})

const Drawn = { isConnected: true }

const marksOf = (session: FeudumGameSession) => session.stepMarking.shown
const groupsOf = (session: FeudumGameSession) => session.historyLog.entries.filter(isHistoryGroup)

function lastWith(session: FeudumGameSession, type: ActionType): HistoryGroup {
    const entry = groupsOf(session).findLast(({ actions }) =>
        actions.some((action) => action.type === type)
    )
    assertExists(entry, `An entry has a ${type}`)
    return entry
}

function lastIndexOf(session: FeudumGameSession, type: ActionType): number {
    const action = session.actions.findLast((each) => each.type === type)
    assertExists(action, `The game has a ${type}`)
    return action.index ?? -1
}

async function goTo(session: FeudumGameSession, index: number) {
    await session.history.goToActionIndex(index, { exact: true })
    await settled(session)
}

async function watching() {
    host = recordedTable().host
    return host.openSpectator()
}

describe('Contract, The step shown: which marks lie on the board', () => {
    it('none on the live table; stepped back the step’s own, with its arrows; none after leaving', async () => {
        const session = await watching()
        expect(marksOf(session)).toBeUndefined()

        const at = lastIndexOf(session, ActionType.Move)
        await goTo(session, at)
        const marks = marksOf(session)
        expect(marks?.spaces.map(({ spaceId }) => spaceId)).toEqual(session.stepPicture?.spaces)
        expect(marks?.arrows.length).toBeGreaterThan(0)
        expect(marks?.seat).toBe(session.currentAction?.playerId)

        await session.history.goToPreviousAction()
        await settled(session)
        expect(marksOf(session)?.key).not.toBe(marks?.key)

        session.history.goToEnd()
        await settled(session)
        expect(marksOf(session)).toBeUndefined()
    })

    it('an entry pointed at on the live table: every place its rows draw, no arrow and nothing gone', async () => {
        const session = await watching()
        const { stepMarking, historyLog } = session
        const pointed = groupsOf(session).filter(
            (entry) => spacesOf(historyLog.rowsOf(entry)).length > 0
        )
        expect(pointed.length).toBeGreaterThan(20)
        for (const entry of pointed) {
            stepMarking.pointAt(entry.id, Drawn)
            flushSync()
            const marks = marksOf(session)
            expect(marks?.spaces.map(({ spaceId }) => spaceId)).toEqual(
                spacesOf(historyLog.rowsOf(entry))
            )
            expect(marks?.arrows).toEqual([])
            expect(marks?.spaces.every(({ gone }) => gone.length === 0)).toBe(true)
            if (entry.playerId) {
                expect(marks?.spaces.every(({ seat }) => seat === entry.playerId)).toBe(true)
            }
        }
        stepMarking.leave()
        flushSync()
        expect(marksOf(session)).toBeUndefined()
    })

    it('stepped back the step’s own marks make way for the entry pointed at, and come back', async () => {
        const session = await watching()
        await goTo(session, lastIndexOf(session, ActionType.Move))
        const own = marksOf(session)
        const other = groupsOf(session).find(
            (entry) => spacesOf(session.historyLog.rowsOf(entry)).length > 0
        )
        assertExists(other, 'An earlier entry names a place')
        session.stepMarking.pointAt(other.id, Drawn)
        flushSync()
        expect(marksOf(session)?.key).toBe(other.id)
        session.stepMarking.leave('another')
        flushSync()
        expect(marksOf(session)?.key).toBe(other.id)
        session.stepMarking.leave(other.id)
        flushSync()
        expect(marksOf(session)).toEqual(own)
    })

    it('an entry the list no longer has marks nothing', async () => {
        const session = await watching()
        const latest = groupsOf(session).findLast(
            (entry) => spacesOf(session.historyLog.rowsOf(entry)).length > 0
        )
        const [first] = groupsOf(session)
        assertExists(latest, 'An entry names a place')
        await goTo(session, first.lastIndex)
        const own = marksOf(session)
        session.stepMarking.pointAt(latest.id, Drawn)
        flushSync()
        expect(marksOf(session)).toEqual(own)
    })

    it('an entry that leaves the list is let go of for good, though it comes back drawn anew', async () => {
        const session = await watching()
        const latest = groupsOf(session).findLast(
            (entry) => spacesOf(session.historyLog.rowsOf(entry)).length > 0
        )
        assertExists(latest, 'An entry names a place')
        const drawn = { isConnected: true }
        session.stepMarking.pointAt(latest.id, drawn)
        flushSync()
        expect(marksOf(session)?.key).toBe(latest.id)

        await goTo(session, latest.firstIndex - 1)
        expect(session.historyLog.entries.some(({ id }) => id === latest.id)).toBe(false)
        expect(marksOf(session)?.key).not.toBe(latest.id)
        drawn.isConnected = false
        session.history.goToEnd()
        await settled(session)
        expect(session.historyLog.entries.some(({ id }) => id === latest.id)).toBe(true)
        expect(marksOf(session)).toBeUndefined()
    })

    it('an entry pointed at keeps its rings as an Action joins it', async () => {
        const session = await watching()
        const entry = groupsOf(session).find(
            ({ actions, firstIndex, lastIndex }) =>
                lastIndex > firstIndex && actions.some(({ type }) => type === ActionType.Move)
        )
        assertExists(entry, 'A turn has a Move and more')
        await goTo(session, entry.lastIndex - 1)
        session.stepMarking.pointAt(entry.id, Drawn)
        flushSync()
        expect(marksOf(session)?.key).toBe(entry.id)
        await goTo(session, entry.lastIndex)
        const joined = groupsOf(session).find(({ id }) => id === entry.id)
        assertExists(joined, 'The entry is in the list still')
        expect(marksOf(session)?.key).toBe(entry.id)
        expect(marksOf(session)?.spaces.map(({ spaceId }) => spaceId)).toEqual(
            spacesOf(session.historyLog.rowsOf(joined))
        )
    })

    it('R-4.10.1 what left a step’s spaces comes into view with them; an entry pointed at has none', async () => {
        const table = await fixtureNamed('nourish-starved').build()
        host = table.host
        const session = await host.openSeat(table.seat)
        const lost: number[] = []
        for (const at of session.actions.flatMap((action, index) =>
            action.type === ActionType.Nourish || action.type === ActionType.NourishPawns
                ? [index]
                : []
        )) {
            await goTo(session, at)
            const { left = [] } = marksOf(session) ?? {}
            expect(session.stepMarking.leftBeside).toEqual(
                left.map(({ spaceId, place }) => ({ spaceId, box: place.box }))
            )
            lost.push(...left.map(({ gone }) => gone.length))
        }
        expect(lost).toEqual([4, 1, 2])
        const [entry] = groupsOf(session)
        session.stepMarking.pointAt(entry.id, Drawn)
        flushSync()
        expect(marksOf(session)?.left).toEqual([])
    })

    it('none in any frame of a replay, pointed at or not', async () => {
        const session = await watching()
        const [entry] = groupsOf(session)
            .filter(({ replays }) => replays)
            .toSorted((a, b) => b.actions.length - a.actions.length)
        const seen: unknown[] = []
        const change = session.boardAnimator.onGameStateChange.bind(session.boardAnimator)
        vi.spyOn(session.boardAnimator, 'onGameStateChange').mockImplementation(async (step) => {
            session.stepMarking.pointAt(entry.id, Drawn)
            seen.push(marksOf(session))
            return change(step)
        })
        await session.historyLog.replay(entry, { holdMs: 0 })
        await settled(session)
        expect(seen.length).toBeGreaterThan(1)
        expect(seen.every((marks) => marks === undefined)).toBe(true)
    })

    it('with a card picked on the live table, pointing marks nothing; stepped back it does', async () => {
        const table = recordedTable('Move')
        host = table.host
        const session = await host.openSeat(table.next)
        const entry = lastWith(session, ActionType.Move)
        session.stepMarking.pointAt(entry.id, Drawn)
        flushSync()
        const lit = session.pickFrame !== undefined || session.boardOffer.targets.size > 0
        if (!lit) {
            expect(marksOf(session)?.key).toBe(entry.id)
            const [kind] = session.gameState.getPlayerState(table.next).hand ?? []
            pickCard(session, kind)
            flushSync()
        }
        expect(session.pickFrame !== undefined || session.boardOffer.targets.size > 0).toBe(true)
        expect(marksOf(session)).toBeUndefined()
        await goTo(session, entry.lastIndex)
        expect(marksOf(session)).toBeDefined()
    })
})
