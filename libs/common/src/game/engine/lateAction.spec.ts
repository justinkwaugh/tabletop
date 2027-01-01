import { describe, expect, it } from 'vitest'
import type { GameAction } from './gameAction.js'
import { placeAction } from './lateAction.js'
import { seenPosition } from './seenPosition.js'
import { createNoteGame, note, noteGameRuntime, step, tally } from './tests/noteGame.js'

const GAME = 'note-game'

/** Places `late`, chosen when only the first `seenCount` of `recorded` were there. */
async function arrive(
    late: GameAction,
    recorded: GameAction[],
    { seenCount = 0, tellsSeen = true }: { seenCount?: number; tellsSeen?: boolean } = {}
) {
    const { engine, game, state: initial } = createNoteGame()
    const states = [initial]
    const actions: GameAction[] = []
    for (const action of recorded) {
        const result = engine.executeCanonicalAction({
            game,
            state: states[states.length - 1],
            action
        })
        actions.push(...result.processedActions)
        states.push(result.updatedState)
    }
    const chosenOn = states[seenCount]
    const action = { ...late, index: late.index ?? chosenOn.actionCount }
    return placeAction({
        engine,
        apiActions: noteGameRuntime.apiActions,
        game,
        state: states[states.length - 1],
        action,
        seen: tellsSeen
            ? seenPosition(chosenOn, actions.slice(0, chosenOn.actionCount), action)
            : undefined,
        recorded: {
            range: async (startIndex, endIndex) => actions.slice(startIndex, endIndex),
            all: async () => actions
        }
    })
}

const passed = (...ids: string[]) => ({
    kind: 'taken',
    passed: ids.map((id) => expect.objectContaining({ id }))
})

describe('placeAction', () => {
    it('takes an Action nothing was recorded before', async () => {
        expect(await arrive(step('s1', GAME, 'p1'), [])).toEqual(passed())
    })

    it('takes a turn after a declaration that only stands', async () => {
        const outcome = await arrive(step('s1', GAME, 'p1'), [note('n1', GAME, 'p3', 'hello')])
        expect(outcome).toEqual(passed('n1'))
    })

    it('takes a declaration after anything', async () => {
        const outcome = await arrive(note('n1', GAME, 'p3', 'hello'), [step('s1', GAME, 'p1')])
        expect(outcome).toEqual(passed('s1'))
    })

    it('takes an Action whose order makes no difference', async () => {
        const outcome = await arrive(tally('t1', GAME, 'p3'), [step('s1', GAME, 'p1')])
        expect(outcome).toEqual(passed('s1'))
    })

    it('refuses an Action whose order matters', async () => {
        const outcome = await arrive(tally('t1', GAME, 'p3', undefined, { step: true }), [
            step('s1', GAME, 'p1')
        ])
        expect(outcome).toMatchObject({ kind: 'refused' })
    })

    it('refuses an Action after its Player’s own', async () => {
        const outcome = await arrive(tally('t1', GAME, 'p1'), [step('s1', GAME, 'p1')])
        expect(outcome).toMatchObject({ kind: 'refused' })
    })

    it('holds a client that does not say what it saw to its index', async () => {
        const outcome = await arrive(step('s1', GAME, 'p1', 1), [], { tellsSeen: false })
        expect(outcome).toMatchObject({ kind: 'refused' })
    })
})
