import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { RecordedHistory, assertExists, type GameAction, type Point } from '@tabletop/common'
import {
    ZimbabweRuntime,
    cellsOf,
    isRaiseMonument,
    tableOf,
    type ZimbabweGameState
} from '@tabletop/great-zimbabwe'
import { SQUARE, squareCentre } from './geometry.js'
import { ritualFixture } from './ritualFixture.js'
import { historyGoods } from './historyGoods.js'
import {
    ROUTE_EASE,
    ROUTE_LANE,
    easedPath,
    routeLines,
    routePaths,
    shiftedLeft,
    undirectedStepKeys
} from './routeLines.js'

describe('the lines of a ritual', () => {
    it('walk square by square from the monument to the craftsman and on to its resource', () => {
        const { state, offers } = ritualFixture()
        const wood = offers.filter((offer) => offer.good.craftsmanId === 'woodCarver:1')
        const lines = routeLines(tableOf(state), '0,4', wood.slice(0, 1), (id) =>
            state.craftsman(id)
        )
        expect(lines.carried).toHaveLength(1)
        expect(lines.drawn).toHaveLength(1)
        expect(lines.sources).toEqual(['3,2'])
        const [carried] = lines.carried
        expect(carried[0]).toEqual(squareCentre('0,4'))
        expect(carried.length).toBeGreaterThan(2)
        const makerSquares = cellsOf(state.craftsman('woodCarver:1')).map(squareCentre)
        expect(makerSquares).toContainEqual(carried[carried.length - 1])
        expect(makerSquares).toContainEqual(lines.drawn[0][0])
        for (const line of [...lines.carried, ...lines.drawn]) {
            line.slice(1).forEach((point, index) => {
                const before = line[index]
                const step = Math.max(Math.abs(point.x - before.x), Math.abs(point.y - before.y))
                expect(step).toBeLessThanOrEqual(SQUARE)
            })
        }
    })

    it('ease their corners without leaving the squares they pass', () => {
        const path = easedPath(
            [
                { x: 0, y: 0 },
                { x: 100, y: 0 },
                { x: 100, y: 100 }
            ],
            20
        )
        expect(path).toBe('M0 0L80 0Q100 0 100 20L100 100')
    })

    it('shift a line to its left, meeting at the corners', () => {
        const line = [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 100, y: 100 }
        ]
        expect(shiftedLeft(line, 10)).toEqual([
            { x: 0, y: -10 },
            { x: 110, y: -10 },
            { x: 110, y: 100 }
        ])
    })

    it('shift a drawn line that shares a step with a carried line, and no other', () => {
        const carried = [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 200, y: 0 }
        ]
        const sharing = [
            { x: 200, y: 0 },
            { x: 100, y: 0 },
            { x: 100, y: 100 }
        ]
        const alone = [
            { x: 0, y: 100 },
            { x: 0, y: 200 }
        ]
        const paths = routePaths([{ carried: [carried], drawn: [sharing, alone], sources: [] }])
        expect(paths.carried).toEqual([easedPath(carried, ROUTE_EASE)])
        expect(paths.drawn).toEqual([
            easedPath(shiftedLeft(sharing, ROUTE_LANE), ROUTE_EASE),
            easedPath(alone, ROUTE_EASE)
        ])
    })

    it('keep the resource line of a raise in the history clear of the line carrying its good', () => {
        const file = new URL('../../scenarios/late-game.json', import.meta.url)
        const scenario: { state: ZimbabweGameState; actions: GameAction[] } = JSON.parse(
            readFileSync(file, 'utf8')
        )
        const raise = scenario.actions
            .filter(isRaiseMonument)
            .find((action) => action.id === 'bot-96')
        assertExists(raise, 'The late game has the raise')
        const history = new RecordedHistory(scenario.state, scenario.actions)
        const state = ZimbabweRuntime.hydrator.hydrateState(history.after(raise.id))
        const [{ lines }] = historyGoods(raise, state)
        const carriedSteps = new Set(lines.carried.flatMap(undirectedStepKeys))
        const sharing = (line: Point[]) =>
            undirectedStepKeys(line).some((step) => carriedSteps.has(step))
        const index = lines.drawn.findIndex(sharing)
        expect(index).toBeGreaterThanOrEqual(0)
        const drawn = lines.drawn[index]

        const shifted = shiftedLeft(drawn, ROUTE_LANE)
        expect(routePaths([lines]).drawn[index]).toBe(easedPath(shifted, ROUTE_EASE))
        expect(sharing(shifted)).toBe(false)
    })
})
