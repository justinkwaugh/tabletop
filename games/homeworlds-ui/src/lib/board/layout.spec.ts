import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
    ALL_PIECES,
    pieceColor,
    pieceSize,
    PyramidColor,
    PyramidSize,
    type StarSystem
} from '@tabletop/homeworlds'
import { tableLayout } from './layout.js'
import { boardView } from './view.js'

// Built from this file's path: the client build Vitest runs turns new URL(..., import.meta.url)
// into an asset lookup.
const FOLDER = join(dirname(fileURLToPath(import.meta.url)), '../../scenarios')
const SEATS = { nearId: 'player-1', farId: 'player-2' }

// Boards' boxes measured in the harness, as [width, height]: phones short and tall, a desktop.
const BOXES: [number, number][] = [
    [346, 407],
    [346, 596],
    [920, 578]
]

const positions: [string, StarSystem[]][] = [
    ['a table before any homeworld', []],
    ...readdirSync(FOLDER)
        .filter((name) => name.endsWith('.json'))
        .flatMap((name) => {
            const systems: StarSystem[] = JSON.parse(readFileSync(join(FOLDER, name), 'utf8')).state
                .starMap.systems
            return [
                [name, systems],
                [`${name}, homeworlds only`, systems.filter((system) => system.homeworldOf)]
            ] satisfies [string, StarSystem[]][]
        })
]

describe("the Bank's corner", () => {
    it.each(positions)(
        'in %s, fits the board to the box it is drawn in at least as large as to a guessed screen',
        (_, systems) => {
            for (const flat of [false, true]) {
                for (const wide of [false, true]) {
                    for (const [width, height] of BOXES) {
                        const scaleIn = (box?: number) => {
                            const { frame } = tableLayout(
                                systems,
                                SEATS,
                                boardView(flat),
                                wide,
                                box
                            )
                            expect(Number.isFinite(frame.width + frame.height)).toBe(true)
                            return Math.min(width / frame.width, height / frame.height)
                        }
                        // The Bank may take room round it that costs the board up to 0.5% of its
                        // size (BANK_ROOM_COST), where a guessed box happened to find none.
                        expect(scaleIn(width / height)).toBeGreaterThanOrEqual(scaleIn() * 0.995)
                    }
                }
            }
        }
    )
})

describe("a fleet's order", () => {
    const piece = (color: PyramidColor, size: PyramidSize) =>
        ALL_PIECES.find((id) => pieceColor(id) === color && pieceSize(id) === size)
    const red = piece(PyramidColor.Red, PyramidSize.Small) ?? 0
    const green = piece(PyramidColor.Green, PyramidSize.Small) ?? 0
    const large = piece(PyramidColor.Green, PyramidSize.Large) ?? 0
    const star = piece(PyramidColor.Blue, PyramidSize.Medium) ?? 0
    // Each ship's distance out from the star, by piece.
    const reach = (ships: number[]) => {
        const system: StarSystem = {
            id: star,
            stars: [star],
            ships: ships.map((ship) => ({ piece: ship, ownerId: SEATS.nearId }))
        }
        const [placed] = tableLayout([system], SEATS, boardView(true), false).systems
        return new Map(
            (placed?.ships ?? []).map((ship) => [
                ship.piece,
                Math.hypot(ship.x - placed!.x, ship.y - placed!.y)
            ])
        )
    }

    it('stands larger ships first, then each size in the order its ships came', () => {
        const out = reach([green, red, large])
        expect(out.get(large)).toBeLessThan(out.get(green) ?? 0)
        expect(out.get(green)).toBeLessThan(out.get(red) ?? 0)
        const swapped = reach([red, green, large])
        expect(swapped.get(red)).toBeLessThan(swapped.get(green) ?? 0)
    })
})

describe('room on the map', () => {
    const homes: StarSystem[] = JSON.parse(
        readFileSync(join(FOLDER, 'every-power.json'), 'utf8')
    ).state.starMap.systems.filter((system: StarSystem) => system.homeworldOf)
    const used = new Set(
        homes.flatMap((system) => [...system.stars, ...system.ships.map((ship) => ship.piece)])
    )
    const free = (size: PyramidSize) =>
        ALL_PIECES.find((id) => pieceSize(id) === size && !used.has(id) && (used.add(id), true)) ??
        0
    const star = free(PyramidSize.Small)
    const found: StarSystem = {
        id: star,
        stars: [star],
        ships: [{ piece: free(PyramidSize.Medium), ownerId: SEATS.nearId }]
    }

    it('keeps a row free between the homeworlds, so the first system found moves neither of them', () => {
        for (const flat of [false, true]) {
            for (const wide of [false, true]) {
                const before = tableLayout(homes, SEATS, boardView(flat), wide, 0.9)
                const after = tableLayout([...homes, found], SEATS, boardView(flat), wide, 0.9)
                for (const home of before.systems) {
                    const now = after.systems.find((system) => system.id === home.id)
                    expect(now?.x).toBeCloseTo(home.x)
                    expect(now?.y).toBeCloseTo(home.y)
                }
                // The Bank may step aside for it, by a step of its grid at most.
                expect(after.frame.width).toBeLessThan(before.frame.width + 21)
                expect(after.frame.height).toBeLessThan(before.frame.height + 21)
            }
        }
    })
})
