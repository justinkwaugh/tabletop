import { describe, expect, it } from 'vitest'
import { createGame, engine, playToEnd } from '../util/testPlaythrough.js'
import { ActionType } from './actions.js'
import { Discipline } from './discipline.js'
import { BridgesRuntime } from './runtime.js'
import { standardDeployments } from './standardDeployment.js'
import { startingBoard } from './startingBoard.js'

describe.each([
    { count: 2, perPlayer: 1, perVillage: 2 },
    { count: 3, perPlayer: 1, perVillage: 2 },
    { count: 4, perPlayer: 2, perVillage: 3 }
])('Standard Deployment with $count players', ({ count, perPlayer, perVillage }) => {
    it('keeps the deployment rules', () => {
        const board = startingBoard(count)
        const deployments = standardDeployments(count)
        expect(deployments).toHaveLength(count)
        const slots = deployments.flatMap((deployment) =>
            Object.values(Discipline).map((discipline) => `${discipline}${deployment[discipline]}`)
        )
        expect(new Set(slots).size).toBe(count * Object.values(Discipline).length)
        for (const [village, { stone }] of board.villages.entries()) {
            const scholars = deployments.map(
                (deployment) =>
                    Object.values(Discipline).filter(
                        (discipline) => deployment[discipline] === village
                    ).length
            )
            for (const own of scholars) expect(own).toBeLessThanOrEqual(stone ? 0 : perPlayer)
            expect(scholars.reduce((total, own) => total + own, 0)).toBeLessThanOrEqual(perVillage)
        }
    })

    it('starts play with seven masters each and every action open', () => {
        const game = createGame(count)
        game.config = { standardDeployment: true }
        const { initialState } = engine.startGame(game)
        for (const player of initialState.players) {
            expect(player.score).toBe(7)
            expect(Object.values(player.pieces)).toEqual(Array.from({ length: 7 }, () => 5))
        }
        const state = BridgesRuntime.hydrator.hydrateState(initialState)
        const [playerId] = state.activePlayerIds
        expect(state.isDeploying(playerId)).toBe(false)
        expect(engine.getValidActionTypesForPlayer(game, initialState, playerId)).toEqual([
            ActionType.PlaceMaster,
            ActionType.RecruitStudents
        ])
        expect(state.deploymentPlacements()).toBe(0)
        expect(playToEnd(game, initialState).winningPlayerIds).toHaveLength(1)
    })
})
