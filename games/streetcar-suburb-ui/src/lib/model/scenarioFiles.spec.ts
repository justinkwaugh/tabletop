import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MachineState, StreetcarGameStateValidator } from '@tabletop/streetcar-suburb'

// Built from this file's path: the client build Vitest runs turns new URL(..., import.meta.url)
// into an asset lookup.
const FOLDER = join(dirname(fileURLToPath(import.meta.url)), '../../scenarios')

const files = readdirSync(FOLDER).filter((name) => name.endsWith('.json'))

const FINISHED = 'finished-game.json'
const PARTWAY = ['midgame.json', 'town-underway.json']

describe('the scenarios the harness offers', () => {
    it('are all there', () => {
        expect(files.toSorted()).toEqual([
            'building-boom.json',
            'dead-end.json',
            'finished-game.json',
            'last-house.json',
            'midgame.json',
            'one-ends-it.json',
            'tall-blocks.json',
            'town-underway.json'
        ])
    })

    it('include a finished game with the actions that led to it', () => {
        const { state, actions } = JSON.parse(readFileSync(join(FOLDER, FINISHED), 'utf8'))
        expect(StreetcarGameStateValidator.Check(state)).toBe(true)
        expect(state.machineState).toBe(MachineState.EndOfGame)
        expect(state.board.buildings).toHaveLength(20)
        expect(actions).toHaveLength(state.actionCount)
    })

    it.each(PARTWAY)('include %s, a game partway through with its history so far', (name) => {
        const { game, state, actions } = JSON.parse(readFileSync(join(FOLDER, name), 'utf8'))
        expect(StreetcarGameStateValidator.Check(state)).toBe(true)
        expect(state.machineState).toBe(MachineState.Developing)
        expect(game.activePlayerIds).toEqual(state.activePlayerIds)
        expect(actions).toHaveLength(state.actionCount)
    })

    it.each(files.filter((name) => name !== FINISHED && !PARTWAY.includes(name)))(
        '%s is a position to start from, written by scripts/build-scenarios.mjs',
        (name) => {
            const { game, state, actions } = JSON.parse(readFileSync(join(FOLDER, name), 'utf8'))
            expect(StreetcarGameStateValidator.Check(state)).toBe(true)
            expect(game.id).toBe(`scenario-${name.replace(/\.json$/, '')}`)
            expect(state.gameId).toBe(game.id)
            expect(actions).toEqual([])
            expect(state.machineState).toBe(MachineState.Developing)
            expect(state.drawn).toEqual([])
        }
    )
})
