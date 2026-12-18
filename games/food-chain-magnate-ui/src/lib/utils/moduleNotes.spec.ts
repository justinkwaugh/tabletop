import { Module, Scenario } from '@tabletop/food-chain-magnate'
import { describe, expect, it } from 'vitest'
import { moduleNotes, scenarioNote } from './moduleNotes.js'

describe('moduleNotes', () => {
    it('has rules under its setup name for every module', () => {
        const notes = moduleNotes(Object.values(Module))
        expect(notes).toHaveLength(Object.values(Module).length)
        for (const note of notes) {
            expect(note.name).not.toBe(note.module)
            expect(note.rules.length).toBeGreaterThan(0)
        }
    })

    it('keeps to the modules in play, in their order', () => {
        expect(moduleNotes([Module.Coffee, Module.Kimchi]).map((note) => note.name)).toEqual([
            'Coffee',
            'Kimchi'
        ])
    })

    it('tells what a scenario does to the map, and nothing for a scenario of modules only', () => {
        expect(scenarioNote(Scenario.UpmarketArea)?.name).toBe('Upmarket area')
        expect(scenarioNote(Scenario.UpmarketArea)?.rules).toHaveLength(2)
        expect(scenarioNote(Scenario.KoreanCity)?.rules).toHaveLength(1)
        expect(scenarioNote(Scenario.Nightlife)).toBeUndefined()
        expect(scenarioNote(Scenario.Custom)).toBeUndefined()
    })
})
