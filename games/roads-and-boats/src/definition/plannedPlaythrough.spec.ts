import { Prng } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { BuildingType } from '../components/buildings.js'
import { TransporterKind } from '../components/transporters.js'
import { Phase } from '../model/phases.js'
import { Planners } from '../testing/planners.js'
import { Position } from '../testing/position.js'
import { SEATS, Table } from '../testing/table.js'
import { ActionType } from './actions.js'

describe('players who plan ahead', () => {
    // With these seeds somebody is asked about their bricks at every table.
    it.each([
        [3, 7],
        [4, 3],
        [5, 4]
    ])(
        '%i of them get through their turns',
        (count, seed) => {
            const planners = new Planners(
                new Table(count, 100 + seed, { map: 'random-medium' }),
                new Prng({ seed, invocations: 0 })
            )
            planners.playUntil(9)
            expect(planners.table.state.turn).toBe(9)
            expect(planners.played).toContain(ActionType.BuyBrick)
            expect(planners.handedBack).toBeGreaterThan(0)
            expect(planners.askedAtWonder).toBeGreaterThan(0)
        },
        60000
    )

    // With this seed goods and a transporter are both made as planned.
    it('get through turns at the factories they share', () => {
        const rows: [[number, string], [number, string]] = [
            [0, 'p w p r'],
            [0, 'w p r p']
        ]
        const position = new Position({ rows, phase: Phase.Production }, 3)
        const [sawmill, wagons] = ['0,0/0', '2,0/0']
        for (const playerId of SEATS.slice(0, 3)) {
            position.transporter(playerId, TransporterKind.Donkey, sawmill)
            position.transporter(playerId, TransporterKind.Donkey, wagons)
        }
        position.building(BuildingType.Sawmill, sawmill)
        position.building(BuildingType.WagonFactory, wagons)
        position.drop(sawmill, { trunks: 6, goose: 4, paper: 2 }).drop(wagons, { boards: 6 })
        const planners = new Planners(position.table, new Prng({ seed: 27, invocations: 0 }))
        planners.playUntil(5)
        expect(planners.played).toContain(ActionType.Produce)
        expect(planners.played).toContain(ActionType.MakeTransporter)
    })
})
