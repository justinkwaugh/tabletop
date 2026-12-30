import { Dimension } from './dimensions.js'
import { Vehicle } from './vehicles.js'

export enum Zone {
    A = 'A',
    B = 'B',
    C = 'C',
    D = 'D'
}

export const ZONES = [Zone.A, Zone.B, Zone.C, Zone.D] as const

export const ZONE_NAMES: Record<Zone, string> = {
    [Zone.A]: 'Structure',
    [Zone.B]: 'Drive train',
    [Zone.C]: 'Factory options',
    [Zone.D]: 'Aftermarket'
}

export enum StationType {
    Chassis = 'chassis',
    Body = 'body',
    Radiator = 'radiator',
    Door = 'door',
    Bumper = 'bumper',
    Engine = 'engine',
    Gears = 'gears',
    FuelTank = 'fuelTank',
    SteeringWheel = 'steeringWheel',
    Brakes = 'brakes',
    Dashboard = 'dashboard',
    Paint = 'paint',
    Battery = 'battery',
    Tires = 'tires',
    Headlights = 'headlights',
    Windshield = 'windshield',
    Claxon = 'claxon',

    FamilyLine = 'familyLine',
    SportsLine = 'sportsLine',
    TruckLine = 'truckLine',

    SmallDealer = 'smallDealer',
    MediumDealer = 'mediumDealer',
    LargeDealer = 'largeDealer',

    Research = 'research',
    Planning = 'planning',
    Marketing = 'marketing'
}

export enum StationKind {
    Technology = 'technology',
    Mainline = 'mainline',
    Dealer = 'dealer',
    Department = 'department'
}

export type SpecSlot = { dimension: Dimension; level: number }

type StationBase = { width: number; height: number }
export type TechnologyStation = StationBase & {
    kind: StationKind.Technology
    zone: Zone
    slots: readonly SpecSlot[]
    perPlayer: number
}
export type MainlineStation = StationBase & { kind: StationKind.Mainline; vehicle: Vehicle }
export type DealerStation = StationBase & { kind: StationKind.Dealer }
export type DepartmentStation = StationBase & { kind: StationKind.Department }
export type Station = TechnologyStation | MainlineStation | DealerStation | DepartmentStation

const { Reliability, Speed, Design, Range, Safety } = Dimension

function technology(
    zone: Zone,
    width: number,
    height: number,
    perPlayer: number,
    slots: readonly [Dimension, number][]
): TechnologyStation {
    return {
        kind: StationKind.Technology,
        zone,
        width,
        height,
        perPlayer,
        slots: slots.map(([dimension, level]) => ({ dimension, level }))
    }
}

function mainline(vehicle: Vehicle, width: number, height: number): MainlineStation {
    return { kind: StationKind.Mainline, vehicle, width, height }
}

function dealer(width: number, height: number): DealerStation {
    return { kind: StationKind.Dealer, width, height }
}

function department(width: number, height: number): DepartmentStation {
    return { kind: StationKind.Department, width, height }
}

export const STATIONS: Record<StationType, Station> = {
    [StationType.Chassis]: technology(Zone.A, 3, 4, 1, [
        [Reliability, 2],
        [Reliability, 6]
    ]),
    [StationType.Body]: technology(Zone.A, 3, 3, 1, [
        [Reliability, 3],
        [Design, 5]
    ]),
    [StationType.Radiator]: technology(Zone.A, 2, 3, 2, [
        [Range, 2],
        [Range, 5]
    ]),
    [StationType.Door]: technology(Zone.A, 2, 2, 2, [[Design, 2]]),
    [StationType.Bumper]: technology(Zone.A, 4, 1, 2, [
        [Reliability, 4],
        [Safety, 4]
    ]),
    [StationType.Engine]: technology(Zone.B, 4, 4, 1, [
        [Speed, 1],
        [Range, 1],
        [Reliability, 5]
    ]),
    [StationType.Gears]: technology(Zone.B, 3, 4, 1, [
        [Speed, 3],
        [Range, 6]
    ]),
    [StationType.FuelTank]: technology(Zone.B, 4, 2, 1, [
        [Range, 4],
        [Speed, 5]
    ]),
    [StationType.SteeringWheel]: technology(Zone.B, 3, 3, 1, [
        [Safety, 3],
        [Design, 6]
    ]),
    [StationType.Brakes]: technology(Zone.B, 2, 2, 2, [[Safety, 1]]),
    [StationType.Dashboard]: technology(Zone.C, 4, 2, 1, [
        [Design, 4],
        [Speed, 6]
    ]),
    [StationType.Paint]: technology(Zone.C, 2, 3, 2, [[Design, 1]]),
    [StationType.Battery]: technology(Zone.C, 2, 2, 2, [[Reliability, 1]]),
    [StationType.Tires]: technology(Zone.D, 3, 3, 1, [
        [Range, 3],
        [Speed, 4],
        [Safety, 6]
    ]),
    [StationType.Headlights]: technology(Zone.D, 2, 3, 1, [
        [Design, 3],
        [Safety, 5]
    ]),
    [StationType.Windshield]: technology(Zone.D, 4, 2, 2, [[Safety, 2]]),
    [StationType.Claxon]: technology(Zone.D, 2, 2, 2, [[Speed, 2]]),

    [StationType.FamilyLine]: mainline(Vehicle.Family, 4, 3),
    [StationType.SportsLine]: mainline(Vehicle.Sports, 5, 3),
    [StationType.TruckLine]: mainline(Vehicle.Truck, 6, 3),

    [StationType.SmallDealer]: dealer(4, 3),
    [StationType.MediumDealer]: dealer(4, 4),
    [StationType.LargeDealer]: dealer(5, 4),

    [StationType.Research]: department(3, 3),
    [StationType.Planning]: department(2, 3),
    [StationType.Marketing]: department(4, 3)
}

export const TECHNOLOGIES = [
    StationType.Chassis,
    StationType.Body,
    StationType.Radiator,
    StationType.Door,
    StationType.Bumper,
    StationType.Engine,
    StationType.Gears,
    StationType.FuelTank,
    StationType.SteeringWheel,
    StationType.Brakes,
    StationType.Dashboard,
    StationType.Paint,
    StationType.Battery,
    StationType.Tires,
    StationType.Headlights,
    StationType.Windshield,
    StationType.Claxon
] as const

export const MAINLINES = [
    StationType.FamilyLine,
    StationType.SportsLine,
    StationType.TruckLine
] as const

export const DEALERS = [
    StationType.SmallDealer,
    StationType.MediumDealer,
    StationType.LargeDealer
] as const

export const DEPARTMENTS = [
    StationType.Research,
    StationType.Planning,
    StationType.Marketing
] as const

export const STATION_NAMES: Record<StationType, string> = {
    [StationType.Chassis]: 'Chassis',
    [StationType.Body]: 'Body',
    [StationType.Radiator]: 'Radiator',
    [StationType.Door]: 'Door',
    [StationType.Bumper]: 'Bumper',
    [StationType.Engine]: 'Engine',
    [StationType.Gears]: 'Gears',
    [StationType.FuelTank]: 'Fuel tank',
    [StationType.SteeringWheel]: 'Steering wheel',
    [StationType.Brakes]: 'Brakes',
    [StationType.Dashboard]: 'Dashboard',
    [StationType.Paint]: 'Paint',
    [StationType.Battery]: 'Battery',
    [StationType.Tires]: 'Tires',
    [StationType.Headlights]: 'Headlights',
    [StationType.Windshield]: 'Windshield',
    [StationType.Claxon]: 'Claxon',
    [StationType.FamilyLine]: 'Car mainline',
    [StationType.SportsLine]: 'Sports car mainline',
    [StationType.TruckLine]: 'Truck mainline',
    [StationType.SmallDealer]: 'Small dealership',
    [StationType.MediumDealer]: 'Medium dealership',
    [StationType.LargeDealer]: 'Large dealership',
    [StationType.Research]: 'Research department',
    [StationType.Planning]: 'Planning department',
    [StationType.Marketing]: 'Marketing department'
}

const RESEARCH_PER_PLAYER = 5
const PLANNING_PER_PLAYER = 6
const MAINLINES_PER_PLAYER = 2
const MARKETING_PER_BRAND = 4

export function kindOf(type: StationType): StationKind {
    return STATIONS[type].kind
}

/** What one player may have of a station that comes in their own color. */
export function ownSupply(type: StationType): number | undefined {
    if (kindOf(type) === StationKind.Dealer) return 1
    return type === StationType.Marketing ? MARKETING_PER_BRAND : undefined
}

// A technology of which each player color brings one has one more in the box (the designer).
export function sharedSupply(type: StationType, playerCount: number): number | undefined {
    const station = STATIONS[type]
    if (station.kind === StationKind.Technology) {
        const spare = station.perPlayer === 1 ? 1 : 0
        return station.perPlayer * playerCount + spare
    }
    if (station.kind === StationKind.Mainline) return MAINLINES_PER_PLAYER * playerCount
    if (type === StationType.Research) return RESEARCH_PER_PLAYER * playerCount
    if (type === StationType.Planning) return PLANNING_PER_PLAYER * playerCount
    return undefined
}
