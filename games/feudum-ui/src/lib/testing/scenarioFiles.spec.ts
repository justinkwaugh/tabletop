import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { FeudumGameStateValidator, FeudumRuntime } from '@tabletop/feudum'
import { assert, GameEngine, type ScenarioData } from '@tabletop/common'
import { createHarnessAppContext, IndexedDbGameStore } from '@tabletop/frontend-components'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FinishedScenario, scenarioFiles, Scenarios } from './scenarios.js'
import { HARNESS_DEFINITION } from './sessionHarness.js'

const Folder = resolve(import.meta.dirname, '../../scenarios')
const Finished = `${FinishedScenario}.json`
const Listed = Object.keys(Scenarios).map((slug) => `${slug}.json`)
const FileNames = readdirSync(Folder).filter((name) => name.endsWith('.json'))

const engine = new GameEngine(FeudumRuntime)

const textOf = (name: string) => readFileSync(join(Folder, name), 'utf8')
const read = (name: string): ScenarioData => JSON.parse(textOf(name))

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(IndexedDbGameStore.prototype, 'storeGameData').mockResolvedValue()
})

afterEach(() => {
    vi.restoreAllMocks()
})

describe('the scenarios the harness offers', () => {
    it('are the ones listed, each as scripts/scenarios.build.spec.ts writes it now', async () => {
        expect(FileNames.toSorted()).toEqual(Listed.toSorted())
        const stale = (await scenarioFiles()).filter(
            ({ fileName, contents }) => textOf(fileName) !== contents
        )
        expect(stale.map(({ fileName }) => fileName)).toEqual([])
    })

    it('are each described in the folder’s README', () => {
        const readme = textOf('README.md')
        const described = [...readme.matchAll(/^- \*\*(.+?)\.\*\*/gm)].map(([, name]) => name)
        const menuNames = Listed.map((name) => {
            const words = name.replace(/\.json$/, '').replaceAll('-', ' ')
            return words.charAt(0).toUpperCase() + words.slice(1)
        })
        expect(described.toSorted()).toEqual(menuNames.toSorted())
    })
})

describe.each(FileNames)('the scenario %s', (name) => {
    it('holds a valid state of its own game, with every action behind it', () => {
        const { game, state, actions } = read(name)
        expect(FeudumGameStateValidator.Check(state)).toBe(true)
        expect(game.id).toBe(`scenario-${name.replace(/\.json$/, '')}`)
        expect(state.gameId).toBe(game.id)
        expect(actions).toHaveLength(state.actionCount)
        expect(actions.length > 0).toBe(name === Finished)
        expect(actions.every(({ gameId }) => gameId === game.id)).toBe(true)
    })

    it('is stored and listed as a game by the harness’s game service', async () => {
        const { gameService } = createHarnessAppContext(HARNESS_DEFINITION)
        const { id } = await gameService.loadScenario(read(name))
        const { activeGames, finishedGames } = gameService
        const opened = name === Finished ? finishedGames : activeGames
        expect(opened.map((game) => game.id)).toEqual([id])
    })

    it.skipIf(name === Finished)('waits on a seat that has an action to take', () => {
        const { game, state } = read(name)
        assert(FeudumGameStateValidator.Check(state), 'R-1.1 The state is valid')
        const actions = state.activePlayerIds.map((playerId) =>
            engine.getValidActionTypesForPlayer(game, state, playerId)
        )
        expect(actions).not.toEqual([])
        expect(actions).not.toContainEqual([])
    })
})
