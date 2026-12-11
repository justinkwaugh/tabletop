import { Prng } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { MachineState } from '../definition/states.js'
import { Table } from '../testing/table.js'
import { WaterworkKind } from '../components/eras.js'
import { HEX_IDS } from '../components/map.js'
import { placementBlock, turnKingdomId } from './development.js'
import { forecastWith, invasionForecast, type InvasionForecast } from './invasion.js'
import { availableEra } from './technology.js'

// Plays bot games and, for every rainy season, checks the water that reached the sea against
// the forecast made just before the rain began.
function seasons(seed: number, steps: number) {
    const table = new Table(4, seed)
    const random = new Prng({ seed, invocations: 0 })
    const checked: { forecast: InvasionForecast; outflow: number }[] = []
    let forecast: InvasionForecast | undefined
    let raining = false
    for (let step = 0; step < steps && table.state.result === undefined; step++) {
        const state = table.hydrated
        if (state.rain === undefined) {
            // The rain follows the last state's turn; nothing in between changes the water.
            if (state.machineState === MachineState.StateTurn) forecast = invasionForecast(state)
            raining = false
        } else if (!raining && state.rain.outflow !== undefined && forecast) {
            checked.push({ forecast, outflow: state.rain.outflow })
            raining = true
        }
        table.playBot(random)
    }
    return checked
}

describe('the invasion forecast', () => {
    it('brackets the water each rainy season sends to the sea', { timeout: 20_000 }, () => {
        const checked = [3, 5].flatMap((seed) => seasons(seed, 1500))
        expect(checked.length).toBeGreaterThan(5)
        for (const { forecast, outflow } of checked) {
            expect(forecast.rough).toBeUndefined()
            expect(outflow).toBeGreaterThanOrEqual(forecast.least)
            expect(outflow).toBeLessThanOrEqual(forecast.most)
        }
        // Some seasons turn on the monarchs' choices.
        expect(checked.some(({ forecast }) => forecast.least < forecast.most)).toBe(true)
    })

    it('forecasts a waterwork before it is built, without changing the state', () => {
        const table = new Table(4, 3)
        const random = new Prng({ seed: 3, invocations: 0 })
        let tried = 0
        for (let step = 0; step < 800 && tried < 20; step++) {
            const state = table.hydrated
            if (state.machineState === MachineState.StateTurn) {
                const kingdomId = turnKingdomId(state)
                const site = HEX_IDS.find(
                    (hexId) =>
                        placementBlock(state, kingdomId, WaterworkKind.Reservoir, hexId) ===
                        undefined
                )
                if (site) {
                    const reservoir = {
                        hexId: site,
                        kingdomId,
                        kind: WaterworkKind.Reservoir,
                        era: availableEra(state)
                    }
                    const count = state.waterworks.length
                    const before = invasionForecast(state)
                    const after = forecastWith(state, reservoir)
                    expect(state.waterworks.length).toBe(count)
                    expect(after.least).toBeLessThanOrEqual(before.least)
                    state.waterworks.push(reservoir)
                    expect(invasionForecast(state)).toEqual(after)
                    tried += 1
                }
            }
            table.playBot(random)
        }
        expect(tried).toBeGreaterThan(5)
    })
})
