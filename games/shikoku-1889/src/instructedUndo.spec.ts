import { describe, expect, it } from 'vitest'
import {
    assertExists,
    latestPlayerUndoTarget,
    replaceSupersededAction,
    type GameAction
} from '@tabletop/common'
import {
    sharesOwned,
    standingStockInstructionFor,
    stoppedStockInstructionFor,
    type EighteenXXState
} from '@tabletop/18xx'
import { exampleGame } from '@tabletop/18xx/scenarios'
import { finishTurn, setInstruction, setInstructionStops } from '@tabletop/18xx/testing'
import { Definition } from './definition/gameDefinition.js'
import { Shikoku1889Scenarios } from './scenarios/index.js'
import type { HydratedShikoku1889State, Shikoku1889State } from './state.js'

type Run = ReturnType<typeof exampleGame<Shikoku1889State, HydratedShikoku1889State>>

function currentPlayerId(state: EighteenXXState) {
    return state.turnManager.series.findLast(
        (turn) => turn.type === 'turn' && turn.end === undefined
    )?.playerId
}

function summarize(actions: readonly GameAction[]): string[] {
    return actions.map((action) => `${action.source}:${action.type}:${action.playerId}`)
}

/** Alex passes; Blair's instruction to pass and Casey's to buy play their turns, back to Alex. */
function instructedTurns() {
    const run = exampleGame(Shikoku1889Scenarios, 'trading')
    const { game, engine } = run
    const casey = { kind: 'player', playerId: 'casey' } as const
    let state = run.state
    const actions: GameAction[] = []
    for (const action of [
        setInstruction(game.id, 'blair', { kind: 'pass' }),
        setInstruction(game.id, 'casey', {
            kind: 'buy',
            companyId: 'IR',
            preferredPoolId: 'initial-offering',
            until: { kind: 'shares', count: sharesOwned(state, 'IR', casey) + 1 },
            thenPass: true
        }),
        finishTurn(game.id, 'alex')
    ]) {
        const result = engine.executeCanonicalAction({ game, state, action })
        actions.push(...result.processedActions)
        state = result.updatedState
    }
    return { run, state, actions }
}

/** Undoes `playerId`'s Undo Candidate as the host does, recording the declaration's stop. */
function undoAs(run: Run, state: Shikoku1889State, actions: GameAction[], playerId: string) {
    const { game, engine } = run
    const target = latestPlayerUndoTarget(actions, playerId)
    assertExists(target, `${playerId} has nothing to undo`)
    const position = actions.indexOf(target)
    for (const action of actions.slice(position).toReversed())
        state = engine.undoProcessedAction({ state, action })
    let recorded: GameAction[] = []
    for (const action of engine.actionsAfterUndo({ undone: target, state, game, reapplied: [] })) {
        const result = engine.executeCanonicalAction({ game, state, action })
        recorded = [...recorded, ...result.processedActions]
        state = result.updatedState
    }
    return {
        target,
        state,
        actions: [...actions.slice(0, position), ...recorded]
    }
}

describe('Undo of a turn a Standing Instruction played', () => {
    it('records the instructed turns as Instructed Actions in the passing player’s cascade', () => {
        const { actions, state } = instructedTurns()
        expect(summarize(actions.slice(2))).toEqual([
            'user:FinishStockTurn:alex',
            'system:FinishStockTurn:blair',
            'system:BuyShares:casey',
            'system:StopStockInstruction:casey',
            'system:FinishStockTurn:casey'
        ])
        const [, blairPass, caseyBuy, , caseyPass] = actions.slice(2)
        expect(blairPass.instructedBy).toMatch(/^stock-instruction@\d+$/)
        expect(caseyBuy.instructedBy).toMatch(/^stock-instruction@\d+$/)
        expect(caseyPass.instructedBy).toBe(caseyBuy.instructedBy)
        expect(caseyBuy.instructedBy).not.toBe(blairPass.instructedBy)
        expect(currentPlayerId(state)).toBe('alex')
    })

    it('returns the player to their turn with the instruction stopped, keeping the earlier turns', () => {
        const { run, state, actions } = instructedTurns()
        const undone = undoAs(run, state, actions, 'casey')
        expect(undone.target.type).toBe('BuyShares')
        expect(summarize(undone.actions.slice(2))).toEqual([
            'user:FinishStockTurn:alex',
            'system:FinishStockTurn:blair',
            'system:StopStockInstruction:casey'
        ])
        expect(currentPlayerId(undone.state)).toBe('casey')
        expect(undone.state.stockRound.passedPlayerIds).toEqual(['alex', 'blair'])
        const stopped = stoppedStockInstructionFor(undone.state, 'casey')
        expect(stopped?.stopReason).toEqual({ code: 'undone' })
        expect(stopped?.instruction.kind).toBe('buy')
    })

    it('takes back later instructed turns while their instructions stand to play again', () => {
        const { run, state, actions } = instructedTurns()
        const undone = undoAs(run, state, actions, 'blair')
        expect(summarize(undone.actions.slice(2))).toEqual([
            'user:FinishStockTurn:alex',
            'system:StopStockInstruction:blair'
        ])
        expect(currentPlayerId(undone.state)).toBe('blair')
        expect(stoppedStockInstructionFor(undone.state, 'blair')?.stopReason).toEqual({
            code: 'undone'
        })
        expect(standingStockInstructionFor(undone.state, 'casey')?.instruction.kind).toBe('buy')

        const { game, engine } = run
        const passed = engine.executeCanonicalAction({
            game,
            state: undone.state,
            action: finishTurn(game.id, 'blair')
        })
        expect(summarize(passed.processedActions)).toEqual([
            'user:FinishStockTurn:blair',
            'system:BuyShares:casey',
            'system:StopStockInstruction:casey',
            'system:FinishStockTurn:casey'
        ])
    })

    it('leaves nothing to undo once another player has chosen', () => {
        const { run, state, actions } = instructedTurns()
        const undone = undoAs(run, state, actions, 'casey')
        const { game, engine } = run
        const chosen = engine.executeCanonicalAction({
            game,
            state: undone.state,
            action: finishTurn(game.id, 'casey')
        })
        const after = [...undone.actions, ...chosen.processedActions]
        expect(latestPlayerUndoTarget(after, 'blair')).toBeUndefined()
    })

    it('replays the recorded stop from the start of the history', () => {
        const { run, state, actions } = instructedTurns()
        const undone = undoAs(run, state, actions, 'blair')
        const { game, engine } = run
        let replayed = run.state
        for (const action of undone.actions) {
            const recorded = structuredClone(action)
            delete recorded.undoPatch
            delete recorded.forwardPatch
            replayed = engine.applyProcessedAction({ game, state: replayed, action: recorded })
        }
        expect(replayed).toEqual(undone.state)
    })

    it('resumes on the player’s own turn, which a single Undo takes back with its turn', () => {
        const { run, state, actions } = instructedTurns()
        const undone = undoAs(run, state, actions, 'blair')
        const { game, engine } = run
        const resumed = engine.executeCanonicalAction({
            game,
            state: undone.state,
            action: setInstructionStops(game.id, 'blair', [])
        })
        expect(summarize(resumed.processedActions).slice(0, 2)).toEqual([
            'user:SetStockInstructionStops:blair',
            'system:FinishStockTurn:blair'
        ])
        const after = [...undone.actions, ...resumed.processedActions]
        expect(latestPlayerUndoTarget(after, 'blair')?.type).toBe('SetStockInstructionStops')
    })

    it('lets a player replace an instruction declared before another player’s instructed turn', () => {
        const { game, engine, state: initial } = exampleGame(Shikoku1889Scenarios, 'trading', 4)
        const [first, second, , fourth] = initial.turnManager.turnOrder
        let state = initial
        const window: GameAction[] = []
        const declared = setInstruction(game.id, fourth, { kind: 'pass' })
        for (const action of [
            declared,
            setInstruction(game.id, second, { kind: 'pass' }),
            finishTurn(game.id, first)
        ]) {
            const result = engine.executeCanonicalAction({ game, state, action })
            window.push(...result.processedActions)
            state = result.updatedState
        }
        expect(window.at(-1)?.instructedBy).toBeDefined()
        const outcome = replaceSupersededAction({
            engine,
            apiActions: Definition.runtime.apiActions,
            game,
            state,
            window,
            replacement: {
                ...setInstruction(game.id, fourth),
                supersedesActionId: declared.id
            }
        })
        expect(outcome.kind).toBe('replace')
    })
})
