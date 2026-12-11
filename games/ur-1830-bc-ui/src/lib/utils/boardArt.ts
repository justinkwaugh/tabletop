import { Terrain } from '@tabletop/ur-1830-bc'
import { PENCIL, PENCIL_TILE, random, scatter, wrapped, type PencilTexture } from './pencil.js'

// The second edition's board: each land type a flat colour with its own small drawings over it,
// mountains on the hills, trees in the forest, tufts on the savannah, wind-blown dashes in the
// desert. Tiles the same size as the pencil ones, drawn once from a fixed seed.

export type Art = 'board' | 'pencil'

function hills(): PencilTexture {
    const rand = random(7)
    // Little ranges: two or three peaks, the shaded side filled.
    const shade: string[] = []
    const line: string[] = []
    for (const point of scatter(rand, 3, 5, 0.6)) {
        const width = 22 + rand() * 8
        const height = 13 + rand() * 6
        const second = rand() < 0.6
        const draw = (x: number, y: number) => {
            const left = x - width / 2
            const peak = `M${left.toFixed(1)},${y.toFixed(1)} L${(left + width * 0.4).toFixed(1)},${(y - height).toFixed(1)} L${(left + width * 0.62).toFixed(1)},${(y - height * 0.55).toFixed(1)}`
            const back = second
                ? ` L${(left + width * 0.78).toFixed(1)},${(y - height * 0.8).toFixed(1)} L${(left + width).toFixed(1)},${y.toFixed(1)}`
                : ` L${(left + width).toFixed(1)},${y.toFixed(1)}`
            return peak + back
        }
        const dark = (x: number, y: number) => {
            const left = x - width / 2
            return `M${(left + width * 0.4).toFixed(1)},${(y - height).toFixed(1)} L${(left + width * 0.62).toFixed(1)},${(y - height * 0.55).toFixed(1)} L${(left + width * 0.5).toFixed(1)},${y.toFixed(1)} L${(left + width * 0.34).toFixed(1)},${y.toFixed(1)} Z`
        }
        line.push(wrapped(point.x, point.y, 32, draw))
        shade.push(wrapped(point.x, point.y, 32, dark))
    }
    return {
        paper: '#e4c3dc',
        shade: '#e4c3dc',
        streaks: [],
        marks: [
            { d: shade.join(' '), fill: '#b17aa3' },
            { d: line.join(' '), stroke: '#7d3c68', width: 1.6 }
        ]
    }
}

function forest(): PencilTexture {
    const rand = random(19)
    // Crowded crowns: dark rounds with a lighter top, close enough to read as woodland.
    const circle = (x: number, y: number, r: number) =>
        `M${(x - r).toFixed(1)},${y.toFixed(1)} a${r},${r} 0 1 0 ${2 * r},0 a${r},${r} 0 1 0 ${-2 * r},0`
    const crowns = scatter(rand, 9, 10, 0.8).map((point) => ({ ...point, r: 5 + rand() * 2.2 }))
    const dark = crowns.map((c) => wrapped(c.x, c.y, 9, (x, y) => circle(x, y, c.r))).join(' ')
    const light = crowns
        .map((c) =>
            wrapped(c.x, c.y, 9, (x, y) => circle(x - c.r * 0.3, y - c.r * 0.35, c.r * 0.5))
        )
        .join(' ')
    return {
        paper: '#6f9d5c',
        shade: '#6f9d5c',
        streaks: [],
        marks: [
            { d: dark, fill: '#3f6d3c' },
            { d: light, fill: '#86b36d' }
        ]
    }
}

function savannah(): PencilTexture {
    const rand = random(29)
    // Tufts of grass, three blades fanning up.
    const d = scatter(rand, 4, 5, 0.8)
        .map((point) =>
            wrapped(point.x, point.y, 10, (x, y) => {
                const h = 8 + rand() * 3
                return `M${x - 1.5},${y} q-2,${-h * 0.5} -5,${-h * 0.8} M${x},${y} l0.5,${-h} M${x + 1.5},${y} q2,${-h * 0.5} 5,${-h * 0.8}`
            })
        )
        .join(' ')
    return {
        paper: '#93c6a6',
        shade: '#93c6a6',
        streaks: [],
        marks: [{ d, stroke: '#4c8a65', width: 1.6 }]
    }
}

function desert(): PencilTexture {
    const rand = random(43)
    // Wind-blown dashes, a short pair at a time.
    const d = scatter(rand, 4, 6, 0.9)
        .map((point) =>
            wrapped(
                point.x,
                point.y,
                14,
                (x, y) => `M${x - 9},${y} q4,-2 8,0 M${x + 1},${y + 4} q4,-2 8,0`
            )
        )
        .join(' ')
    return {
        paper: '#dda650',
        shade: '#dda650',
        streaks: [],
        marks: [{ d, stroke: '#a8682a', width: 1.5 }]
    }
}

function floodplain(): PencilTexture {
    return { paper: '#62afdc', shade: '#62afdc', streaks: [], marks: [] }
}

export const BOARD_TERRAIN: Record<Terrain, PencilTexture> = {
    [Terrain.Hills]: hills(),
    [Terrain.Forest]: forest(),
    [Terrain.Savannah]: savannah(),
    [Terrain.Desert]: desert(),
    [Terrain.River]: floodplain()
}

export const TERRAIN_ART: Record<Art, Record<Terrain, PencilTexture>> = {
    board: BOARD_TERRAIN,
    pencil: PENCIL
}

export const ART_TILE = PENCIL_TILE

// The fill for a land type in a look, as a pattern the map defines.
export const terrainFill = (art: Art, terrain: Terrain) => `url(#ur-${art}-${terrain})`
