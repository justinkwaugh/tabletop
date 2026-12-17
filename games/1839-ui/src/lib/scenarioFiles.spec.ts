import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { Definition } from '@tabletop/1839'

const FOLDER = new URL('../scenarios/', import.meta.url)

const files = readdirSync(FOLDER).filter((name) => name.endsWith('.json'))

describe('the scenarios the harness offers', () => {
    it.each(files)('%s is a valid position, written by scripts/scenarios.build.spec.ts', (name) => {
        const { game, state, actions } = JSON.parse(readFileSync(new URL(name, FOLDER), 'utf8'))
        expect(Definition.runtime.canonicalStateValidator?.Check(state)).toBe(true)
        expect(game.id).toBe(`scenario-1839-${name.replace(/\.json$/, '')}`)
        expect(state.gameId).toBe(game.id)
        expect(actions.length).toBe(state.actionCount)
    })
})
