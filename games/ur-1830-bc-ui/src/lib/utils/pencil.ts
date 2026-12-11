import { Terrain } from '@tabletop/ur-1830-bc'

// The printed board is drawn in coloured pencil: each land type a pale shading laid down in
// streaks, with its own marks over it. Each is one square tile, drawn once from a fixed seed so
// every table shows the same board.

export const PENCIL_TILE = 180

export type PencilTexture = {
    paper: string
    shade: string
    streaks: string[]
    marks: { d: string; stroke?: string; fill?: string; width?: number; opacity?: number }[]
}

export function random(seed: number) {
    let value = seed
    return () => {
        value = (value * 1664525 + 1013904223) % 4294967296
        return value / 4294967296
    }
}

// Pencil streaks: long, slightly wavering strokes at one slant, wrapping round the tile.
function streaks(rand: () => number, count: number, slant: number): string[] {
    const paths: string[] = []
    for (let index = 0; index < count; index++) {
        const offset = (index / count) * PENCIL_TILE * 2 - PENCIL_TILE * 0.5 + rand() * 6
        const wobble = () => (rand() - 0.5) * 3
        const x0 = offset
        const x1 = offset + PENCIL_TILE * slant
        for (const shift of [-PENCIL_TILE, 0, PENCIL_TILE]) {
            paths.push(
                `M${(x0 + shift).toFixed(1)},${-4} Q${(x0 + x1) / 2 + shift + wobble()},${PENCIL_TILE / 2 + wobble()} ${(x1 + shift).toFixed(1)},${PENCIL_TILE + 4}`
            )
        }
    }
    return paths
}

// Places marks in a jittered grid that wraps, so the tile repeats without a seam.
export function scatter(rand: () => number, columns: number, rows: number, jitter: number) {
    const points: { x: number; y: number }[] = []
    const stepX = PENCIL_TILE / columns
    const stepY = PENCIL_TILE / rows
    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
            const x = (column + 0.5 + (row % 2) * 0.5) * stepX + (rand() - 0.5) * stepX * jitter
            const y = (row + 0.5) * stepY + (rand() - 0.5) * stepY * jitter
            points.push({ x: ((x % PENCIL_TILE) + PENCIL_TILE) % PENCIL_TILE, y })
        }
    }
    return points
}

// A mark near an edge is drawn again on the far side, so it continues across the seam.
export function wrapped(
    x: number,
    y: number,
    reach: number,
    draw: (x: number, y: number) => string
) {
    const parts = [draw(x, y)]
    for (const dx of [-PENCIL_TILE, PENCIL_TILE]) {
        if ((dx < 0 && x > PENCIL_TILE - reach) || (dx > 0 && x < reach))
            parts.push(draw(x + dx, y))
    }
    for (const dy of [-PENCIL_TILE, PENCIL_TILE]) {
        if ((dy < 0 && y > PENCIL_TILE - reach) || (dy > 0 && y < reach))
            parts.push(draw(x, y + dy))
    }
    return parts.join(' ')
}

function hills(): PencilTexture {
    const rand = random(11)
    // Red scribbles: short waves, mostly across the tile.
    const d = scatter(rand, 4, 8, 0.7)
        .map((point) =>
            wrapped(point.x, point.y, 30, (x, y) => {
                const tilt = (rand() - 0.5) * 0.5
                let path = `M${(x - 22).toFixed(1)},${(y - 22 * tilt).toFixed(1)}`
                for (let step = 1; step <= 6; step++) {
                    const px = x - 22 + step * 7.5
                    const py = y + (px - x) * tilt + (step % 2 ? -4 : 4) * (0.7 + rand() * 0.5)
                    path += ` L${px.toFixed(1)},${py.toFixed(1)}`
                }
                return path
            })
        )
        .join(' ')
    return {
        paper: '#f6e7e6',
        shade: '#efc4c9',
        streaks: streaks(rand, 34, 0.45),
        marks: [{ d, stroke: '#c4475c', width: 1.7, opacity: 0.85 }]
    }
}

function forest(): PencilTexture {
    const rand = random(23)
    // Trees as dense dark-green dots, each with a lighter speck.
    const dots = scatter(rand, 13, 13, 0.9)
    const circle = (x: number, y: number, r: number) =>
        `M${(x - r).toFixed(1)},${y.toFixed(1)} a${r},${r} 0 1 0 ${2 * r},0 a${r},${r} 0 1 0 ${-2 * r},0`
    const d = dots
        .map((point) => wrapped(point.x, point.y, 5, (x, y) => circle(x, y, 3.1 + rand() * 1.4)))
        .join(' ')
    const specks = dots
        .filter(() => rand() < 0.5)
        .map((point) => circle(point.x - 0.8, point.y - 0.8, 1))
        .join(' ')
    return {
        paper: '#eef3dc',
        shade: '#c9df9f',
        streaks: streaks(rand, 30, -0.4),
        marks: [
            { d, fill: '#2f6a3b', opacity: 0.9 },
            { d: specks, fill: '#7fae6a', opacity: 0.9 }
        ]
    }
}

function savannah(): PencilTexture {
    const rand = random(37)
    // Tufts of grass: three short strokes fanning up.
    const d = scatter(rand, 6, 8, 0.8)
        .map((point) =>
            wrapped(point.x, point.y, 10, (x, y) => {
                const h = 7 + rand() * 4
                return `M${x - 1},${y} l-4,${-h * 0.8} M${x},${y} l0,${-h} M${x + 1},${y} l4,${-h * 0.8}`
            })
        )
        .join(' ')
    return {
        paper: '#f1f6df',
        shade: '#cfe6a8',
        streaks: streaks(rand, 32, -0.3),
        marks: [{ d, stroke: '#4f9445', width: 1.5, opacity: 0.85 }]
    }
}

function desert(): PencilTexture {
    const rand = random(41)
    // Orange pencil hatching in short bursts, and a few grains.
    const d = scatter(rand, 5, 6, 0.8)
        .map((point) =>
            wrapped(point.x, point.y, 16, (x, y) =>
                [0, 4, 8, 12].map((step) => `M${x - 10 + step},${y + 6} l7,-13`).join(' ')
            )
        )
        .join(' ')
    return {
        paper: '#fbf0cf',
        shade: '#f6d98d',
        streaks: streaks(rand, 36, 0.5),
        marks: [{ d, stroke: '#e3a650', width: 1.3, opacity: 0.6 }]
    }
}

function floodplain(): PencilTexture {
    const rand = random(53)
    return {
        paper: '#e9f4f4',
        shade: '#b9dde5',
        streaks: streaks(rand, 40, -0.55),
        marks: []
    }
}

export const PENCIL: Record<Terrain, PencilTexture> = {
    [Terrain.Hills]: hills(),
    [Terrain.Forest]: forest(),
    [Terrain.Savannah]: savannah(),
    [Terrain.Desert]: desert(),
    [Terrain.River]: floodplain()
}
