// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { CannesGameStateValidator, HydratedCannesGameState, MachineState } from '@tabletop/cannes'
import { scenario, scenarioFiles } from '../../testing/scenarios.js'

const actorOf = (state: HydratedCannesGameState) => {
    const [playerId] = state.activePlayerIds
    return state.getPlayerState(playerId)
}

describe('the scenarios the harness offers', () => {
    it.each(scenarioFiles)('%s is a valid position of its own game', (name, file) => {
        const { game, state, actions } = file
        expect(CannesGameStateValidator.Check(state)).toBe(true)
        expect(game.id).toBe(`scenario-${name}`)
        expect(state.gameId).toBe(game.id)
        expect(actions.every((action) => action.gameId === game.id)).toBe(true)
    })

    it('covers every step a player decides in', () => {
        const steps = new Set(scenarioFiles.map(([, { state }]) => state.machineState))
        for (const step of [
            MachineState.LayingTiles,
            MachineState.Networking,
            MachineState.Producing,
            MachineState.MovingShip,
            MachineState.EndOfGame
        ]) {
            expect(steps).toContain(step)
        }
    })

    it('shows what its name says', () => {
        const golfer = scenario('golf-club')
        const me = actorOf(golfer).playerId
        expect(golfer.mayPlaceCigar(me)).toBe(true)
        expect(golfer.cigarPlaces(me).length).toBeGreaterThan(0)

        const releasing = scenario('release-movies')
        const { schedule, playerId } = actorOf(releasing)
        const movies = {
            action: schedule.action,
            girlie: schedule.girlie,
            sciFi: schedule.sciFi
        }
        expect(releasing.canReleaseMovies(playerId, movies)).toBe(true)

        expect(actorOf(scenario('too-much-for-the-week')).goodsOverRoom()).toBeGreaterThan(0)
        expect(actorOf(scenario('move-rods')).rodsLeft()).toBe(0)
        expect(scenario('send-the-pirate-ship').shipDestinations().length).toBeGreaterThan(1)

        const storing = scenario('store-a-tile')
        const holder = actorOf(storing)
        const canStore = (holder.hand ?? []).some((tileId) =>
            storing.canStoreTile(holder.playerId, tileId)
        )
        expect(canStore).toBe(true)
    })
})
