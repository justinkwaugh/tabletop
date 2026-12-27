// @vitest-environment node
// Only game logic: the client runes environment lacks globals the logic package loads with.
import { describe, expect, it } from 'vitest'
import {
    AntiquityGameStateValidator,
    BuildingType,
    MachineState,
    MAX_CITIES,
    Saint,
    judge,
    saintProgress
} from '@tabletop/antiquity'
import { forecast } from './forecast.js'
import { scenario, scenarioFiles } from '../../testing/scenarios.js'

describe('the scenarios the harness offers', () => {
    it.each(scenarioFiles)(
        '%s holds a valid state of its own game',
        (name, { game, state, actions }) => {
            expect(AntiquityGameStateValidator.Check(state)).toBe(true)
            expect(game.id).toBe(`scenario-${name}`)
            expect(state.gameId).toBe(game.id)
            expect(actions.every((action) => action.gameId === game.id)).toBe(true)
        }
    )

    it.each(['four-cities', 'four-cities-countryside'])('%s has the most cities', (name) => {
        const state = scenario(name)
        const most = state.players.map(({ estate }) => estate.cityIds.length)
        expect(Math.max(...most)).toBe(MAX_CITIES)
    })

    it('Last step waits for one player, whose saint is satisfied', () => {
        const state = scenario('last-step')
        expect(state.machineState).toBe(MachineState.Polluting)
        const [playerId, ...others] = state.activePlayerIds
        expect(others).toEqual([])
        const player = state.getPlayerState(playerId)
        expect(saintProgress(state, player, Saint.Nicolo).met).toBe(true)
        expect(judge(state).winnerIds).toEqual([playerId])
    })
})

describe('what the round would end with', () => {
    it('loses every good and suffers the famine without a store', () => {
        const state = scenario('san-nicolo')
        const [player] = state.players
        expect(forecast(state, player)).toEqual({
            held: 11,
            kept: 0,
            famine: 1,
            food: 0,
            granary: 0,
            graves: 1,
            pollution: 6
        })
    })

    it('keeps food first in a store that is short of room, and counts the granary', () => {
        const state = scenario('storing-goods')
        const [player] = state.players
        state.famine = 9
        const told = forecast(state, player)
        const coming = state.countryside
            .producersOf(player.playerId)
            .filter(({ good }) => ['grain', 'olives', 'sheep', 'fish'].includes(good)).length
        expect(player.estate.works(BuildingType.Granary)).toBe(true)
        expect(told).toMatchObject({ held: 8, kept: 6, food: 3 + coming, granary: 3 })
        expect(told.graves).toBe(9 - 3 - told.food)
    })
})
