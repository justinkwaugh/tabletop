import { describe, expect, it } from 'vitest'
import { Check } from 'typebox/value'
import { Dimension } from '../components/dimensions.js'
import { StationType, Zone } from '../components/stations.js'
import { Table } from '../testing/table.js'
import {
    ABOVE,
    BRAKES,
    FIRST_LINE,
    arrow,
    at,
    factoryOf,
    orderOf,
    specs,
    station
} from '../testing/position.js'
import { BuildFault, buildProblems, expansionProblem, stationProblems } from './building.js'
import { brochuresOf } from './dealers.js'
import { FactoryLayout, bayOf, clearCells, FloorKind, mainlineZones } from './factory.js'
import type { HydratedHorselessGameState } from './gameState.js'
import { ROTATIONS, Side } from './geometry.js'
import { BuildOrder } from './order.js'

function workshop(change: (state: HydratedHorselessGameState) => void = () => {}) {
    const { hydrated: state } = new Table(3)
    state.year = 1
    const player = state.getPlayerState('ann')
    for (const dimension of Object.values(Dimension)) player.research[dimension] = 6
    change(state)
    return { state, player }
}

function faultsOf(order: BuildOrder, factory = orderOf([])): BuildFault[] {
    const { state, player } = workshop()
    player.factory = factoryOf(factory)
    return stationProblems(state, player, order).map(({ fault }) => fault)
}

describe('placing stations', () => {
    it('accepts a mainline with a dealership and a technology with its indicator', () => {
        expect(faultsOf(orderOf([...FIRST_LINE, ...BRAKES.stations], BRAKES.indicators))).toEqual(
            []
        )
    })

    it('checks the build as a whole, so a mainline needs a dealership only at the end', () => {
        const [line, dealer] = FIRST_LINE
        expect(faultsOf(orderOf([line]))).toEqual([BuildFault.MainlineAlone])
        expect(faultsOf(orderOf([dealer]))).toEqual([BuildFault.DealerAlone])
    })

    it('keeps stations on black squares, off the bay and off each other', () => {
        const research = (x: number, y: number) =>
            orderOf([station('1-1', StationType.Research, x, y)])
        expect(faultsOf(research(5, 9))).toEqual([])
        expect(faultsOf(research(3, 9))).toContain(BuildFault.OffFloor)
        expect(faultsOf(research(5, 10))).toContain(BuildFault.OffFloor)
        expect(
            faultsOf(
                orderOf([
                    station('1-1', StationType.Research, 5, 9),
                    station('1-2', StationType.Planning, 6, 8)
                ])
            )
        ).toContain(BuildFault.Overlap)
    })

    it('wants a path of tiles to a loading bay, corners not counting', () => {
        const cornerOnly = orderOf([station('1-1', StationType.Research, 5, 4)])
        expect(faultsOf(cornerOnly)).toEqual([BuildFault.Unreachable])
        const chained = orderOf([
            station('1-1', StationType.Research, 2, 4),
            station('1-2', StationType.Planning, 5, 4)
        ])
        expect(faultsOf(chained)).toEqual([])
    })

    it('puts marketing beside a dealership itself, not beside other marketing', () => {
        const line = orderOf(FIRST_LINE)
        const beside = station('2-1', StationType.Marketing, 1, 4)
        expect(faultsOf(orderOf([{ ...beside, id: '1-3' }]), line)).toEqual([])
        const chained = [{ ...beside, id: '1-3' }, station('1-4', StationType.Marketing, 0, 1)]
        expect(faultsOf(orderOf(chained), line)).toEqual([BuildFault.MarketingAlone])
    })

    it('limits each player to one of each dealership and four marketing departments', () => {
        const line = orderOf(FIRST_LINE)
        const second = station('1-3', StationType.SmallDealer, 9, 8, 1)
        expect(faultsOf(orderOf([second]), line)).toEqual([BuildFault.SoldOut])
    })
})

describe('manufacturing zones', () => {
    it('needs a mainline side of the same hatching', () => {
        const wrongSide = orderOf(
            [station('1-3', StationType.Paint, 9, 8)],
            [arrow('1-3', Dimension.Design, 9, 11)]
        )
        expect(faultsOf(wrongSide, orderOf(FIRST_LINE))).toEqual([BuildFault.ZoneWithoutMainline])
    })

    it('runs on through stations and indicators, however far from the mainline', () => {
        const chain = orderOf(
            [
                station('1-3', StationType.Brakes, 9, 7),
                station('1-4', StationType.SteeringWheel, 9, 4)
            ],
            [arrow('1-3', Dimension.Safety, 9, 9), arrow('1-4', Dimension.Safety, 9, 3)]
        )
        expect(faultsOf(chain, orderOf(FIRST_LINE))).toEqual([])
        const layout = new FactoryLayout(
            factoryOf(orderOf([...FIRST_LINE, ...chain.stations], chain.indicators))
        )
        expect(layout.mainlineSpecs('1-1')).toEqual(specs({ safety: 2 }))
    })

    it('holds each technology once, also when a new piece joins two zones', () => {
        const apart = orderOf(
            [...FIRST_LINE, station('1-3', StationType.Brakes, 9, 8)],
            [arrow('1-3', Dimension.Safety, 9, 10)]
        )
        const twin = orderOf(
            [station('1-4', StationType.Brakes, 9, 6)],
            [arrow('1-4', Dimension.Safety, 9, 5)]
        )
        expect(faultsOf(twin, apart)).toEqual([BuildFault.Duplicate])
    })

    it('makes one zone of mainlines that touch with the same side', () => {
        // Turned upside down the second line has its A side on top, against the A side of the first.
        const lines = factoryOf(
            orderOf([
                station('1-1', StationType.FamilyLine, 5, 5),
                station('1-2', StationType.FamilyLine, 5, 8, 2)
            ])
        )
        const joined = new FactoryLayout(lines).zones.filter(
            ({ mainlineIds }) => mainlineIds.length === 2
        )
        expect(joined.map(({ zone }) => zone)).toEqual([Zone.A])
    })

    it('does not connect through departments, dealerships or another side', () => {
        const layout = new FactoryLayout(
            factoryOf(
                orderOf(
                    [
                        ...FIRST_LINE,
                        station('1-3', StationType.Battery, 3, 5),
                        station('1-4', StationType.Paint, 1, 4)
                    ],
                    [
                        arrow('1-3', Dimension.Reliability, 3, 4),
                        arrow('1-4', Dimension.Design, 1, 3)
                    ]
                )
            )
        )
        expect(layout.mainlineSpecs('1-1')).toEqual(specs({}))
    })

    it('turns and mirrors the sides of a mainline', () => {
        expect(mainlineZones(at(0, 0))).toEqual({ top: 'D', right: 'B', bottom: 'A', left: 'C' })
        expect(mainlineZones(at(0, 0, 1))).toEqual({ top: 'C', right: 'D', bottom: 'B', left: 'A' })
        expect(mainlineZones(at(0, 0, 0, true))).toEqual({
            top: 'D',
            right: 'C',
            bottom: 'A',
            left: 'B'
        })
    })
})

describe('spec indicators', () => {
    const line = orderOf(FIRST_LINE)
    const brakes = station('1-3', StationType.Brakes, 9, 8)

    it('must point at the station they lie beside', () => {
        expect(faultsOf(orderOf([brakes]), line)).toEqual([BuildFault.NoIndicator])
        const corner = orderOf([brakes], [arrow('1-3', Dimension.Safety, 11, 10)])
        expect(faultsOf(corner, line)).toContain(BuildFault.IndicatorAstray)
    })

    it('allows one for each researched spot of the station and no more', () => {
        const two = orderOf(
            [brakes],
            [arrow('1-3', Dimension.Safety, 9, 10), arrow('1-3', Dimension.Safety, 10, 10)]
        )
        expect(faultsOf(two, line)).toEqual([BuildFault.NoAccess])
        const wrong = orderOf([brakes], [arrow('1-3', Dimension.Speed, 9, 10)])
        expect(faultsOf(wrong, line)).toEqual([BuildFault.NoAccess])
    })

    it('needs access to both levels at once for the second of the same color', () => {
        const chassis = station('1-3', StationType.Chassis, 6, 4)
        const placed = orderOf(
            [
                station('1-1', StationType.FamilyLine, 5, 8, 2),
                station('1-2', StationType.SmallDealer, 9, 8, 1),
                { ...chassis, y: 4 }
            ],
            [arrow('1-3', Dimension.Reliability, 5, 7)]
        )
        const second = orderOf([], [arrow('1-3', Dimension.Reliability, 9, 7)])
        const faults = (level: number) => {
            const { state, player } = workshop()
            player.factory = factoryOf(placed)
            player.research[Dimension.Reliability] = level
            return stationProblems(state, player, second).map(({ fault }) => fault)
        }
        expect(faults(2)).toEqual([BuildFault.NoAccess])
        expect(faults(5)).toEqual([BuildFault.NoAccess])
        expect(faults(6)).toEqual([])
    })
})

describe('access through patents', () => {
    const wants = orderOf(BRAKES.stations, BRAKES.indicators)

    function mayBuild(rank: number, researchers: string[]): boolean {
        const { state, player } = workshop((game) => {
            for (const each of game.players) {
                each.research[Dimension.Safety] = researchers.includes(each.playerId) ? 1 : 0
            }
            const others = ['ben', 'cleo']
            game.turnManager.turnOrder = [...others.slice(0, rank), 'ann', ...others.slice(rank)]
        })
        player.factory = factoryOf(orderOf(FIRST_LINE))
        return stationProblems(state, player, wants).length === 0
    }

    it('needs as many other players as the place in engineering order', () => {
        expect(mayBuild(0, ['ben'])).toBe(true)
        expect(mayBuild(1, ['ben'])).toBe(false)
        expect(mayBuild(1, ['ben', 'cleo'])).toBe(true)
        expect(mayBuild(2, ['ben', 'cleo'])).toBe(false)
        expect(mayBuild(2, ['ann'])).toBe(true)
        expect(mayBuild(0, [])).toBe(false)
    })
})

describe('dealerships', () => {
    it('takes the lowest of each spec over its mainlines and adds their capacity', () => {
        const { state, player } = workshop()
        player.assembly = 2
        // The truck line touches the dealership from above; only the car line has brakes.
        player.factory = factoryOf(
            orderOf(
                [
                    ...FIRST_LINE,
                    ...BRAKES.stations,
                    station('1-4', StationType.TruckLine, 3, 2),
                    station('1-5', StationType.Battery, 9, 2),
                    station('1-6', StationType.Research, 2, 5)
                ],
                BRAKES.indicators
            )
        )
        const [brochure] = brochuresOf(state, player)
        expect(brochure.specs).toEqual(specs({}))
        expect(brochure.makes).toEqual({ family: 2, sports: 0, truck: 2 })
        expect(brochure.window).toBe('small')
        state.introductory = true
        expect(brochuresOf(state, player)[0].makes).toEqual({ family: 4, sports: 0, truck: 0 })
    })

    it('widens its window with each marketing department beside it', () => {
        const { state, player } = workshop()
        const marketing = [
            station('1-3', StationType.Marketing, 1, 4),
            station('1-4', StationType.Marketing, 5, 2),
            station('1-5', StationType.Marketing, 9, 4, 1)
        ]
        const windows = [0, 1, 2, 3].map((count) => {
            player.factory = factoryOf(orderOf([...FIRST_LINE, ...marketing.slice(0, count)]))
            return brochuresOf(state, player)[0].window
        })
        expect(windows).toEqual(['small', 'medium', 'large', 'large'])
    })
})

describe('floor expansions', () => {
    const factory = factoryOf(orderOf([]))

    it('must touch the factory and may not cover it', () => {
        expect(expansionProblem(factory, ABOVE)).toBeUndefined()
        expect(expansionProblem(factory, at(0, -7))).toBe(BuildFault.ExpansionMisplaced)
        expect(expansionProblem(factory, at(12, 12))).toBe(BuildFault.ExpansionMisplaced)
        expect(expansionProblem(factory, at(4, -5))).toBe(BuildFault.ExpansionMisplaced)
    })

    it('keeps the front of every loading bay clear, but not its sides', () => {
        const [front] = clearCells(factory.floors[0])
        expect(front).toEqual({ x: -1, y: 7 })
        expect(expansionProblem(factory, at(-8, 6))).toBe(BuildFault.ExpansionMisplaced)
        expect(expansionProblem(factory, at(-8, 1, 0, true))).toBeUndefined()
        expect(expansionProblem(factory, at(0, 12))).toBeUndefined()
    })

    it('keeps its own loading bay clear too', () => {
        expect(expansionProblem(factory, at(-8, 1))).toBe(BuildFault.ExpansionMisplaced)
        // A step higher the bay opens past the corner of the main floor.
        expect(expansionProblem(factory, at(-8, -2))).toBeUndefined()
    })

    it('keeps the bay in a corner that opens over a short side', () => {
        const bays = ROTATIONS.map((rotation) => {
            const floor = { kind: FloorKind.Expansion, ...at(0, 0, rotation) }
            return { bay: bayOf(floor), front: clearCells(floor)[0] }
        })
        expect(bays).toEqual([
            { bay: { x: 6, y: 0, width: 2, height: 2 }, front: { x: 8, y: 0 } },
            { bay: { x: 4, y: 6, width: 2, height: 2 }, front: { x: 4, y: 8 } },
            { bay: { x: 0, y: 4, width: 2, height: 2 }, front: { x: -1, y: 4 } },
            { bay: { x: 0, y: 0, width: 2, height: 2 }, front: { x: 0, y: -1 } }
        ])
        expect(Object.values(Side)).toHaveLength(4)
    })

    it('comes with every build until none is left, after the stations are placed', () => {
        const { state, player } = workshop()
        const faults = (year: number, order: BuildOrder) => {
            state.year = year
            return buildProblems(state, player, order).map(({ fault }) => fault)
        }
        expect(faults(1, orderOf([]))).toEqual([BuildFault.ExpansionMissing])
        expect(faults(6, orderOf([], [], ABOVE))).toEqual([])
        expect(faults(7, orderOf([], [], ABOVE))).toEqual([BuildFault.NoExpansionLeft])
        expect(faults(7, orderOf([]))).toEqual([])
        const onNewFloor = orderOf([station('1-1', StationType.Research, 1, -3)], [], ABOVE)
        expect(faults(1, onNewFloor)).toContain(BuildFault.OffFloor)
    })
})

it('takes no order with more pieces than a factory could ever hold', () => {
    const many = (count: number) =>
        orderOf(
            Array.from({ length: count }, (_unused, index) =>
                station(`1-${index + 1}`, StationType.Brakes, 0, 0)
            )
        )
    expect(Check(BuildOrder, many(120))).toBe(true)
    expect(Check(BuildOrder, many(121))).toBe(false)
})
