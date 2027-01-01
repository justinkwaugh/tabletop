import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LogFill } from './logFill.svelte.js'

describe('Contract, Game log and history: a long log fills from its newest line', () => {
    let frames: Map<number, () => void>

    beforeEach(() => {
        frames = new Map()
        let id = 0
        vi.stubGlobal('requestAnimationFrame', (call: () => void) => {
            id += 1
            frames.set(id, call)
            return id
        })
        vi.stubGlobal('cancelAnimationFrame', (asked: number) => frames.delete(asked))
    })
    afterEach(() => vi.unstubAllGlobals())

    function frame() {
        const due = [...frames.values()]
        frames.clear()
        due.forEach((call) => call())
    }

    function shownOf(fill: LogFill, lines: number): number {
        const { newest, oldest } = fill.partsOf(lines)
        return newest + oldest
    }

    it('a short one is whole at once and asks for no frame', () => {
        const fill = new LogFill(12, 700)
        fill.run(12)

        expect(shownOf(fill, 12)).toBe(12)
        expect(fill.filling).toBe(false)
        expect(frames.size).toBe(0)
    })

    it('a long one opens with two screens of lines and grows each frame until it is whole', () => {
        const fill = new LogFill(300, 700)
        fill.run(300)
        const shown = [shownOf(fill, 300)]
        while (fill.filling) {
            frame()
            shown.push(shownOf(fill, 300))
        }

        expect(shown[0]).toBe(35)
        expect(shown).toEqual(shown.toSorted((one, other) => one - other))
        // The last frame adds none: it only ends the filling.
        expect(new Set(shown).size).toBe(shown.length - 1)
        expect(shown.slice(-2)).toEqual([300, 300])
        expect(frames.size).toBe(0)
    })

    it('a line that arrives while it fills is drawn, and takes none of the others away', () => {
        const fill = new LogFill(300, 700)
        fill.run(300)
        frame()
        const before = shownOf(fill, 300)

        expect(shownOf(fill, 301)).toBe(before + 1)
    })

    it('a step back in the game while it fills leaves no list empty', () => {
        const fill = new LogFill(300, 700)

        expect(shownOf(fill, 60)).toBe(35)
        expect(shownOf(fill, 8)).toBe(8)
        expect(shownOf(fill, 0)).toBe(0)
    })

    it('a closed log asks for no more frames', () => {
        const fill = new LogFill(300, 700)
        fill.run(300)()

        expect(frames.size).toBe(0)
    })

    describe('coming back from far back in the game', () => {
        function steppedBack() {
            const fill = new LogFill(300, 700)
            fill.run(300)
            while (fill.filling) {
                frame()
            }
            fill.run(20)
            return fill
        }

        it('the newest lines are there at once with those that stood, and the rest join between them', () => {
            const fill = steppedBack()
            expect(fill.partsOf(300)).toEqual({ newest: 35, oldest: 20, filling: true })
            const stop = fill.run(300)
            const shown = [shownOf(fill, 300)]
            while (fill.filling) {
                frame()
                shown.push(shownOf(fill, 300))
                expect(fill.partsOf(300).oldest).toBeGreaterThanOrEqual(20)
            }
            expect(shown[0]).toBe(55)
            expect(shown).toEqual(shown.toSorted((one, other) => one - other))
            expect(shown.at(-1)).toBe(300)
            stop()
            expect(frames.size).toBe(0)
        })

        it('a step or a turn on draws its few lines at once', () => {
            const fill = steppedBack()
            for (const lines of [21, 30]) {
                expect(shownOf(fill, lines)).toBe(lines)
                fill.run(lines)
                expect(fill.filling).toBe(false)
            }
        })

        it('back again while it fills, no line that is there is lost', () => {
            const fill = steppedBack()
            fill.run(300)()
            expect(shownOf(fill, 10)).toBe(10)
            fill.run(10)()
            expect(fill.partsOf(300)).toMatchObject({ newest: 35, oldest: 10 })
        })
    })
})
