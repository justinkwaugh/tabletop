import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { RouteEvaluation, atRunningStep } from '@tabletop/18xx'
import { autorouter } from '../test/bot.js'
import { edit, kit, opened, place } from '../test/kit.js'
import { RouteRules1848 } from './routes.js'

describe('the 2E in the autorouter (§8.2.5, §10.1.3)', () => {
    it('is routed with the company’s other trains, apart from their track, and proven best', () => {
        const game = opened(4, 3)
        edit(game, (state) => {
            state.phaseId = '5'
            kit.operated(state, 'CAR', game.player)
            // Whyalla, Port Augusta and the line north to Alice Springs: one track for both trains.
            place(state, 'E1', ['57', '6', '5'], ['E2'])
            place(state, 'E2', ['57', '6', '5'], ['E1', 'D3'])
            place(state, 'D3', ['9', '8', '7'], ['E2', 'C2'])
            place(state, 'C2', ['9', '8', '7'], ['D3', 'B3'])
            place(state, 'B3', ['9', '8', '7'], ['C2', 'A2'])
            kit.giveTrain(state, 'CAR', '2E')
            kit.giveTrain(state, 'CAR', '2')
            const station = state.stations.find(
                (entry) => entry.companyId === 'CAR' && entry.status !== 'placed'
            )
            assertExists(station, 'The CAR has a station to place')
            Object.assign(station, {
                status: 'placed',
                position: { locationId: 'E1', nodeId: 'city', slot: 0 }
            })
        })
        const state = atRunningStep(game.hydrated, 'CAR')
        const { result, exhaustive } = autorouter.solve(state, RouteRules1848, 'CAR')
        expect(exhaustive).toBe(true)
        expect(result.revenue).toBe(100)
        const routes = Object.fromEntries(
            result.routes.map((route) => [
                route.trainId.split('/')[1],
                {
                    revenue: route.revenue,
                    stops: route.visits.map((visit) => visit.locationId).sort()
                }
            ])
        )
        // The 2E calls only at its station and Alice Springs; the 2 takes Whyalla beside it.
        expect(routes['2E']).toEqual({ revenue: 60, stops: ['A2', 'E2'] })
        expect(routes['2']).toEqual({ revenue: 40, stops: ['E1', 'E2'] })
        const evaluation = new RouteEvaluation(state, RouteRules1848)
        const [first, second] = result.routes.map((route) => {
            const { resources } = evaluation.evaluateFleetRoute('CAR', route)
            assertExists(resources, 'Each route found is legal')
            return resources
        })
        assertExists(first, 'The 2 runs')
        assertExists(second, 'The 2E runs')
        expect(first.filter((resource) => second.includes(resource))).toEqual([])
    })
})
