import {
    assertExists,
    createCallGameAction,
    gameCallDescription,
    gameCallOf,
    type GameAction
} from '@tabletop/common'
import {
    ActionType,
    epochNumber,
    HydratedFeudumGameState,
    isBeginDawn,
    isMove,
    isScoreGame
} from '@tabletop/feudum'
import {
    perspectivesOf,
    processedOf,
    realGames,
    recordFor,
    writsNamedIn
} from '@tabletop/feudum/testing'
import { describe, expect, it } from 'vitest'
import { ActionSamples } from '$lib/testing/actionSamples.js'
import { aggregateHistory } from '$lib/utils/actionAggregator.js'
import type { ActionLineView } from './actionDescription.js'
import { stepPicture, stepShown, stepWords } from './stepShown.js'

const Names: Readonly<Record<string, string>> = { p1: 'Ana', p2: 'Bram', p3: 'Cleo' }

const viewOf = (viewerId?: string): ActionLineView => ({
    viewerId,
    nameOf: (id) => Names[id] ?? id,
    dummyName: () => 'grey'
})

const NotCalled = () => undefined

function logged(actions: readonly GameAction[]): GameAction[] {
    return actions.map((action, index) => ({ ...action, id: `at-${index}`, index }))
}

const by = <T extends GameAction>(action: T, playerId: string): T => ({ ...action, playerId })

function stepAt(actions: readonly GameAction[], index = actions.length - 1, start?: number) {
    const seen = logged(actions).slice(0, index + 1)
    return stepShown(
        aggregateHistory(seen, {
            rounds: start === undefined ? [] : [{ type: 'round', number: 1, start }],
            epoch: 1
        }),
        index
    )
}

const typesOf = (step: ReturnType<typeof stepAt>) => step?.told.actions.map(({ type }) => type)

describe('R-5.1, R-4.4.4 Whole games at 2 to 5 seats, stepped back to every Action, from every perspective', () => {
    it.each(realGames().map((walk) => ({ walk, seats: walk.game.players.length })))(
        '$seats seats: the step names no writ its looker may not see, reads no later Action, and says the same to all of whose step it is',
        ({ walk }) => {
            const actions = processedOf(walk)
            const final = new HydratedFeudumGameState(walk.final)
            const table = { rounds: final.roundManager.series, epoch: epochNumber(final) }
            const nameOf = (id: string) => `<${id}>`
            let told = 0
            let keptBack = 0
            for (const perspective of perspectivesOf(walk)) {
                const viewerId = perspective.kind === 'player' ? perspective.playerId : undefined
                const seen = actions.map((action) => recordFor(action, perspective, walk))
                seen.forEach((action, index) => {
                    const step = stepShown(
                        aggregateHistory(seen.slice(0, index + 1), table),
                        action.index
                    )
                    if (!step) {
                        return
                    }
                    told += 1
                    expect(step.told.actions.every((one) => seen.indexOf(one) <= index)).toBe(true)
                    expect(step.playerId).toBe(
                        stepShown(aggregateHistory(actions.slice(0, index + 1), table), index)
                            ?.playerId
                    )
                    const open = new Set(step.told.actions.flatMap((one) => writsNamedIn(one)))
                    const picture = stepPicture(step, { viewerId })
                    for (const writId of writsNamedIn(picture)) {
                        expect(open.has(writId), action.type).toBe(true)
                    }
                    const words = stepWords(
                        step,
                        { viewerId, nameOf, dummyName: () => 'grey' },
                        NotCalled
                    )
                    expect(words, action.type).toBeDefined()
                    expect(words, action.type).not.toMatch(
                        /\b(forest|desert|island|sea|mountain|badlands) \d|space\./i
                    )
                    // One screen for all seats holds every field, and tells the looker no more.
                    const whole = {
                        ...step,
                        told: { ...step.told, actions: step.told.actions.map(held) }
                    }
                    expect(stepPicture(whole, { viewerId }), action.type).toEqual(picture)
                    // Host View does tell more, so there was something here to keep back.
                    if (
                        JSON.stringify(stepPicture(whole, { viewerId, hostView: true })) !==
                        JSON.stringify(picture)
                    ) {
                        keptBack += 1
                    }
                    expect(
                        stepWords(whole, { viewerId, nameOf, dummyName: () => 'grey' }, NotCalled)
                    ).toBe(words)
                })
            }
            expect(told).toBeGreaterThan(100)
            expect(keptBack).toBeGreaterThan(10)

            function held({ index }: GameAction): GameAction {
                const action = actions.find((one) => one.index === index)
                assertExists(action, 'The table holds every Action')
                return action
            }
        }
    )
})

describe('R-X.2 What a step is', () => {
    const start = ActionSamples[ActionType.StartRound]
    const move = by(ActionSamples[ActionType.Move], 'p1')
    const explore = by(ActionSamples[ActionType.Explore], 'p2')
    const keep = by(ActionSamples[ActionType.KeepWrits], 'p2')
    const passed = ActionSamples[ActionType.AdvanceTurn]
    const ended = ActionSamples[ActionType.EndRound]
    const fed = ActionSamples[ActionType.NourishPawns]
    const dawn = ActionSamples[ActionType.BeginDawn]
    const goods = ActionSamples[ActionType.ReplenishMap]

    it('nothing at a round’s start, and nothing before the first Action', () => {
        expect(stepAt([start], 0, 0)).toBeUndefined()
        expect(stepShown([], undefined)).toBeUndefined()
        expect(stepShown(aggregateHistory([], { rounds: [], epoch: 1 }), 0)).toBeUndefined()
    })

    it('R-4.12 a turn that ends the round: the seat’s Action and what followed from it', () => {
        const step = stepAt([explore, keep, passed, move, passed, ended])
        expect(step?.playerId).toBe('p1')
        expect(typesOf(step)).toEqual([ActionType.Move, ActionType.EndRound])
        expect(stepAt([explore, keep, passed, move, passed, ended], 3)?.told.actions).toHaveLength(
            1
        )
    })

    it('R-4.11.2 a dawn: the dawn so far, never the feeding before it, and no seat', () => {
        const actions = [move, passed, fed, dawn, goods]
        expect(typesOf(stepAt(actions))).toEqual([ActionType.BeginDawn, ActionType.ReplenishMap])
        expect(typesOf(stepAt(actions, 3))).toEqual([ActionType.BeginDawn])
        expect(stepAt(actions)?.playerId).toBeUndefined()
        expect(typesOf(stepAt(actions, 2))).toEqual([ActionType.NourishPawns])
    })

    it('R-4.4 a seat that keeps its writs: that alone, not the Explore before it', () => {
        expect(typesOf(stepAt([explore, keep]))).toEqual([ActionType.KeepWrits])
        expect(typesOf(stepAt([explore, keep], 0))).toEqual([ActionType.Explore])
    })

    it('R-3.3 the pouches’ reveal is the table’s, not the last seat’s to finalise its hand', () => {
        const hand = by(ActionSamples[ActionType.FinaliseHand], 'p2')
        const actions = [hand, ActionSamples[ActionType.RevealPouches]]
        expect(stepAt(actions, 0)?.playerId).toBe('p2')
        const step = stepAt(actions)
        expect(step?.playerId).toBeUndefined()
        expect(typesOf(step)).toEqual([ActionType.RevealPouches])
    })

    it('R-4.12.3 what a dawn goes on with once a seat has collected is the table’s', () => {
        const collected = by(ActionSamples[ActionType.CollectLandscapes], 'p2')
        const actions = [dawn, collected, ActionSamples[ActionType.ReplenishGuilds]]
        expect(stepAt(actions, 1)?.playerId).toBe('p2')
        expect(stepAt(actions)?.playerId).toBeUndefined()
        expect(typesOf(stepAt(actions))).toEqual([ActionType.ReplenishGuilds])
    })

    it.each([
        ['for a winner', 'p2', /Bram wins/],
        ['for none', undefined, /no winner/]
    ])('a game called in mid-turn %s has no chip, and the platform’s sentence', (_, won, says) => {
        const call = createCallGameAction({
            gameId: 'game',
            ballot: {
                initiatorPlayerId: 'p1',
                ...(won ? { declaredWinnerId: won } : {}),
                approvingPlayerIds: ['p1', 'p2', 'p3'],
                decliningPlayerIds: []
            },
            players: [{}, {}, {}]
        })
        const called = (action: GameAction) => {
            const made = gameCallOf(action)
            return made && gameCallDescription(made, (id) => Names[id] ?? id)
        }
        for (const actions of [
            [move, passed, explore, call],
            [move, call],
            [dawn, call]
        ]) {
            const step = stepAt(actions)
            assertExists(step, 'The call is a step')
            expect(step.playerId).toBeUndefined()
            expect(step.told.playerId).toBeUndefined()
            expect(step.told.actions).toHaveLength(1)
            expect(stepWords(step, viewOf('p1'), called)).toMatch(says)
        }
        const before = stepAt([move, passed, explore, call], 2)
        expect(before?.playerId).toBe('p2')
    })

    it('R-3.13 a fight’s answer is the seat’s that gave it', () => {
        const attack = by(ActionSamples[ActionType.Conquer], 'p1')
        const answer = by(ActionSamples[ActionType.AnswerAttack], 'p2')
        const step = stepAt([attack, answer])
        expect(step?.playerId).toBe('p2')
        expect(typesOf(step)).toEqual([ActionType.AnswerAttack])
        assertExists(step, 'The answer is a step')
        expect(stepPicture(step, { viewerId: 'p3' }).rows[0]?.seat).toBeUndefined()
    })
})

describe('The step’s words', () => {
    const wordsOf = (action: GameAction, viewerId?: string) => {
        const step = stepAt([action])
        assertExists(step, `${action.type} is a step`)
        return stepWords(step, viewOf(viewerId), NotCalled)
    }
    const Plain: readonly (readonly [ActionType, string])[] = [
        [
            ActionType.Move,
            'moved monk from the forest to the island by ferry (2s), then within the island by road · pilfered iron from a farm on the island'
        ],
        [
            ActionType.Migrate,
            'migrated the monk off the forest and a knight onto the desert · ship left in the forest · sulfur to the haversack · Distant Kin'
        ],
        [
            ActionType.Influence,
            'placed 2 markers: ruler of the forest, serf of the desert (displacing Bram) · Money is Influence in the desert'
        ],
        [
            ActionType.TendLandscape,
            'tended a sulfur mine in the forest · filled 2 · +1 vp · collected: kept 2, paid Bram 1'
        ],
        [ActionType.Conquer, "attacked Bram's knight in the desert and asked Bram to answer"],
        [ActionType.ReplenishMap, 'New goods: wood in the forest'],
        [ActionType.PlaceVessel, 'placed a flying machine in the desert'],
        [ActionType.KeepWrits, 'drew 3, kept 1, 2 under the deck'],
        [ActionType.FinaliseHand, 'finalised']
    ]
    it.each(Plain)(
        '%s, to another seat: its places in plain words, its seat left to the chip',
        (type, said) => {
            expect(wordsOf(ActionSamples[type], 'p3')).toBe(said)
        }
    )

    it('R-3.7 an earlier step from another region says where it went, then where next', () => {
        const move = ActionSamples[ActionType.Move]
        assertExists(isMove(move) ? move.metadata : undefined, 'The sample moved')
        if (isMove(move) && move.metadata) {
            const [first, second] = move.metadata.steps
            const onward = {
                ...move,
                steps: [
                    { ...move.steps[0], to: 'space.forest.3' as const, ferry: undefined },
                    { ...move.steps[1], to: 'space.desert.1' as const }
                ],
                metadata: {
                    ...move.metadata,
                    pilfer: undefined,
                    steps: [
                        { ...first, fare: undefined },
                        { ...second, from: 'space.forest.3' as const }
                    ]
                }
            }
            expect(wordsOf(onward, 'p1')).toBe(
                'moved monk within the forest by ship, then to the desert by road'
            )
        }
    })

    it('R-4.12 what followed from the seat’s Action is told after it', () => {
        const step = stepAt([ActionSamples[ActionType.Tax], ActionSamples[ActionType.EndRound]])
        assertExists(step, 'The turn is a step')
        expect(stepWords(step, viewOf('p1'), NotCalled)).toMatch(
            /^taxed 5s · .* · The round ended · /
        )
    })

    it('R-4.11.2, R-6.2 a dawn and the end are named', () => {
        const dawn = ActionSamples[ActionType.BeginDawn]
        expect(isBeginDawn(dawn) && wordsOf(dawn)).toMatch(/^Dawn of epoch (II|III|IV|V)$/)
        const end = ActionSamples[ActionType.ScoreGame]
        expect(isScoreGame(end) && wordsOf(end)).toBe('The end')
    })
})
