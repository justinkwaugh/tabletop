import type { Craftsman, Monument, ResourceTile, WaterTile } from '@tabletop/great-zimbabwe'

export type BoardPieces = {
    monuments: readonly Monument[]
    craftsmen: readonly Craftsman[]
    resourceTiles: readonly ResourceTile[]
    waterTiles: readonly WaterTile[]
}

export function monumentKey(cell: string): string {
    return `monument:${cell}`
}

export function discKey(cell: string, level: number): string {
    return `disc:${cell}:${level}`
}

const CRAFTSMAN_KEY = 'craftsman:'

export function craftsmanKey(id: string): string {
    return `${CRAFTSMAN_KEY}${id}`
}

export function isCraftsmanKey(key: string): boolean {
    return key.startsWith(CRAFTSMAN_KEY)
}

export function resourceKey(cell: string): string {
    return `resource:${cell}`
}

export function waterKey(tile: WaterTile): string {
    return `water:${tile.cells[0]}`
}

export function piecesAdded(from: BoardPieces, to: BoardPieces): string[] {
    const levels = new Map(from.monuments.map((monument) => [monument.cell, monument.level]))
    const craftsmen = new Set(from.craftsmen.map((craftsman) => craftsman.id))
    const resources = new Set(from.resourceTiles.map((tile) => tile.cell))
    const waters = new Set(from.waterTiles.map(waterKey))
    return [
        ...to.monuments.flatMap((monument) => {
            const before = levels.get(monument.cell)
            if (before === undefined) return [monumentKey(monument.cell)]
            return Array.from({ length: Math.max(0, monument.level - before) }, (_, index) =>
                discKey(monument.cell, before + index + 1)
            )
        }),
        ...to.craftsmen
            .filter((craftsman) => !craftsmen.has(craftsman.id))
            .map((craftsman) => craftsmanKey(craftsman.id)),
        ...to.resourceTiles
            .filter((tile) => !resources.has(tile.cell))
            .map((tile) => resourceKey(tile.cell)),
        ...to.waterTiles.filter((tile) => !waters.has(waterKey(tile))).map(waterKey)
    ]
}
