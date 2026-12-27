import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import * as Type from 'typebox'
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
import { expectReplayableRecord } from './replayableRecord.js'

export const RecordedGameTimeout = 120_000

export const RecordedGameFixture = Type.Object({
    game: Type.Unknown(),
    initialState: Type.Unknown(),
    actions: Type.Array(Type.Unknown()),
    finalWealth: Type.Record(Type.String(), Type.Number())
})
export type RecordedGameFixture = Type.Static<typeof RecordedGameFixture>

export type RecordedGameReplay<
    Raw extends EighteenXXState,
    State extends HydratedEighteenXXState & HydratedGameState<Raw>
> = {
    game: Game
    state: Raw
    actions: GameAction[]
    initialState: Raw
    engine: GameEngine<Raw, State>
}

export type RecordedEnding = {
    reason?: string
    winners?: readonly string[]
}

export function readRecordedGame(url: URL): RecordedGameFixture {
    const fixture: unknown = JSON.parse(readFileSync(url, 'utf8'))
    assert(Value.Check(RecordedGameFixture, fixture), `Invalid recorded game ${url.pathname}`)
    return fixture
}

export function replayRecordedGame<
    Raw extends EighteenXXState,
    State extends HydratedEighteenXXState & HydratedGameState<Raw>
>(
    runtime: GameDefinition<Raw, State>['runtime'],
    fixture: RecordedGameFixture
): RecordedGameReplay<Raw, State> {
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
    for (const action of fixture.actions) {
        assert(Value.Check(GameAction, action), 'Invalid recorded action')
        const result = engine.executeCanonicalAction({ game, state, action })
        state = result.updatedState
        actions.push(...result.processedActions)
    }
    return { game, state, actions, initialState, engine }
}

export function finalWealthByPlayer(state: Readonly<EighteenXXState>): Record<string, number> {
    return Object.fromEntries(
        (state.finalWealth ?? []).map((wealth) => [wealth.playerId, wealth.total])
    )
}

export function expectRecordedEnding(
    state: Readonly<EighteenXXState>,
    fixture: RecordedGameFixture,
    { reason, winners }: RecordedEnding = {}
): void {
    expect(state.machineState).toBe('GameOver')
    if (reason) expect(state.gameEnding?.reason).toBe(reason)
    expect(finalWealthByPlayer(state)).toEqual(fixture.finalWealth)
    if (winners) expect(state.winningPlayerIds).toEqual(winners)
}

export function recordedGameTests<
    Raw extends EighteenXXState,
    State extends HydratedEighteenXXState & HydratedGameState<Raw>
>(
    runtime: GameDefinition<Raw, State>['runtime'],
    fixtureUrl: URL,
    {
        description = 'ends with the recorded final wealth',
        checks,
        ...ending
    }: RecordedEnding & {
        description?: string
        checks?: (replay: RecordedGameReplay<Raw, State>) => void
    } = {}
): RecordedGameReplay<Raw, State> {
    const fixture = readRecordedGame(fixtureUrl)
    const replay = replayRecordedGame(runtime, fixture)

    it(description, () => {
        expectRecordedEnding(replay.state, fixture, ending)
        checks?.(replay)
    })

    it(
        'undoes to its opening and replays to its end',
        () => expectReplayableRecord(replay, replay.initialState),
        RecordedGameTimeout
    )

    return replay
}
