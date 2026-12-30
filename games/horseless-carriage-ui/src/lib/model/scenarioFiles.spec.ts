// @vitest-environment node
// Only game logic: the client runes environment lacks globals the logic package loads with.
import { describe, expect, it } from 'vitest'
import { calculateActionChecksum } from '@tabletop/common'
import {
    BuildStatus,
    HorselessGameStateValidator,
    LAST_YEAR,
    MachineState,
    WindowSize,
    brochuresOf,
    buildProblems,
    cellsOf,
    contains,
    emptyOrder,
    focusOrder,
    handOf,
    isOnMarket,
    outlookOf,
    researchMoves,
    stationProblems,
    totalVehicles,
    windowPlacements
} from '@tabletop/horseless-carriage'
import { scenario, scenarioFiles } from '../../testing/scenarios.js'

describe('the scenarios the harness offers', () => {
    it.each(scenarioFiles)(
        '%s holds a valid state of its own game',
        (name, { game, state, actions }) => {
            expect(HorselessGameStateValidator.Check(state)).toBe(true)
            expect(game.id).toBe(`scenario-${name}`)
            expect(state.gameId).toBe(game.id)
            expect(actions.every((action) => action.gameId === game.id)).toBe(true)
            expect(state.actionCount).toBe(actions.length)
            // The harness refuses a file whose actions are not the ones that led to its state.
            expect(calculateActionChecksum(0, actions)).toBe(state.actionChecksum)
        }
    )

    it.each([
        ['building-waiting', BuildStatus.Submitted],
        ['plan-returned', BuildStatus.Returned]
    ])('%s has one player whose plan is there', (name, status) => {
        const { players } = scenario(name)
        expect(players.filter(({ building }) => building === status)).toHaveLength(1)
    })

    it('Plan returned waits for a player whose plan no longer holds', () => {
        const state = scenario('plan-returned')
        const [playerId, ...others] = state.activePlayerIds
        expect(others).toEqual([])
        const player = state.getPlayerState(playerId)
        const problems = buildProblems(state, player, player.order ?? emptyOrder())
        expect(problems.length).toBeGreaterThan(0)
    })

    it.each(['focus-year-3', 'focus-five-players'])('%s begins with the most charts', (name) => {
        const state = scenario(name)
        const most = Math.max(...state.players.map(({ gantt }) => gantt))
        expect(state.getPlayerState(focusOrder(state)[0]).gantt).toBe(most)
    })

    it.each(['research-first', 'research-year-4', 'research-five-players'])(
        '%s has markers to move',
        (name) => {
            const state = scenario(name)
            expect(state.machineState).toBe(MachineState.Researching)
            expect(researchMoves(state, state.activePlayerIds[0]).length).toBeGreaterThan(0)
        }
    )

    it.each(['selling-introductory', 'building-introductory'])('%s makes only cars', (name) => {
        const state = scenario(name)
        expect(state.introductory).toBe(true)
        const made = state.players.flatMap((player) => brochuresOf(state, player))
        expect(made.every(({ makes }) => makes.sports + makes.truck === 0)).toBe(true)
    })

    it('Selling many cars has windows that reach different buyers', () => {
        const state = scenario('selling-many-cars')
        const player = state.getPlayerState(state.activePlayerIds[0])
        const outlooks = outlookOf(state, player).filter(({ niches }) => niches.length > 0)
        expect(outlooks.length).toBeGreaterThan(1)
        const [{ brochure, stock }] = outlooks
        expect(totalVehicles(stock)).toBe(6)
        expect(brochure.window).toBe(WindowSize.Medium)
        const places = windowPlacements(state, brochure).filter(
            (rect) => contains(rect, { x: 1, y: 1 }) && cellsOf(rect).every(isOnMarket)
        )
        expect(places).toHaveLength(4)
        expect(stationProblems(state, player, emptyOrder())).toEqual([])
    })

    it('Playing cards leaves everyone a hand to choose from', () => {
        const state = scenario('playing-cards')
        const [first] = state.activePlayerIds
        expect(handOf(state, state.getPlayerState(first)).length).toBeGreaterThan(1)
    })

    it('Last year is the seventh', () => {
        expect(scenario('last-year').year).toBe(LAST_YEAR)
    })
})
