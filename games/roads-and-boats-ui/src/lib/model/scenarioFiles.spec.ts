// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { MachineState, RoadsAndBoatsGameStateValidator } from '@tabletop/roads-and-boats'
import { arrange } from '$lib/map/arrangement.js'
import { scenario, scenarioFiles } from '../../testing/scenarios.js'

describe('the scenarios the harness offers', () => {
    it.each(scenarioFiles)(
        '%s holds a valid state of its own game',
        (name, { game, state, actions }) => {
            expect(RoadsAndBoatsGameStateValidator.Check(state)).toBe(true)
            expect(game.id).toBe(`scenario-${name}`)
            expect(state.gameId).toBe(game.id)
            expect(actions.every((action) => action.gameId === game.id)).toBe(true)
        }
    )

    it.each(scenarioFiles)('%s has room for every piece on the map', (name) => {
        const state = scenario(name)
        const { piles, standing } = arrange(state, state.land())
        const drawn = standing.flatMap(({ transporters, rider }) => [
            ...transporters,
            ...(rider ? [rider] : [])
        ])
        expect(drawn.map(({ id }) => id).toSorted()).toEqual(
            state.transporters.map(({ id }) => id).toSorted()
        )
        const places = Object.entries(state.ground).filter(([, goods]) => goods.length > 0)
        expect(new Set(piles.map(({ place }) => place))).toEqual(
            new Set(places.map(([place]) => place))
        )
        const spots = [...piles, ...standing].map(({ at }) => `${at.x.toFixed()} ${at.y.toFixed()}`)
        expect(new Set(spots).size).toBe(spots.length)
    })

    it('covers the auction, the homes, the order of play, the trades and the bricks', () => {
        const steps = new Set(scenarioFiles.map(([, { state }]) => state.machineState))
        for (const step of [
            MachineState.Auctioning,
            MachineState.ChoosingHomes,
            MachineState.SettingOrder,
            MachineState.Trading,
            MachineState.BuildingWonder
        ]) {
            expect(steps).toContain(step)
        }
    })
})
