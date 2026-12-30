// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
    isAdvanceResearch,
    isFinishBuild,
    isPlayCard,
    isSellCars
} from '@tabletop/horseless-carriage'
import { scenario, scenarioActions } from '../../testing/scenarios.js'
import { historyEntries, isEntry, type EntryOf, type HistoryEntry } from './historyEntries.js'

const played = scenarioActions('end-of-game')
const entries = historyEntries(played)

function every<Kind extends HistoryEntry['kind']>(kind: Kind): EntryOf<Kind>[] {
    return entries.filter((entry) => isEntry(entry, kind))
}

describe('the history of a game', () => {
    it('names each year once, in order', () => {
        const { year } = scenario('end-of-game')
        expect(every('year').map((entry) => entry.year)).toEqual(
            Array.from({ length: year }, (_unused, index) => index + 1)
        )
    })

    it('tells the building of a year together', () => {
        const built = every('built')
        expect(new Set(built.map(({ year }) => year)).size).toBe(built.length)
        expect(built.flatMap(({ buildings }) => buildings)).toHaveLength(
            played.filter((action) => isFinishBuild(action)).length
        )
    })

    it('leaves out no sale and no research', () => {
        expect(every('sales').flatMap(({ sales }) => sales)).toHaveLength(
            played.filter((action) => isSellCars(action)).length
        )
        const findings = every('research').flatMap(({ studies }) =>
            studies.flatMap((study) => study.findings)
        )
        expect(findings).toHaveLength(played.filter((action) => isAdvanceResearch(action)).length)
    })

    it('tells the cards played once they lie open, and until then only their quadrants', () => {
        expect(every('cards')).toEqual([])
        const last = played.findLastIndex((action) => isPlayCard(action))
        const during = historyEntries(played.slice(0, last)).at(-1)
        expect(during?.kind).toBe('cards')
    })

    it('ends with the wealth everyone has', () => {
        const { players, winningPlayerIds } = scenario('end-of-game')
        const [close] = every('close')
        expect(close).toMatchObject({
            winnerId: winningPlayerIds[0],
            wealth: Object.fromEntries(players.map(({ playerId, wealth }) => [playerId, wealth]))
        })
        expect(entries.at(-1)).toBe(close)
    })

    it('covers its actions without a gap going back', () => {
        for (const [index, entry] of entries.entries()) {
            expect(entry.lastIndex).toBeGreaterThanOrEqual(entry.firstIndex)
            const next = entries[index + 1]
            if (next) expect(next.firstIndex).toBeGreaterThan(entry.lastIndex)
        }
    })
})
