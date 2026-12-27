import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Hydratable, assert, assertExists } from '@tabletop/common'
import { BUILDINGS, BUILDING_TYPES, BuildingType, mayBuildAgain } from '../components/buildings.js'
import { GoodCounts } from '../components/goods.js'
import { Saint } from '../components/saints.js'
import { FIRST_CITY_SIZE, LATER_CITY_SIZE } from '../components/setup.js'

export type Square = Type.Static<typeof Square>
export const Square = Type.Object({
    cityId: Type.String(),
    x: Type.Integer(),
    y: Type.Integer()
})

// Buildings turn but are never flipped over (the designer).
export const QUARTER_TURNS = [0, 1, 2, 3] as const
export type QuarterTurn = (typeof QUARTER_TURNS)[number]

export type Placement = Type.Static<typeof Placement>
export const Placement = Type.Object({
    cityId: Type.String(),
    x: Type.Integer(),
    y: Type.Integer(),
    turn: Type.Enum(QUARTER_TURNS)
})

export type StorageSize = Type.Static<typeof StorageSize>
export const StorageSize = Type.Object({ width: Type.Integer(), height: Type.Integer() })

export type Building = Type.Static<typeof Building>
export const Building = Type.Evaluate(
    Type.Intersect([
        Placement,
        Type.Object({
            id: Type.String(),
            type: Type.Enum(BuildingType),
            manned: Type.Boolean(),
            house: Type.Optional(Type.Integer()),
            size: Type.Optional(StorageSize),
            saint: Type.Optional(Type.Enum(Saint))
        })
    ])
)

export type CityPlot = { id: string; size: number }

export type Estate = Type.Static<typeof Estate>
export const Estate = Type.Object({
    // In the order they were founded.
    cityIds: Type.Array(Type.String()),
    buildings: Type.Array(Building),
    graves: Type.Array(Square),
    goods: GoodCounts
})

const EstateValidator = Compile(Estate)

export function sameSquare(a: Square, b: Square): boolean {
    return a.cityId === b.cityId && a.x === b.x && a.y === b.y
}

function shapeOf(building: { type: BuildingType; size?: StorageSize }): readonly string[] {
    if (building.type === BuildingType.Storage) {
        const { size } = building
        assertExists(size, 'A storage has a size')
        return Array.from({ length: size.height }, () => 'X'.repeat(size.width))
    }
    const { shape } = BUILDINGS[building.type]
    assertExists(shape, `${building.type} has a shape`)
    return shape
}

export type Offset = { x: number; y: number }

// In the reading order of the unturned shape, so that a grave keeps its square when Santa Barbara
// turns the building.
export function buildingOffsets(
    building: { type: BuildingType; size?: StorageSize },
    turn: QuarterTurn
): Offset[] {
    const rows = shapeOf(building)
    const height = rows.length
    const width = rows[0]?.length ?? 0
    const place = (x: number, y: number): Offset => {
        switch (turn) {
            case 0:
                return { x, y }
            case 1:
                return { x: height - 1 - y, y: x }
            case 2:
                return { x: width - 1 - x, y: height - 1 - y }
            case 3:
                return { x: y, y: width - 1 - x }
        }
    }
    return rows.flatMap((row, y) =>
        [...row].flatMap((mark, x) => (mark === 'X' ? [place(x, y)] : []))
    )
}

export function footprint(
    building: { type: BuildingType; size?: StorageSize },
    turn: QuarterTurn
): { width: number; height: number } {
    const rows = shapeOf(building)
    const width = rows[0]?.length ?? 0
    return turn % 2 === 0 ? { width, height: rows.length } : { width: rows.length, height: width }
}

export function placedSquares(
    building: { type: BuildingType; size?: StorageSize },
    placement: Placement
): Square[] {
    return buildingOffsets(building, placement.turn).map(({ x, y }) => ({
        cityId: placement.cityId,
        x: placement.x + x,
        y: placement.y + y
    }))
}

export function buildingSquares(building: Building): Square[] {
    return placedSquares(building, building)
}

export function storageCapacity(size: StorageSize): number {
    return size.width * size.height
}

// The game's storage pieces are two squares long.
export function piecesIn(building: { type: BuildingType; size?: StorageSize }): number {
    return building.type === BuildingType.Storage && building.size
        ? storageCapacity(building.size) / 2
        : 1
}

export function copyEstate(estate: Estate): Estate {
    return {
        cityIds: [...estate.cityIds],
        buildings: estate.buildings.map((building) => ({
            ...building,
            ...(building.size ? { size: { ...building.size } } : {})
        })),
        graves: estate.graves.map((grave) => ({ ...grave })),
        goods: { ...estate.goods }
    }
}

export class HydratedEstate extends Hydratable<typeof Estate> implements Estate {
    declare cityIds: string[]
    declare buildings: Building[]
    declare graves: Square[]
    declare goods: GoodCounts

    constructor(data: Estate) {
        super(data, EstateValidator)
    }

    get cities(): CityPlot[] {
        return this.cityIds.map((id, index) => ({ id, size: citySize(index) }))
    }

    building(id: string): Building {
        const building = this.buildings.find((candidate) => candidate.id === id)
        assertExists(building, `No building ${id}`)
        return building
    }

    ofType(type: BuildingType): Building[] {
        return this.buildings.filter((building) => building.type === type)
    }

    get cathedral(): Building | undefined {
        return this.buildings.find((building) => building.type === BuildingType.Cathedral)
    }

    men(): number {
        return this.ofType(BuildingType.House).length
    }

    mannedCount(): number {
        return this.buildings.filter((building) => building.manned).length
    }

    dismissMen() {
        for (const building of this.buildings) building.manned = false
    }

    houseNumbers(): number[] {
        return this.ofType(BuildingType.House).map(({ house }) => {
            assertExists(house, 'A house has its number')
            return house
        })
    }

    contains(square: Square): boolean {
        const index = this.cityIds.indexOf(square.cityId)
        const size = citySize(index)
        return index >= 0 && square.x >= 0 && square.y >= 0 && square.x < size && square.y < size
    }

    allSquares(): Square[] {
        return this.cities.flatMap(({ id, size }) =>
            Array.from({ length: size * size }, (_unused, index) => ({
                cityId: id,
                x: index % size,
                y: Math.floor(index / size)
            }))
        )
    }

    buildingAt(square: Square): Building | undefined {
        return this.buildings.find((building) =>
            buildingSquares(building).some((covered) => sameSquare(covered, square))
        )
    }

    hasGrave(square: Square): boolean {
        return this.graves.some((grave) => sameSquare(grave, square))
    }

    emptySquares(): Square[] {
        const taken = new Set(
            [...this.graves, ...this.buildings.flatMap(buildingSquares)].map(squareKey)
        )
        return this.allSquares().filter((square) => !taken.has(squareKey(square)))
    }

    gravesOn(building: Building): number {
        return buildingSquares(building).filter((square) => this.hasGrave(square)).length
    }

    isSound(building: Building): boolean {
        return this.gravesOn(building) === 0
    }

    // A man on the University works every faculty beside it (the designer).
    works(type: BuildingType): boolean {
        return this.ofType(type).some((building) => this.isWorking(building))
    }

    isWorking(building: Building): boolean {
        if (!this.isSound(building)) return false
        const { takesMan, faculty } = BUILDINGS[building.type]
        if (!takesMan || building.manned) return true
        return faculty === true && this.isRunByUniversity(building)
    }

    private isRunByUniversity(faculty: Building): boolean {
        return this.ofType(BuildingType.University).some(
            (university) =>
                university.manned &&
                this.isSound(university) &&
                areAdjacent(buildingSquares(university), buildingSquares(faculty))
        )
    }

    saint(): Saint | undefined {
        const { cathedral } = this
        return cathedral && this.isSound(cathedral) ? cathedral.saint : undefined
    }

    hasGiftOf(saint: Saint): boolean {
        const patron = this.saint()
        return patron === saint || patron === Saint.Maria
    }

    storageRoom(): number {
        if (this.hasGiftOf(Saint.Christofori)) return Infinity
        return this.ofType(BuildingType.Storage)
            .filter((building) => this.isWorking(building))
            .reduce((sum, { size }) => sum + (size ? storageCapacity(size) : 0), 0)
    }

    placementProblem(
        building: { type: BuildingType; size?: StorageSize },
        placement: Placement
    ): string | undefined {
        const squares = placedSquares(building, placement)
        if (!squares.every((square) => this.contains(square))) {
            return 'It does not fit inside the city there'
        }
        const taken = new Set(this.buildings.flatMap(buildingSquares).map(squareKey))
        if (squares.some((square) => taken.has(squareKey(square)))) {
            return 'Another building stands there'
        }
        return squares.some((square) => this.hasGrave(square)) ? 'A grave is in the way' : undefined
    }

    hasBuilt(type: BuildingType): boolean {
        return this.buildings.some((building) => building.type === type)
    }

    mayStillBuild(type: BuildingType): boolean {
        return mayBuildAgain(type) || !this.hasBuilt(type)
    }

    newBuildingId(type: BuildingType, house?: number): string {
        if (house !== undefined) return `house-${house}`
        const numbers = this.ofType(type).map(({ id }) => Number(id.split('-')[1] ?? 0))
        return `${type}-${Math.max(0, ...numbers) + 1}`
    }

    gravesFit(): number {
        const onBuildings = this.buildings
            .filter(({ type }) => type !== BuildingType.House)
            .reduce(
                (sum, building) => sum + buildingSquares(building).length - this.gravesOn(building),
                0
            )
        return this.emptySquares().length + onBuildings
    }

    bury(squares: readonly Square[]) {
        for (const square of squares) {
            assert(this.contains(square), 'That square is outside your cities')
            assert(!this.hasGrave(square), 'There is a grave there already')
            this.graves.push({ cityId: square.cityId, x: square.x, y: square.y })
            const building = this.buildingAt(square)
            if (building) building.manned = false
        }
    }

    exhume(squares: readonly Square[]) {
        this.graves = this.graves.filter(
            (grave) => !squares.some((square) => sameSquare(square, grave))
        )
    }

    soundTypes(): BuildingType[] {
        return BUILDING_TYPES.filter((type) =>
            this.ofType(type).some((building) => this.isSound(building))
        )
    }
}

function citySize(index: number): number {
    return index === 0 ? FIRST_CITY_SIZE : LATER_CITY_SIZE
}

export function squareKey(square: Square): string {
    return `${square.cityId}:${square.x},${square.y}`
}

export function areAdjacent(a: readonly Square[], b: readonly Square[]): boolean {
    return a.some((one) =>
        b.some(
            (other) =>
                one.cityId === other.cityId &&
                Math.abs(one.x - other.x) + Math.abs(one.y - other.y) === 1
        )
    )
}
