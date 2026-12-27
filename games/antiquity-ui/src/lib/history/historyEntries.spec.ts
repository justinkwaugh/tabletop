// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
    isBuild,
    isRevealCities,
    isSetOrderOfPlay,
    isStartRound,
    isSufferFamine
} from '@tabletop/antiquity'
import { scenarioActions } from '../../testing/scenarios.js'
import {
    historyEntries,
    isEntry,
    tally,
    type EntryOf,
    type HistoryEntry
} from './historyEntries.js'

const played = scenarioActions('countryside-three-players')
const entries = historyEntries(played)

function kinds(told: readonly HistoryEntry[]) {
    return told.map(({ kind }) => kind)
}

describe('the history of a game', () => {
    it('opens with the founding of every first city, then goes round by round', () => {
        const [founding] = entries
        expect(isEntry(founding, 'founding') && founding.playerIds).toHaveLength(3)
        const rounds = entries.filter((entry) => isEntry(entry, 'round'))
        expect(rounds.map((entry) => isEntry(entry, 'round') && entry.round)).toEqual(
            played.filter(isStartRound).map((_action, index) => index + 1)
        )
    })

    it('names every entry once and keeps them in order', () => {
        expect(new Set(entries.map(({ id }) => id)).size).toBe(entries.length)
        const starts = entries.map(({ firstIndex }) => firstIndex)
        expect(starts).toEqual(starts.toSorted((a, b) => a - b))
    })

    it('tells the work of a building phase by player, and the cities once they are shown', () => {
        const reveal = played.findIndex(isRevealCities)
        const builders = new Set(
            played
                .slice(0, reveal)
                .filter(isBuild)
                .map(({ playerId }) => playerId)
        )
        const during = historyEntries(played.slice(0, reveal))
        const work = during.filter((entry): entry is EntryOf<'work'> => isEntry(entry, 'work'))
        expect(new Set(work.map(({ playerId }) => playerId))).toEqual(builders)
        expect(work).toHaveLength(builders.size)
        expect(work.every(({ finished }) => finished)).toBe(true)

        const after = historyEntries(played.slice(0, reveal + 1))
        expect(kinds(after)).not.toContain('work')
        const shown = after.at(-1)
        expect(isEntry(shown, 'cities') && shown.reveals).toHaveLength(3)
    })

    it('gathers what everyone does in one step into one entry', () => {
        const perRound = (kind: HistoryEntry['kind']) =>
            entries.filter((entry) => entry.kind === kind).length
        const rounds = perRound('round')
        for (const kind of ['field', 'harvest', 'famine', 'pollution', 'lost'] as const) {
            expect(perRound(kind)).toBeLessThanOrEqual(rounds)
        }
    })
})

describe('what goes without saying', () => {
    it('is an order of play that stays as it was', () => {
        const orders = played.filter(isSetOrderOfPlay)
        const changed = orders.filter(
            ({ metadata }) => metadata?.after.join() !== metadata?.before.join()
        )
        expect(changed.length).toBeLessThan(orders.length)
        expect(entries.filter((entry) => isEntry(entry, 'order'))).toHaveLength(changed.length)
    })

    it('is a famine of 0', () => {
        const famines = played.filter(isSufferFamine)
        const real = famines.filter(({ metadata }) => (metadata?.level ?? 0) > 0)
        expect(entries.filter((entry) => isEntry(entry, 'famine'))).toHaveLength(real.length)
    })
})

describe('a tally', () => {
    it('counts things alike, in the order they first came', () => {
        expect(tally(['b', 'a', 'b'])).toEqual([
            { thing: 'b', count: 2 },
            { thing: 'a', count: 1 }
        ])
    })
})
