import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { KoenigrufenGameStateValidator } from '@tabletop/koenigrufen'

// Built from this file's path: the client build Vitest runs turns new URL(..., import.meta.url)
// into an asset lookup.
const FOLDER = join(dirname(fileURLToPath(import.meta.url)), '../../scenarios')

const files = readdirSync(FOLDER).filter((name) => name.endsWith('.json'))

describe('the scenarios the harness offers', () => {
    it.each(files)('%s is a game saved from the harness, valid for this title', (name) => {
        const { game, state, actions } = JSON.parse(readFileSync(join(FOLDER, name), 'utf8'))
        expect(KoenigrufenGameStateValidator.Check(state)).toBe(true)
        expect(state.gameId).toBe(game.id)
        for (const action of actions) {
            expect(action.gameId).toBe(game.id)
        }
    })
})
