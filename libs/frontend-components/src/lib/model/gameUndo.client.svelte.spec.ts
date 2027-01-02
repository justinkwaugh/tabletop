import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    ActionSource,
    assertExists,
    createAction,
    HydratableAction,
    PlayerAction,
    Visibility,
    type GameAction,
    type GameRuntime
} from '@tabletop/common'
import {
    p1,
    PlaySchema,
    PrivateHandHost,
    projector,
    runtime,
    turnEndRuntime,
    type HydratedPrivateHandState,
    type SharedState
} from '@tabletop/common/test-fixtures/private-hand'
import { describe, expect, it } from 'vitest'
import { GameContext } from './gameContext.svelte.js'
import { GameUndo } from './gameUndo.js'
import { OverlappingChangeError } from './recordedChange.js'
import { uiRuntime } from './tests/privateHandSession.fixture.js'

type Runtime = GameRuntime<SharedState, HydratedPrivateHandState>

const { playing } = runtime.stateHandlers

const oneCardEach: Runtime = {
    ...runtime,
    stateHandlers: {
        playing: {
            ...playing,
            onAction({ playerId }, { gameState }) {
                gameState.activePlayerIds = gameState.activePlayerIds.filter(
                    (id) => id !== playerId
                )
                return 'playing'
            }
        }
    }
}

const WagerSchema = Type.Object({
    ...PlayerAction.properties,
    type: Type.Literal('wager'),
    amount: Visibility.protect(Type.Optional(Type.Integer()), { policy: Visibility.Policy.Actor })
})
const WagerValidator = Compile(WagerSchema)

class Wager extends HydratableAction<typeof WagerSchema> {
    declare playerId: string
    declare amount?: number

    constructor(data: Type.Static<typeof WagerSchema>) {
        super(data, WagerValidator)
    }

    apply({ turnManager }: HydratedPrivateHandState): void {
        turnManager.turnCounts[this.playerId] = this.amount ?? 0
    }
}

const withWagers: Runtime = {
    ...runtime,
    hydrator: {
        ...runtime.hydrator,
        hydrateAction: (data) =>
            WagerValidator.Check(data) ? new Wager(data) : runtime.hydrator.hydrateAction(data)
    },
    visibility: {
        state: projector,
        actions: Visibility.createActionProjector({ play: PlaySchema, wager: WagerSchema })
    },
    stateHandlers: {
        playing: { ...playing, isValidAction: () => true, onAction: () => 'playing' }
    }
}

const withOpenHands: Runtime = {
    ...runtime,
    visibility: {
        state: {
            schema: projector.schema,
            project: (state) => structuredClone(state),
            guardForExecution: (state) => state
        },
        actions: Visibility.createActionProjector({ play: PlaySchema })
    },
    stateHandlers: { playing: { ...playing, onAction: () => 'playing' } }
}

class Table {
    private readonly host: PrivateHandHost

    constructor(private readonly rules: Runtime) {
        this.host = new PrivateHandHost(rules)
        this.host.state.activePlayerIds = ['p1', 'p2']
    }

    play(playerId: string, cardId: string): void {
        this.act(
            createAction(PlaySchema, { ...this.by(playerId), id: cardId, type: 'play', cardId })
        )
    }

    wager(playerId: string, amount: number): void {
        this.act(
            createAction(WagerSchema, { ...this.by(playerId), id: 'wager', type: 'wager', amount })
        )
    }

    shownToP1AfterUndoOf(actionId: string): SharedState {
        const { currentState, actions } = this.host.history(p1)
        const context = new GameContext<SharedState, HydratedPrivateHandState>({
            runtime: { ...uiRuntime, ...this.rules },
            game: this.host.game,
            state: currentState,
            actions: [...actions]
        })
        const target = actions.find(({ id }) => id === actionId)
        assertExists(target, `${actionId} has not been played`)
        return new GameUndo(context).preview(target, p1).state
    }

    undo(actionId: string): void {
        this.host.undo(actionId)
    }

    shownToP1(): SharedState {
        return this.host.history(p1).currentState
    }

    private by(playerId: string) {
        return { gameId: this.host.game.id, source: ActionSource.User, playerId }
    }

    private act(action: GameAction): void {
        this.host.apply({ ...action, simultaneousGroupId: 'round' })
    }
}

describe('Undo before the host answers', () => {
    it('keeps waiting for the Player who undoes, not for one whose hidden hand it cannot play from', () => {
        const table = new Table(oneCardEach)
        table.play('p1', 'r1')
        table.play('p2', 'r2')

        const shown = table.shownToP1AfterUndoOf('r1')

        expect(shown.activePlayerIds).toEqual(['p1'])
        table.undo('r1')
        table.play('p2', 'r2')
        expect(shown).toEqual(table.shownToP1())
    })

    it('is left to the host where such an Action set off another', () => {
        const table = new Table({
            ...turnEndRuntime,
            stateHandlers: {
                playing: {
                    ...turnEndRuntime.stateHandlers.playing,
                    onAction(action, context) {
                        const next = turnEndRuntime.stateHandlers.playing.onAction(action, context)
                        context.gameState.activePlayerIds = ['p1', 'p2']
                        return next
                    }
                }
            }
        })
        table.play('p1', 'r1')
        table.play('p2', 'r2')

        expect(() => table.shownToP1AfterUndoOf('r1')).toThrow(OverlappingChangeError)
    })

    it('keeps the result of an Action that hides what it was without saying so', () => {
        const table = new Table(withWagers)
        table.play('p1', 'r1')
        table.wager('p2', 2)

        expect(table.shownToP1AfterUndoOf('r1').turnManager.turnCounts.p2).toBe(2)
    })

    it('is left to the host where the rules refuse an Action that hides nothing', () => {
        const table = new Table(withOpenHands)
        table.play('p1', 'r1')
        table.play('p1', 'b1')
        table.play('p2', 'b2')

        expect(() => table.shownToP1AfterUndoOf('b1')).toThrow('is not valid')
    })
})
