import { afterEach, describe, expect, it } from 'vitest'
import { ActionSource, isCallGameAction } from '@tabletop/common'
import { INITIAL_OFFERING, isBuildTrack, isDrawCard, isPlayCard } from '@tabletop/prairie-railroads'
import {
    calledTable,
    disposeSessions,
    finishedTable,
    finishedTableWhere
} from '$lib/testing/sessionHarness.js'
import { entryActions, historyEntries, viewedStep } from './history.js'

afterEach(() => disposeSessions())

const { actions } = finishedTable(4)
const entries = historyEntries(actions)

describe('the history’s entries', () => {
    it('hold every action once, oldest first', () => {
        expect(entries.flatMap(entryActions).map((action) => action.id)).toEqual(
            actions.map((action) => action.id)
        )
    })

    it('open with an entry per initial offering, in offering order, with its free segment', () => {
        const offerings = entries.filter((entry) => entry.kind === 'offering')
        expect(offerings.map((entry) => entry.railroadId)).toEqual(INITIAL_OFFERING)
        expect(entries.slice(0, offerings.length)).toEqual(offerings)
        for (const offering of offerings) {
            const builds = offering.actions.filter((action) => isBuildTrack(action))
            expect(builds.length).toBeLessThanOrEqual(1)
            expect(builds.every((build) => offering.actions.at(-1) === build)).toBe(true)
        }
    })

    it('open an offering whose sale is not shown under the railroad its free build is for', () => {
        const build = actions.find((action) => isBuildTrack(action))
        expect(build && isBuildTrack(build)).toBe(true)
        if (!build || !isBuildTrack(build)) return
        const [entry] = historyEntries([build])
        expect(entry).toMatchObject({ kind: 'offering', railroadId: build.railroadId })
    })

    it.each([3, 4, 5])(
        'show every initial offering’s railroad when all %i players spend all their cash',
        (count) => {
            const allIn = finishedTableWhere(() => true, { counts: [count], allIn: true })
            const offerings = historyEntries(allIn.actions).filter(
                (entry) => entry.kind === 'offering'
            )
            expect(offerings.map((entry) => entry.railroadId)).toEqual(INITIAL_OFFERING)
        }
    )

    it('group each turn under the card its player played or drew', () => {
        const turns = entries.filter((entry) => entry.kind === 'turn')
        expect(turns.length).toBeGreaterThan(0)
        for (const turn of turns) {
            const [card, ...rest] = turn.actions
            expect(isPlayCard(card) || isDrawCard(card)).toBe(true)
            expect(turn.playerId).toBe(card.playerId)
            expect(rest.some((action) => isPlayCard(action) || isDrawCard(action))).toBe(false)
        }
    })
})

describe('a called game’s history', () => {
    const called = calledTable()
    const calledEntries = historyEntries(called.actions)

    it('ends with the call as an entry of its own', () => {
        const call = called.actions.at(-1)
        expect(call && isCallGameAction(call)).toBe(true)
        const last = calledEntries.at(-1)
        expect(last?.kind).toBe('call')
        expect(last && entryActions(last)).toEqual([call])
        expect(calledEntries.slice(0, -1).flatMap(entryActions)).toEqual(
            called.actions.slice(0, -1)
        )
    })
})

describe('the step History View shows', () => {
    it('is the last player action with what it set off', () => {
        const userIndex = actions.findLastIndex((action) => action.source === ActionSource.User)
        expect(viewedStep(actions)).toEqual(actions.slice(userIndex))
        expect(viewedStep(actions)[0].source).toBe(ActionSource.User)
    })
})
