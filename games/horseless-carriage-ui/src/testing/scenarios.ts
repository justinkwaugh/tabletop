import { readdirSync, readFileSync } from 'node:fs'
import type { GameAction } from '@tabletop/common'
import { HydratedHorselessGameState, type HorselessGameState } from '@tabletop/horseless-carriage'

const FOLDER = new URL('../scenarios/', import.meta.url)

type ScenarioFile = { game: { id: string }; state: HorselessGameState; actions: GameAction[] }

export const scenarioFiles: [string, ScenarioFile][] = readdirSync(FOLDER)
    .filter((name) => name.endsWith('.json'))
    .map((name) => [
        name.replace(/\.json$/, ''),
        JSON.parse(readFileSync(new URL(name, FOLDER), 'utf8'))
    ])

function file(name: string): ScenarioFile {
    const found = scenarioFiles.find(([other]) => other === name)
    if (!found) throw Error(`No scenario ${name}`)
    return structuredClone(found[1])
}

export function scenario(name: string): HydratedHorselessGameState {
    return new HydratedHorselessGameState(file(name).state)
}

export function scenarioActions(name: string): GameAction[] {
    return file(name).actions
}
