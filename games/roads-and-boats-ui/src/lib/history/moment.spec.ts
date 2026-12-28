// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { GameAction } from '@tabletop/common'
import { tileOf } from '@tabletop/roads-and-boats'
import { distance } from '$lib/map/geometry.js'
import { scenarioFile } from '../../testing/scenarios.js'
import { happenedIn } from './happened.js'
import { historyEntries } from './historyEntries.js'
import { linesOf, type HistoryLine } from './lines.js'
import { momentOf, type Moment } from './moment.js'

type Story = {
    readonly actions: readonly GameAction[]
    readonly lines: readonly HistoryLine[]
    readonly read: (line: HistoryLine) => Moment
}

const stories = new Map<string, Story>()

// Going back through a long game takes a while, so what was read is kept.
function storyOf(name: string): Story {
    const known = stories.get(name)
    if (known) return known
    const { state, actions } = scenarioFile(name)
    const moments = new Map<string, Moment>()
    const read = (line: HistoryLine) => {
        const moment = moments.get(line.key) ?? momentOf(happenedIn(state, actions, line.actionIds))
        if (!moment) throw Error(`Nothing to see of ${line.key}`)
        moments.set(line.key, moment)
        return moment
    }
    const story = { actions, lines: linesOf(historyEntries(actions)), read }
    stories.set(name, story)
    return story
}

// Every line of a short game, and now and then one of a longer game.
const GAMES = [
    ['turn-five', 1],
    ['six-players', 2],
    ['every-module', 5],
    ['end-of-game', 41]
] as const

describe('the map after a line of the history', () => {
    it.each(GAMES)('of %s shows the state right after its last action', (name, every) => {
        const { actions, lines, read } = storyOf(name)
        for (const line of lines.filter((_, index) => index % every === 0)) {
            const last = actions.findLastIndex(({ id }) => line.actionIds.includes(id))
            expect(read(line).state.actionCount, line.key).toBe(last + 1)
        }
    })

    it.each(GAMES)('of %s marks what is on it', (name, every) => {
        const { lines, read } = storyOf(name)
        for (const line of lines.filter((_, index) => index % every === 0)) {
            const { state, arrangement, trace, gone } = read(line)
            const { key } = line
            expect(trace.tiles.length, key).toBeGreaterThan(0)
            expect(state.roads, key).toEqual(expect.arrayContaining([...trace.roads]))
            expect(state.powerLines, key).toEqual(expect.arrayContaining([...trace.powerLines]))
            expect(state.bridges, key).toEqual(expect.arrayContaining([...trace.bridges]))
            expect(
                state.buildings.map(({ id }) => id),
                key
            ).toEqual(expect.arrayContaining([...trace.buildings]))
            const standing = [...arrangement.standing, ...gone].flatMap(({ transporters, rider }) =>
                [...transporters, ...(rider ? [rider] : [])].map(({ id }) => id)
            )
            expect(standing, key).toEqual(expect.arrayContaining([...trace.transporters]))
        }
    })

    it('leads every trip from where the piece stood to where it stands', () => {
        const { lines, read } = storyOf('six-players')
        const trips = lines.flatMap((line) =>
            line.deed?.kind === 'trip' && line.deed.count === 1 ? [{ line, trip: line.deed }] : []
        )
        expect(trips.length).toBeGreaterThan(20)
        for (const { line, trip } of trips) {
            const { state, arrangement, trails } = read(line)
            const [trail, ...others] = trails
            expect(others, line.key).toEqual([])
            expect(trail.transporterId).toBe(trip.transporterId)
            expect(state.transporter(trip.transporterId).place).toBe(trip.to)
            const stand = arrangement.standing.find(({ transporters }) =>
                transporters.some(({ id }) => id === trip.transporterId)
            )
            const [start, end] = [trail.way[0], trail.way[trail.way.length - 1]]
            if (!stand) throw Error('It stands on the map')
            expect(distance(start, trail.from.at), line.key).toBeLessThan(1)
            expect(distance(end, stand.at), line.key).toBeLessThan(1)
            expect(tileOf(trail.from.transporters[0].place)).not.toBe(tileOf(trip.to))
        }
    })

    it('says what the land made that turn', () => {
        const { lines, read } = storyOf('six-players')
        const line = lines.findLast(({ entry }) => entry.kind === 'land')
        if (!line) throw Error('The land made something')
        const { yielded, arrangement } = read(line)
        const made = arrangement.piles.map(({ place, good }) => yielded?.(place, good) ?? 0)
        expect(Math.max(...made)).toBeGreaterThan(0)
    })

    it('is not there for actions that are not in the record', () => {
        const { state, actions } = scenarioFile('six-players')
        expect(momentOf(happenedIn(state, actions, ['nothing']))).toBeUndefined()
        const known = actions
            .slice(-5)
            .map((action, index) => (index === 0 ? { ...action, undoPatch: undefined } : action))
        expect(happenedIn(state, known, [known[0].id])).toEqual([])
        expect(happenedIn(state, known, [known[1].id])).toHaveLength(1)
    })
})
