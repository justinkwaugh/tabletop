import { readdirSync, readFileSync } from 'node:fs'
import type { Game, GameAction } from '@tabletop/common'
import { type CannesProjectedState, HydratedCannesGameState } from '@tabletop/cannes'

const FOLDER = new URL('../scenarios/', import.meta.url)

interface ScenarioFile {
    game: Game
    state: CannesProjectedState
    actions: GameAction[]
}

export const scenarioFiles: [string, ScenarioFile][] = readdirSync(FOLDER)
    .filter((name) => name.endsWith('.json'))
    .map((name) => [
        name.replace(/\.json$/, ''),
        JSON.parse(readFileSync(new URL(name, FOLDER), 'utf8'))
    ])

export function scenarioFile(name: string): ScenarioFile {
    const found = scenarioFiles.find(([other]) => other === name)
    if (!found) throw Error(`No scenario ${name}`)
    return structuredClone(found[1])
}

export function scenario(name: string): HydratedCannesGameState {
    return new HydratedCannesGameState(scenarioFile(name).state)
}
