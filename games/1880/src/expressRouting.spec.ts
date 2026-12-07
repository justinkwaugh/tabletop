import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import {
    RouteEvaluation,
    TileEdges,
    atRunningStep,
    rotateTileFace,
    type TileEdge,
    type TileFace
} from '@tabletop/18xx'
import { autorouter } from '../test/bot.js'
import { edit, kit, opened, placeStation } from '../test/kit.js'
import { Map1880, RussiaLocationId, VladivostokLocationId } from './map.js'
import { RouteRules1880 } from './routes.js'
import type { State1880 } from './state.js'
import { TileSet1880 } from './tiles.js'

function edgeToward(from: string, to: string): TileEdge {
    for (const edge of TileEdges) {
        if (Map1880.across(from, edge)?.location.id === to) return edge
    }
    throw new Error(`${from} does not border ${to}`)
}

function joins(face: TileFace, edges: readonly TileEdge[]): boolean {
    return edges.every((edge) =>
        face.paths.some((path) =>
            path.endpoints.some((end) => end.kind === 'edge' && end.edge === edge)
        )
    )
}

function place(
    state: State1880,
    locationId: string,
    numbers: readonly string[],
    toward: readonly string[]
): void {
    const edges = toward.map((other) => edgeToward(locationId, other))
    for (const number of numbers) {
        const definitionId = number.includes(':') ? number : `18xx:${number}`
        const definition = TileSet1880.definitions.find((tile) => tile.id === definitionId)
        assertExists(definition, `Unknown tile ${number}`)
        const [piece] = TileSet1880.availablePieces(state.tileInventory, definitionId)
        if (!piece) continue
        for (const rotation of TileEdges) {
            if (!joins(rotateTileFace(definition.face, rotation), edges)) continue
            state.tileInventory = TileSet1880.replace(state.tileInventory, {
                locationId,
                placement: { pieceId: piece.id, definitionId, rotation },
                returnPrevious: false
            })
            return
        }
    }
    throw new Error(`No tile joins ${toward.join()} in ${locationId}`)
}

function buildTransSiberianNetwork(trains: readonly string[]) {
    const game = opened(4, 3)
    edit(game, (state) => {
        state.phaseId = 'D1'
        kit.operated(state, 'BCR', game.player)
        placeStation(state, 'BCR:home', { locationId: 'F8', nodeId: 'city-2', slot: 0 })
        const secondStation = state.stations.find(
            (entry) => entry.companyId === 'BCR' && entry.status !== 'placed'
        )
        assertExists(secondStation, 'BCR has a second station')
        placeStation(state, secondStation.id, { locationId: 'B8', nodeId: 'city', slot: 0 })

        // Trans-Siberian corridor (A3 Russia -> A15 Vladivostok) looping through 10 stops
        // (A3, A5, A7, B8, C9, E9, F10, C11, B14, A15) with branches to Beijing (F8) and H10.
        place(state, 'A5', ['14', '15', '57'], ['A3', 'A7'])
        place(state, 'A7', ['887', '888', '1880:8850'], ['A5', 'B8'])
        place(state, 'A9', ['8', '9', '7'], ['B8', 'A11'])
        place(state, 'A11', ['9'], ['A9', 'A13'])
        place(state, 'A13', ['9'], ['A11', 'A15'])
        place(state, 'B8', ['14', '15', '619'], ['A7', 'A9', 'C9'])
        place(state, 'C9', ['14', '15', '619'], ['B8', 'D8', 'C11'])
        place(state, 'D8', ['7', '8', '9'], ['C9', 'E9'])
        place(state, 'E9', ['14', '15', '619'], ['D8', 'F8', 'F10'])
        place(state, 'F10', ['14', '15', '619'], ['E9', 'E11', 'G9'])
        place(state, 'E11', ['7', '8', '9'], ['F10', 'D10'])
        place(state, 'D10', ['7', '8', '9'], ['E11', 'C11'])
        place(state, 'C11', ['14', '15', '619'], ['C9', 'D10', 'C13'])
        place(state, 'C13', ['7', '8', '9'], ['C11', 'B14'])
        place(state, 'B14', ['14', '15', '5', '6', '57'], ['C13', 'A15'])
        place(state, 'G9', ['887', '888'], ['F10', 'H10'])
        place(state, 'H10', ['57', '5', '6'], ['G9'])

        for (const train of trains) kit.giveTrain(state, 'BCR', train)
    })
    return atRunningStep(game.hydrated, 'BCR')
}

describe('6E and 8E express trains in the 1880 autorouter (§X Trains)', () => {
    it('proves optimal 6E and 8E routes across the Trans-Siberian corridor', () => {
        const state6E = buildTransSiberianNetwork(['6E'])
        const solved6E = autorouter.solve(state6E, RouteRules1880, 'BCR', { timeLimitMs: 5_000 })
        expect(solved6E.exhaustive).toBe(true)
        expect(solved6E.result.routes).toHaveLength(1)
        const route6E = solved6E.result.routes[0]
        expect(route6E.visits.length).toBeGreaterThan(6)
        expect(route6E.visits.map((v) => v.locationId)).toContain(RussiaLocationId)
        expect(route6E.visits.map((v) => v.locationId)).toContain(VladivostokLocationId)
        const eval6E = new RouteEvaluation(state6E, RouteRules1880).evaluateFleetRoute(
            'BCR',
            route6E
        )
        assertExists(eval6E.route, '6E route is legal')
        expect(eval6E.route.result.revenue).toBe(route6E.revenue)

        const state8E = buildTransSiberianNetwork(['8E'])
        const solved8E = autorouter.solve(state8E, RouteRules1880, 'BCR', { timeLimitMs: 5_000 })
        expect(solved8E.exhaustive).toBe(true)
        expect(solved8E.result.routes).toHaveLength(1)
        const route8E = solved8E.result.routes[0]
        expect(route8E.visits.length).toBeGreaterThan(8)
        expect(solved8E.result.revenue).toBeGreaterThan(solved6E.result.revenue)
        const eval8E = new RouteEvaluation(state8E, RouteRules1880).evaluateFleetRoute(
            'BCR',
            route8E
        )
        assertExists(eval8E.route, '8E route is legal')
        expect(eval8E.route.result.revenue).toBe(route8E.revenue)
    })

    it('proves an optimal disjoint pair for a company running both a 6E and an 8E', () => {
        const state = buildTransSiberianNetwork(['6E', '8E'])
        const solved = autorouter.solve(state, RouteRules1880, 'BCR', { timeLimitMs: 5_000 })
        expect(solved.exhaustive).toBe(true)
        expect(solved.result.routes).toHaveLength(2)

        const evaluation = new RouteEvaluation(state, RouteRules1880)
        const [first, second] = solved.result.routes.map((route) => {
            const evaluated = evaluation.evaluateFleetRoute('BCR', route)
            assertExists(evaluated.route, 'Each route is legal')
            expect(evaluated.route.result.revenue).toBe(route.revenue)
            return evaluated.resources
        })
        assertExists(first)
        assertExists(second)
        expect(first.filter((resource) => second.includes(resource))).toEqual([])
    })
})
