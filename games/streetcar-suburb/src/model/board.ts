import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { assertExists, Hydratable } from '@tabletop/common'
import { CELL_COUNT, Cell, TOWN, type CornerId } from './geometry.js'

// The four colours of houses and building cubes, as the designer's print-and-play set has them.
export enum HouseColor {
    Blue = 'blue',
    Yellow = 'yellow',
    Black = 'black',
    White = 'white'
}
export const HOUSE_COLORS: readonly HouseColor[] = [
    HouseColor.Blue,
    HouseColor.Yellow,
    HouseColor.Black,
    HouseColor.White
]
export const HOUSES_PER_COLOR = 13

// Houses 0–12 are blue, 13–25 yellow, 26–38 black and 39–51 white.
export type HouseId = Type.Static<typeof HouseId>
export const HouseId = Type.Integer({ minimum: 0, maximum: CELL_COUNT - 1 })

export function houseColor(id: HouseId): HouseColor {
    return HOUSE_COLORS[Math.floor(id / HOUSES_PER_COLOR)]
}

export type House = Type.Static<typeof House>
export const House = Type.Object({ id: HouseId, cell: Cell })

export const MAX_HEIGHT = 3
export type BuildingId = Type.Static<typeof BuildingId>
export const BuildingId = Type.Integer({ minimum: 0, maximum: CELL_COUNT - 1 })

// Buildings are numbered in the order they are built.
export type Building = Type.Static<typeof Building>
export const Building = Type.Object({
    id: BuildingId,
    cell: Cell,
    color: Type.Enum(HouseColor),
    height: Type.Integer({ minimum: 1, maximum: MAX_HEIGHT })
})

export type StreetcarBoard = Type.Static<typeof StreetcarBoard>
export const StreetcarBoard = Type.Object({
    houses: Type.Array(House, { maxItems: CELL_COUNT }),
    buildings: Type.Array(Building, { maxItems: CELL_COUNT })
})

const StreetcarBoardValidator = Compile(StreetcarBoard)

// Three houses round an empty space decide the building put there: three of a colour give three
// cubes of it, two of a colour two cubes of it, and three colours one cube of the fourth.
export function buildingFor(colors: readonly HouseColor[]): {
    color: HouseColor
    height: number
} {
    const counts = new Map<HouseColor, number>()
    for (const color of colors) counts.set(color, (counts.get(color) ?? 0) + 1)
    for (const [color, count] of counts) {
        if (count >= 2) return { color, height: count }
    }
    const missing = HOUSE_COLORS.find((color) => !counts.has(color))
    assertExists(missing, 'Three different colours leave a fourth')
    return { color: missing, height: 1 }
}

export const BUILD_NEIGHBOURS = 3

export class HydratedStreetcarBoard
    extends Hydratable<typeof StreetcarBoard>
    implements StreetcarBoard
{
    declare houses: House[]
    declare buildings: Building[]

    constructor(data: StreetcarBoard) {
        super(data, StreetcarBoardValidator)
    }

    houseAt(cell: Cell): House | undefined {
        return this.houses.find((house) => house.cell === cell)
    }

    buildingAt(cell: Cell): Building | undefined {
        return this.buildings.find((building) => building.cell === cell)
    }

    isEmpty(cell: Cell): boolean {
        return this.houseAt(cell) === undefined && this.buildingAt(cell) === undefined
    }

    // A house next to a building is flipped and may not be removed.
    isLocked(cell: Cell): boolean {
        return TOWN.neighboursOf(cell).some((other) => this.buildingAt(other) !== undefined)
    }

    isRemovable(cell: number): boolean {
        return TOWN.isCell(cell) && this.houseAt(cell) !== undefined && !this.isLocked(cell)
    }

    removableHouses(): House[] {
        return this.houses.filter((house) => !this.isLocked(house.cell))
    }

    // Takes the house away, then puts a building on every empty space with exactly three houses
    // round it. A building changes no space's count of houses, so the order they go up in does not
    // matter.
    removeHouse(cell: Cell): { house: House; built: Building[] } {
        const house = this.houseAt(cell)
        assertExists(house, `No house on ${TOWN.cellName(cell)}`)
        this.houses = this.houses.filter((other) => other !== house)
        const built: Building[] = []
        for (let space = 0; space < CELL_COUNT; space += 1) {
            if (!this.isEmpty(space)) continue
            const around = TOWN.neighboursOf(space).flatMap((other) => {
                const neighbour = this.houseAt(other)
                return neighbour === undefined ? [] : [houseColor(neighbour.id)]
            })
            if (around.length !== BUILD_NEIGHBOURS) continue
            const building = { id: this.buildings.length, cell: space, ...buildingFor(around) }
            this.buildings.push(building)
            built.push(building)
        }
        return { house, built }
    }

    // Every building one of these corners touches.
    buildingsTouching(corners: ReadonlySet<CornerId>): Building[] {
        return this.buildings.filter((building) =>
            TOWN.cornersOf(building.cell).some((corner) => corners.has(corner))
        )
    }
}
