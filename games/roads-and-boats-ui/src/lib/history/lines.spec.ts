// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { scenarioActions, scenarioFiles } from '../../testing/scenarios.js'
import { historyEntries } from './historyEntries.js'
import { Reading, linesOf } from './lines.js'

const recorded = scenarioFiles.filter(([, { actions }]) => actions.length > 0)

describe('the lines that open on the map', () => {
    it.each(recorded)('of %s have a key each, and name the actions they tell of', (_, file) => {
        const lines = linesOf(historyEntries(file.actions))
        const ids = new Set(file.actions.map(({ id }) => id))
        expect(new Set(lines.map(({ key }) => key)).size).toBe(lines.length)
        for (const { key, actionIds } of lines) {
            expect(actionIds.length, key).toBeGreaterThan(0)
            expect(
                actionIds.every((id) => ids.has(id)),
                key
            ).toBe(true)
        }
    })

    it('tell a phase as a whole before its lines, when it has more than one', () => {
        const lines = linesOf(historyEntries(scenarioActions('six-players')))
        const phases = lines.filter(({ reading }) => reading === Reading.Phases)
        expect(phases.length).toBeGreaterThan(5)
        for (const { key, entry, actionIds } of phases) {
            const own = lines.filter((line) => line.entry === entry && line.deed)
            expect(own.length, key).toBeGreaterThan(1)
            expect(own.every(({ reading }) => reading === Reading.Lines)).toBe(true)
            expect(own.flatMap((line) => line.actionIds)).toEqual(actionIds)
        }
        const alone = lines.filter(({ reading, deed }) => deed && !reading)
        expect(alone.length).toBeGreaterThan(0)
    })

    it('know the turn they are from', () => {
        const lines = linesOf(historyEntries(scenarioActions('six-players')))
        expect(lines[0]).toMatchObject({ entry: { kind: 'homes' }, turn: undefined })
        const turns = lines.flatMap(({ turn }) => turn ?? [])
        expect(turns).toEqual(turns.toSorted((a, b) => a - b))
        expect(turns.at(-1)).toBe(5)
    })

    it('keep their key while more is done', () => {
        const actions = scenarioActions('every-module')
        const roads = linesOf(historyEntries(actions)).find(
            ({ deed }) => deed?.kind === 'line' && deed.count === 2
        )
        if (!roads) throw Error('Somebody built two roads')
        const between = actions.slice(
            0,
            actions.findIndex(({ id }) => id === roads.actionIds[1])
        )
        const before = linesOf(historyEntries(between)).find(({ key }) => key === roads.key)
        expect(before?.deed).toMatchObject({ kind: 'line', count: 1 })
    })
})
