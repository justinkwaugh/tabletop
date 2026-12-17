import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AxialCoordinates } from '@tabletop/common'
import {
    BirdColor,
    HydratedVoloGameState,
    MachineState,
    POINTS,
    VoloGameStateValidator,
    type Flight,
    type VoloGameState
} from '@tabletop/volo'
import { boardNotation } from '$lib/board/coordinates.js'
import { flightMark, sameLine } from '$lib/board/flights.js'

// Built from this file's path: the client build Vitest runs turns new URL(..., import.meta.url)
// into an asset lookup.
const FOLDER = join(dirname(fileURLToPath(import.meta.url)), '../../scenarios')

const files = readdirSync(FOLDER).filter((name) => name.endsWith('.json'))

describe('the scenarios the harness offers', () => {
    it.each(files)(
        '%s is a position to start from, written by scripts/build-scenarios.mjs',
        (name) => {
            const { game, state, actions } = JSON.parse(readFileSync(join(FOLDER, name), 'utf8'))
            expect(VoloGameStateValidator.Check(state)).toBe(true)
            expect(game.id).toBe(`scenario-${name.replace(/\.json$/, '')}`)
            expect(state.gameId).toBe(game.id)
            expect(actions).toEqual([])
            expect(state.machineState).toBe(MachineState.TakingTurn)
            expect(state.activePlayerIds).toEqual(['player-1'])
        }
    )
})

const NOTATION = boardNotation(POINTS)
const named = (...names: string[]) =>
    names.map((name) => {
        const coords = POINTS.find((point) => NOTATION.name(point) === name)
        if (coords === undefined) throw Error(`No point ${name}`)
        return coords
    })

function board(name: string) {
    const { state }: { state: VoloGameState } = JSON.parse(
        readFileSync(join(FOLDER, `${name}.json`), 'utf8')
    )
    return new HydratedVoloGameState(state).board
}

function yellowFlightsOf(name: string, line: AxialCoordinates[]): Flight[] {
    return [...board(name).flightsOf(BirdColor.Yellow)].filter((flight) =>
        sameLine(flight.line, line)
    )
}

const flockSizes = (birds: ReturnType<typeof board>) =>
    birds.flocks(BirdColor.Yellow).map((flock) => flock.length)

describe('what each scenario claims', () => {
    it("Line of three: the rules' line of three has 5 flights", () => {
        expect(yellowFlightsOf('line-of-three', named('J6', 'K6', 'L6'))).toHaveLength(5)
    })

    it('Rearranging: two birds of the flock of four fly in file to join the bird beyond', () => {
        const flights = yellowFlightsOf('rearranging', named('F9', 'G8'))
        expect(flights).toHaveLength(1)
        const sky = board('rearranging')
        expect(flockSizes(sky).toSorted()).toEqual([1, 1, 1, 4])
        sky.fly(flights[0])
        expect(flockSizes(sky).toSorted()).toEqual([1, 1, 5])
    })

    it('Cutting off: D10 flying to E11 leaves blue in two regions', () => {
        const [flight] = yellowFlightsOf('cutting-off', named('D10')).filter(
            (candidate) => NOTATION.name(flightMark(candidate)) === 'E11'
        )
        const sky = board('cutting-off')
        expect(sky.regionsOf(BirdColor.Blue)).toHaveLength(1)
        sky.fly(flight)
        expect(sky.regionsOf(BirdColor.Blue)).toHaveLength(2)
    })
})
