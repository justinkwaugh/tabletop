import { describe, expect, it } from 'vitest'
import { startsUndoableMove, type GameAction } from '@tabletop/common'
import {
    step,
    type HydratedNoteGameState,
    type NoteGameState
} from '@tabletop/common/test-fixtures/note-game'
import { GameSession } from './gameSession.svelte.js'
import { NoteHost, hostedSession } from './tests/noteHost.fixture.js'
import { settle } from './tests/privateHandSession.fixture.js'

class SkippingSession extends GameSession<NoteGameState, HydratedNoteGameState> {
    override shouldAutoStepAction() {
        return true
    }
}

class StoppingSession extends SkippingSession {
    protected override stopsHistoryBefore(
        actions: readonly GameAction[],
        position: number,
        playerId: string
    ) {
        return startsUndoableMove(actions, position, playerId) || undefined
    }
}

async function steppedBackAs(playerId: string, sessionClass: typeof SkippingSession) {
    const host = new NoteHost()
    for (const [id, player] of [
        ['s1', 'p1'],
        ['s2', 'p2'],
        ['s3', 'p3']
    ]) {
        host.apply(step(id, host.game.id, player))
    }
    const { session, dispose } = hostedSession(host, { playerId }, sessionClass)
    try {
        await settle(session)
        await session.history.goToPreviousAction()
        await settle(session)
        return session.viewedHistoryPosition
    } finally {
        dispose()
    }
}

describe('History stepping in a title that stops before the viewer’s own moves', () => {
    it('stops where an undo vote can ask to go back to before their move', async () => {
        expect(await steppedBackAs('p2', StoppingSession)).toMatchObject({
            actionIndex: 1,
            beyondUndoReach: true,
            startsWithUserAction: true
        })
    })

    it('does not stop before another player’s move', async () => {
        expect(await steppedBackAs('p1', StoppingSession)).toMatchObject({ actionIndex: 0 })
    })
})

describe('History stepping in any other title', () => {
    it('keeps skipping past the viewer’s own moves', async () => {
        expect(await steppedBackAs('p2', SkippingSession)).toMatchObject({ actionIndex: 0 })
    })
})
