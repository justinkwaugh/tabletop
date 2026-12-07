import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { StarSystem } from '@tabletop/homeworlds'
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
                        expect(scaleIn(width / height)).toBeGreaterThanOrEqual(scaleIn() * 0.999)
                    }
                }
            }
        }
    )
})
