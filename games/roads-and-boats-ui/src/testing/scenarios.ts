import { readdirSync, readFileSync } from 'node:fs'
import { ActionSource, GameEngine, type Game, type GameAction } from '@tabletop/common'
import {
    HydratedRoadsAndBoatsGameState,
    RoadsAndBoatsRuntime,
    type ActionType,
    type RoadsAndBoatsProjectedState
} from '@tabletop/roads-and-boats'

const FOLDER = new URL('../scenarios/', import.meta.url)
const engine = new GameEngine(RoadsAndBoatsRuntime)

type ScenarioFile = { game: Game; state: RoadsAndBoatsProjectedState; actions: GameAction[] }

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

export function scenario(name: string): HydratedRoadsAndBoatsGameState {
    return new HydratedRoadsAndBoatsGameState(scenarioFile(name).state)
}

export function scenarioActions(name: string): GameAction[] {
    return scenarioFile(name).actions
}

// What one more Action by a player makes of a scenario.
export function played(
    name: string,
    playerId: string,
    move: { type: ActionType } & Record<string, unknown>
) {
    const { game, state } = scenarioFile(name)
    const action = {
        id: 'move',
        gameId: game.id,
        source: ActionSource.User,
        playerId,
        ...move
    }
    const { updatedState, processedActions } = engine.executeCanonicalAction({
        game,
        state,
        action
    })
    return {
        before: scenario(name),
        after: new HydratedRoadsAndBoatsGameState(updatedState),
        action: processedActions[0]
    }
}
