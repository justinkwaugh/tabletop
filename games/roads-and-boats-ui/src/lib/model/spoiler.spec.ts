// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ActionSource, GameEngine, type GameAction } from '@tabletop/common'
import { ActionType, Good, Phase, RoadsAndBoatsRuntime } from '@tabletop/roads-and-boats'
import { scenarioFile } from '../../testing/scenarios.js'
import { spoilerOf } from './spoiler.js'

type Step = { type: ActionType } & Record<string, unknown>

const MINT = '1,4/0'
const DONKEY = 'ann:7'
const gold = (count: number) => [{ good: Good.Gold, count }]

const toMint: Step = {
    type: ActionType.Move,
    transporterId: DONKEY,
    path: [{ place: MINT }],
    geese: 0
}
const loadsGold: Step = {
    type: ActionType.MoveGoods,
    transporterId: DONKEY,
    from: MINT,
    to: DONKEY,
    goods: gold(1)
}
const makesCoins: Step = {
    type: ActionType.Produce,
    buildingId: '1,4#0',
    good: Good.Coins,
    to: MINT,
    payment: [{ from: MINT, goods: [...gold(2), { good: Good.Fuel, count: 1 }] }]
}
const done: Step = { type: ActionType.EndPhase, phase: Phase.Production }

function table() {
    const engine = new GameEngine(RoadsAndBoatsRuntime)
    const { game, state: opening } = scenarioFile('online-wait-for-others')
    const actions: GameAction[] = []
    let state = opening
    const by = (playerId: string, step: Step, index: number): GameAction => ({
        id: `${playerId} ${index}`,
        gameId: game.id,
        source: ActionSource.User,
        playerId,
        simultaneousGroupId: 'turn-19',
        ...step
    })
    function* latestFirst() {
        let before = state
        for (const action of actions.toReversed()) {
            before = engine.undoProcessedAction({ action, state: before })
            yield { action, before }
        }
    }
    return {
        play(playerId: string, ...steps: Step[]) {
            for (const step of steps) {
                const action = by(playerId, step, actions.length)
                const result = engine.executeCanonicalAction({ game, state, action })
                state = result.updatedState
                actions.push(...result.processedActions)
            }
        },
        spoiler(...plan: Step[]) {
            const steps = plan.map((step, index) => by('ann', step, 100 + index))
            const failed = steps[steps.length - 1]
            const planner = { engine, game, playerId: 'ann' }
            return spoilerOf(planner, { played: latestFirst(), steps, failed })
        }
    }
}

describe('who made a planned action impossible', () => {
    it('is found past what the player and others did since', () => {
        const { play, spoiler } = table()
        play('ann', { type: ActionType.PlanAhead })
        play('cleo', makesCoins, done)
        play('ann', toMint)
        expect(spoiler(loadsGold)).toMatchObject({ type: ActionType.Produce, playerId: 'cleo' })
    })

    it('is found while what was planned before the action still waits', () => {
        const { play, spoiler } = table()
        play('ann', { type: ActionType.PlanAhead })
        play('cleo', makesCoins, done)
        expect(spoiler(toMint, loadsGold)).toMatchObject({ playerId: 'cleo' })
    })

    it('is nobody when it was so before the player planned', () => {
        const { play, spoiler } = table()
        play('cleo', makesCoins)
        play('ann', { type: ActionType.PlanAhead })
        play('cleo', done)
        play('ann', toMint)
        expect(spoiler(loadsGold)).toBeUndefined()
    })
})
