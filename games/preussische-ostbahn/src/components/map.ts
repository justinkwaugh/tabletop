import { assertExists, type AxialCoordinates } from '@tabletop/common'
import type { RailroadDefinition, RailroadId } from './railroads.js'

export enum MapId {
    PreussischeOstbahn = 'PreussischeOstbahn',
    FranceRails = 'FranceRails',
    SpainRails = 'SpainRails'
}

export enum Terrain {
    Plains = 'Plains',
    Hills = 'Hills',
    Mountains = 'Mountains'
}

export const TERRAIN_COST: Record<Terrain, number> = {
    [Terrain.Plains]: 2,
    [Terrain.Hills]: 3,
    [Terrain.Mountains]: 4
}

export enum SpaceKind {
    Rural = 'Rural',
    Approach = 'Approach',
    City = 'City'
}

export type City = {
    name: string
    value: number
}

export type MapSpace = {
    id: string
    kind: SpaceKind
    terrain: Terrain
    hexes: readonly AxialCoordinates[]
    city?: City
}

export type MapDefinition = {
    id: MapId
    name: string
    // One string per printed row. A token is the doubled column, a terrain letter (p plains,
    // h hills, m mountains, a approach, b a hex of the urban zone) and, for a city, `=` and its id.
    rows: readonly string[]
    cities: Readonly<Record<string, City>>
    // The city whose approach spaces a railroad may build only one of.
    approachCityId?: string
    // The city spread over every `b` hex.
    urbanZoneId?: string
    // Pairs of spaces whose shared hexside track may not cross.
    impassable: readonly (readonly [string, string])[]
    // In the order of the opening auctions.
    railroads: readonly RailroadDefinition[]
    ruralCapacity: number
    cityCapacity: number
    // Where a railroad without a home may start.
    startCityIds: readonly string[]
}

export function printedHex(row: number, col: number): AxialCoordinates {
    return { q: (col - row) / 2, r: row }
}

export function hexKey(coords: AxialCoordinates): string {
    return `${coords.q},${coords.r}`
}

const TERRAIN_LETTERS: Record<string, Terrain> = {
    p: Terrain.Plains,
    h: Terrain.Hills,
    m: Terrain.Mountains,
    a: Terrain.Plains,
    b: Terrain.Plains
}

const NEIGHBOR_OFFSETS: readonly AxialCoordinates[] = [
    { q: 1, r: 0 },
    { q: -1, r: 0 },
    { q: 0, r: 1 },
    { q: 0, r: -1 },
    { q: 1, r: -1 },
    { q: -1, r: 1 }
]

export class OstbahnMap {
    readonly spaces: readonly MapSpace[]
    private readonly spacesById: ReadonlyMap<string, MapSpace>
    private readonly spaceIdByHex: ReadonlyMap<string, string>
    private readonly neighborsById: ReadonlyMap<string, readonly string[]>

    constructor(readonly definition: MapDefinition) {
        this.spaces = this.readSpaces()
        this.spacesById = new Map(this.spaces.map((space) => [space.id, space]))
        this.spaceIdByHex = new Map(
            this.spaces.flatMap((space) => space.hexes.map((coords) => [hexKey(coords), space.id]))
        )
        this.neighborsById = new Map(
            this.spaces.map((space) => [space.id, this.findNeighbors(space)])
        )
    }

    get id(): MapId {
        return this.definition.id
    }

    get name(): string {
        return this.definition.name
    }

    get railroads(): readonly RailroadDefinition[] {
        return this.definition.railroads
    }

    get railroadIds(): readonly RailroadId[] {
        return this.definition.railroads.map((railroad) => railroad.id)
    }

    get approachCityId(): string | undefined {
        return this.definition.approachCityId
    }

    get urbanZoneId(): string | undefined {
        return this.definition.urbanZoneId
    }

    get impassable(): readonly (readonly [string, string])[] {
        return this.definition.impassable
    }

    get startCityIds(): readonly string[] {
        return this.definition.startCityIds
    }

    space(spaceId: string): MapSpace {
        const space = this.spacesById.get(spaceId)
        assertExists(space, `${spaceId} is not on the ${this.name} map`)
        return space
    }

    isSpace(spaceId: string): boolean {
        return this.spacesById.has(spaceId)
    }

    spaceIdAt(coords: AxialCoordinates): string | undefined {
        return this.spaceIdByHex.get(hexKey(coords))
    }

    neighbors(spaceId: string): readonly string[] {
        const neighbors = this.neighborsById.get(spaceId)
        assertExists(neighbors, `${spaceId} is not on the ${this.name} map`)
        return neighbors
    }

    cityValue(spaceId: string): number {
        return this.space(spaceId).city?.value ?? 0
    }

    isCity(spaceId: string): boolean {
        return this.space(spaceId).kind === SpaceKind.City
    }

    capacity(spaceId: string): number {
        return this.isCity(spaceId) ? this.definition.cityCapacity : this.definition.ruralCapacity
    }

    private readSpaces(): MapSpace[] {
        const { rows, cities, urbanZoneId } = this.definition
        const spaces: MapSpace[] = []
        const urbanHexes: AxialCoordinates[] = []
        rows.forEach((line, row) => {
            for (const token of line.split(' ')) {
                const match = /^(\d+)([phmab])(?:=(\w+))?$/.exec(token)
                assertExists(match, `Unreadable map token ${token}`)
                const [, col, letter, cityId] = match
                const coords = printedHex(row, Number(col))
                if (letter === 'b') {
                    urbanHexes.push(coords)
                    continue
                }
                const terrain = TERRAIN_LETTERS[letter]
                if (cityId) {
                    const city = cities[cityId]
                    assertExists(city, `Unknown city ${cityId}`)
                    spaces.push({
                        id: cityId,
                        kind: SpaceKind.City,
                        terrain,
                        hexes: [coords],
                        city
                    })
                } else {
                    spaces.push({
                        id: `r${row}c${col}`,
                        kind: letter === 'a' ? SpaceKind.Approach : SpaceKind.Rural,
                        terrain,
                        hexes: [coords]
                    })
                }
            }
        })
        if (urbanZoneId) {
            const city = cities[urbanZoneId]
            assertExists(city, `Unknown city ${urbanZoneId}`)
            spaces.push({
                id: urbanZoneId,
                kind: SpaceKind.City,
                terrain: Terrain.Plains,
                hexes: urbanHexes,
                city
            })
        }
        return spaces
    }

    private findNeighbors(space: MapSpace): string[] {
        const blocked = new Set(
            this.definition.impassable.flatMap(([a, b]) =>
                a === space.id ? [b] : b === space.id ? [a] : []
            )
        )
        const ids = new Set<string>()
        for (const coords of space.hexes) {
            for (const offset of NEIGHBOR_OFFSETS) {
                const neighbor = this.spaceIdByHex.get(
                    hexKey({ q: coords.q + offset.q, r: coords.r + offset.r })
                )
                if (neighbor !== undefined && neighbor !== space.id && !blocked.has(neighbor)) {
                    ids.add(neighbor)
                }
            }
        }
        return [...ids]
    }
}
