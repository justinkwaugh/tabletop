import { describe, expect, it } from 'vitest'
import { CHICAGO, HexKind, MAP_HEXES } from '../components/map.js'
import { RailroadId } from '../components/railroads.js'
import { WabashRuntime } from '../definition/runtime.js'
import { openedTable } from '../testing/table.js'
import { generalDividendPerShare } from './economy.js'
import { WabashGameStateValidator } from './gameState.js'
import { hexIncome, railroadIncome } from './network.js'

describe('the rulings without a home of their own', () => {
    it('put no cap on a railroad’s income (rulings: income has no cap)', () => {
        const table = openedTable()
        const cities = MAP_HEXES.filter((hex) => hex.kind === HexKind.City).map((hex) => hex.id)
        table.edit((state) => {
            state.railroad(RailroadId.PA).track.push(...cities, CHICAGO)
            state.developed = cities.slice(0, 17)
        })
        const state = table.hydrated
        const income = railroadIncome(state, RailroadId.PA)
        const printed = [...cities, CHICAGO].reduce(
            (sum, hexId) => sum + hexIncome(state, hexId),
            7
        )
        expect(income).toBe(printed)
        expect(income).toBeGreaterThan(50)
        expect(generalDividendPerShare(state, RailroadId.PA)).toBe(income)
        expect(WabashGameStateValidator.Check(table.state)).toBe(true)
    })

    it('show every player’s cash to everyone (rulings: cash is public)', () => {
        const table = openedTable()
        const projector = WabashRuntime.visibility.state
        const viewers = [
            { kind: 'spectator' as const },
            ...table.state.players.map((player) => ({
                kind: 'player' as const,
                playerId: player.playerId
            }))
        ]
        for (const viewer of viewers) {
            const seen = projector.project(table.state, viewer)
            expect(seen.players).toEqual(table.state.players)
            expect(seen.railroads).toEqual(table.state.railroads)
        }
    })
})
