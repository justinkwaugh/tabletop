import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { GameAction } from '@tabletop/common'
import {
    DoppelkopfGameStateValidator,
    HydratedDoppelkopfGameState,
    type DoppelkopfGameState
} from '@tabletop/doppelkopf'

const FOLDER = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'scenarios')

interface ScenarioFile {
    game: { id: string }
    state: DoppelkopfGameState
    actions: GameAction[]
}

const scenarios: [string, ScenarioFile][] = readdirSync(FOLDER)
    .filter((name) => name.endsWith('.json'))
    .map((name) => [name, JSON.parse(readFileSync(join(FOLDER, name), 'utf8'))])

const positions = scenarios.filter(([, file]) => file.actions.length === 0)

describe('the scenarios the harness offers', () => {
    it('include some', () => {
        expect(scenarios.length).toBeGreaterThan(0)
    })

    it.each(scenarios)(
        '%s holds a valid state of its own game',
        (name, { game, state, actions }) => {
            expect(DoppelkopfGameStateValidator.Check(state)).toBe(true)
            expect(game.id).toBe(`scenario-${name.replace(/\.json$/, '')}`)
            expect(state.gameId).toBe(game.id)
            expect(actions.every((action) => action.gameId === game.id)).toBe(true)
        }
    )

    it.each(positions)(
        '%s is a position to start from, written by scripts/build-scenarios.mjs',
        (_, { state }) => {
            expect(state.actionCount).toBe(0)
            expect(new HydratedDoppelkopfGameState(state).activePlayerIds.length).toBeGreaterThan(0)
        }
    )
})
