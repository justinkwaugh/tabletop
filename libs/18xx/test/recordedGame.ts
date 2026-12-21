import { readFileSync } from 'node:fs'
import * as Value from 'typebox/value'
import {
    assert,
    assertExists,
    Game,
    GameAction,
    GameEngine,
    type GameDefinition,
    type HydratedGameState
} from '@tabletop/common'
import type { EighteenXXState, HydratedEighteenXXState } from '@tabletop/18xx'

/** A recorded game: its opening, the players' actions, and each player's recorded final wealth. */
export type RecordedGameFixture = {
    game: unknown
    initialState: unknown
    actions: readonly unknown[]
    finalWealth: Readonly<Record<string, number>>
}

/** Reads a recorded game fixture from a JSON file. */
export function readRecordedGame(url: URL): RecordedGameFixture {
    return JSON.parse(readFileSync(url, 'utf8')) as RecordedGameFixture
}

/**
 * Replays a recorded game's actions through a title's runtime, which need not finish it.
 * Returns the game, its opening and final State, and every processed Action.
 */
export function replayRecordedGame<
    Raw extends EighteenXXState,
    State extends HydratedEighteenXXState & HydratedGameState<Raw>
>(
    runtime: GameDefinition<Raw, State>['runtime'],
    fixture: RecordedGameFixture
): {
    game: Game
    state: Raw
    actions: GameAction[]
    initialState: Raw
    engine: GameEngine<Raw, State>
} {
    const game = Value.Convert(Game, structuredClone(fixture.game))
    assert(Value.Check(Game, game), 'Invalid recorded game')
    const initialState: unknown = structuredClone(fixture.initialState)
    const validator = runtime.canonicalStateValidator
    assertExists(validator, 'An 18xx runtime validates its canonical state')
    const isTitleState = (value: unknown): value is Raw => validator.Check(value)
    assert(isTitleState(initialState), 'Invalid recorded opening State')
    const engine = new GameEngine(runtime)
    let state = initialState
    const actions: GameAction[] = []
    for (const command of fixture.actions) {
        assert(Value.Check(GameAction, command), 'Invalid recorded action')
        const result = engine.executeCanonicalAction({ game, state, action: command })
        state = result.updatedState
        actions.push(...result.processedActions)
    }
    return { game, state, actions, initialState, engine }
}

/** Each player's final wealth in a replayed State, keyed by player. */
export function finalWealthByPlayer(state: Readonly<EighteenXXState>): Record<string, number> {
    return Object.fromEntries(
        (state.finalWealth ?? []).map((wealth) => [wealth.playerId, wealth.total])
    )
}
