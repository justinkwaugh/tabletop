import { assertExists, type Point } from '@tabletop/common'
import { flushSync } from 'svelte'
import { describe, expect, it } from 'vitest'
import { OpenPick } from '$lib/testing/openPick.svelte.js'
import { TableArea } from '$lib/utils/boardGeometry.js'
import type { TableView } from '$lib/utils/tableView.js'
import { BoardFocus } from './boardFocus.svelte.js'
import { restScaleOf } from './restScale.js'
import type { PickFrame } from './pickFrame.js'
import { HeldScale } from './heldMap.js'
import { viewAtRest } from './popupAtRest.js'

const Desk = { width: 700, height: 500 }
const Sideways = { width: 468, height: 210 }

interface Move {
    readonly to: TableView
    readonly animate: boolean
}

function tableOf(hold?: 'sideways') {
    const size = hold ? Sideways : Desk
    const now = {
        size: { ...size },
        reads: false,
        fails: false,
        viewer: 'ana',
        watches: false,
        veiled: false,
        strip: 0
    }
    const scale = () => (hold ? HeldScale : restScaleOf(now.size))
    const moves: Move[] = []
    let shown: TableView | undefined
    let goes: TableView | undefined
    const go = (to: TableView, animate: boolean) => {
        moves.push({ to, animate })
        goes = to
        if (!animate) {
            shown = to
        }
    }
    const pick = new OpenPick()
    const table = { height: TableArea.height + (hold ? 44 / HeldScale : 0), middled: false }
    const focus = new BoardFocus({
        view: () => ({
            focusRect: (rect, asked) => {
                if (now.fails) {
                    throw new Error('The view is gone')
                }
                const to = viewAtRest({ rect, ...asked }, now.size, table)
                assertExists(to, 'the view has a rest')
                go(to, asked.animate)
            },
            fitToContent: ({ animate }) => {
                const width = now.size.width / scale()
                const x = TableArea.x + (TableArea.width - width) / 2
                const height = now.size.height / scale()
                go({ x, y: TableArea.y, width, height, scale: scale() }, animate)
            }
        }),
        restScale: scale,
        desk: () => !hold,
        viewSize: () => now.size,
        tableDrawn: () => table,
        animate: () => true,
        shown: () => shown,
        pickFrame: pick.read,
        flying: pick.flies,
        ...(hold
            ? {
                  held: () => ({
                      scale: HeldScale,
                      actions: 1,
                      watches: now.watches,
                      pawns: [],
                      shows: () =>
                          shown && {
                              x: shown.x + shown.width / 2,
                              y: shown.y + shown.height / 2
                          }
                  })
              }
            : {}),
        charterRead: () => now.reads,
        viewer: () => now.viewer,
        veiled: () => now.veiled,
        handOver: () => now.strip
    })
    const arrive = () => {
        shown = goes
        focus.viewStands()
    }
    const at = (): TableView => {
        assertExists(shown, 'the table stands')
        return shown
    }
    focus.settle()
    arrive()
    const read = (by: Point) => {
        now.reads = true
        focus.settle()
        const map = focus.charterMap()
        assertExists(map, 'the map stands')
        focus.standForCharter({ x: map.from.x + by.x, y: map.from.y + by.y })
        return map
    }
    const putBack = () => {
        now.reads = false
        focus.settle()
    }
    return { focus, now, pick, moves, arrive, at, read, putBack }
}

const placeOf = ({ x, y, scale }: TableView) => ({ x, y, scale })
const near = (one: TableView, other: TableView) => {
    expect(one.x).toBeCloseTo(other.x)
    expect(one.y).toBeCloseTo(other.y)
    expect(one.scale).toBeCloseTo(other.scale, 6)
}

describe.each([['a desk', undefined] as const, ['a phone held sideways', 'sideways'] as const])(
    'Contract, Card preview: on %s the map slides for a read charter and goes back',
    (_name, hold) => {
        it('at its own scale, and back where it stood', () => {
            const table = tableOf(hold)
            const stood = table.at()
            table.read({ x: 120, y: 0 })
            const slide = table.moves.at(-1)
            expect(slide?.animate).toBe(true)
            expect(slide?.to.x).toBeCloseTo(stood.x + 120)
            expect(slide?.to.scale).toBeCloseTo(stood.scale, 6)
            table.arrive()
            table.putBack()
            expect(table.moves.at(-1)?.animate).toBe(true)
            table.arrive()
            near(table.at(), stood)
        })

        it('put back on its way out, and read again on its way home, it comes home all the same', () => {
            const table = tableOf(hold)
            const stood = table.at()
            table.read({ x: 120, y: 0 })
            table.putBack()
            const map = table.read({ x: -80, y: 0 })
            expect(map.from.x).toBeCloseTo(stood.x)
            table.arrive()
            expect(table.at().x).toBeCloseTo(stood.x - 80)
            const next = table.focus.charterMap()
            expect(next?.from.x).toBeCloseTo(stood.x)
            table.putBack()
            table.arrive()
            near(table.at(), stood)
        })

        it('from where a hand has left it, back to there', () => {
            const table = tableOf(hold)
            table.focus.slideByHand({ x: 40, y: 0 })
            const left = table.at()
            table.read({ x: 90, y: 0 })
            table.arrive()
            expect(table.at().x).toBeCloseTo(left.x + 90)
            table.putBack()
            table.arrive()
            near(table.at(), left)
        })

        it('a finger that slides it under the charter keeps it where it leaves it', () => {
            const table = tableOf(hold)
            table.read({ x: 120, y: 0 })
            table.arrive()
            const slid = table.at()
            table.focus.slideByHand({ x: 30, y: 0 })
            const left = table.at()
            expect(left.x).toBeCloseTo(slid.x - 30 / slid.scale)
            expect(left.scale).toBeCloseTo(slid.scale, 6)
            table.putBack()
            table.arrive()
            near(table.at(), left)
        })

        it('with nowhere to go it is not moved', () => {
            const table = tableOf(hold)
            const before = table.moves.length
            table.read({ x: 0, y: 0 })
            expect(table.moves).toHaveLength(before)
            table.putBack()
            table.arrive()
        })

        it('docs/hidden-information.md: to another seat it stands at once where it stood', () => {
            const read = tableOf(hold)
            const stood = read.at()
            read.read({ x: 120, y: 0 })
            read.arrive()
            read.now.viewer = 'ben'
            read.putBack()
            near(read.at(), stood)
            const back = tableOf(hold)
            back.read({ x: 120, y: 0 })
            back.arrive()
            back.putBack()
            expect(back.at().x).not.toBeCloseTo(stood.x)
            back.now.viewer = 'ben'
            back.focus.settle()
            near(back.at(), stood)
        })

        it('a slide back long over is nothing to the next seat', () => {
            const table = tableOf(hold)
            table.read({ x: 120, y: 0 })
            table.arrive()
            table.putBack()
            table.arrive()
            table.focus.slideByHand({ x: 25, y: 0 })
            const left = table.at()
            table.now.viewer = 'ben'
            table.focus.settle()
            table.arrive()
            near(table.at(), left)
        })

        it('in a view of another size it stands anew, and slides from there', () => {
            const table = tableOf(hold)
            table.read({ x: 120, y: 0 })
            table.arrive()
            table.now.size = { ...table.now.size, width: table.now.size.width + 60 }
            table.focus.viewRefitted()
            const anew = table.at()
            expect(table.moves.at(-1)?.animate).toBe(false)
            expect(table.focus.charterMap()?.from).toEqual({ x: anew.x, y: anew.y })
        })
    }
)

describe('Contract, Card preview: what keeps the map still under a read charter', () => {
    const frame: PickFrame = { key: 'a', rect: { x: 1000, y: 300, width: 82, height: 82 } }
    const holdsStill = (table: ReturnType<typeof tableOf>) => {
        flushSync()
        const before = placeOf(table.at())
        const map = table.focus.charterMap()
        expect(map?.least).toEqual(map?.from)
        expect(map?.most).toEqual(map?.from)
        table.read({ x: 90, y: 0 })
        table.arrive()
        expect(placeOf(table.at())).toEqual(before)
    }

    it('an open pick, which stands as it did after', () => {
        const table = tableOf()
        table.pick.frame = frame
        flushSync()
        table.focus.settle()
        table.arrive()
        holdsStill(table)
        const framed = table.at()
        table.putBack()
        table.arrive()
        near(table.at(), framed)
    })

    it('pieces in the air, and drawn writs over it', () => {
        const flying = tableOf()
        flying.pick.flying = true
        holdsStill(flying)
        const veiled = tableOf()
        veiled.now.veiled = true
        holdsStill(veiled)
    })

    it.each(['desk', 'sideways'] as const)(
        'on a %s a view of another height while pieces fly, which is the rest of that height after',
        (size) => {
            const hold = size === 'sideways' ? size : undefined
            const grown = (table: ReturnType<typeof tableOf>) => {
                table.now.size = { ...table.now.size, height: table.now.size.height + 24 }
                table.focus.viewRefitted()
                table.arrive()
            }
            const plain = tableOf(hold)
            plain.pick.flying = true
            flushSync()
            plain.focus.settle()
            grown(plain)
            plain.pick.flying = false
            flushSync()
            plain.focus.settle()
            plain.arrive()

            const table = tableOf(hold)
            table.read({ x: 120, y: 0 })
            table.arrive()
            table.pick.flying = true
            flushSync()
            table.focus.settle()
            grown(table)
            table.pick.flying = false
            flushSync()
            table.focus.settle()
            table.putBack()
            table.arrive()
            near(table.at(), plain.at())
        }
    )

    it('the whole table, held sideways, which stays up after', () => {
        const table = tableOf('sideways')
        table.focus.showWhole()
        table.arrive()
        const whole = table.at()
        expect(whole.scale).toBeLessThan(HeldScale)
        const map = table.read({ x: 0, y: 0 })
        expect(map.scale).toBe(whole.scale)
        expect(map.most).toEqual(map.least)
        table.focus.standForCharter({ x: map.from.x + 200, y: map.from.y })
        table.focus.slideByHand({ x: 40, y: 0 })
        table.putBack()
        table.arrive()
        expect(table.at()).toEqual(whole)
        expect(table.focus.showMap()).toBe(true)
        table.arrive()
        expect(table.at().scale).toBeCloseTo(HeldScale)
    })

    it('another seat’s Action, which slides nothing under a charter that is read', () => {
        const table = tableOf('sideways')
        table.now.watches = true
        table.focus.settle()
        table.arrive()
        const stood = placeOf(table.at())
        table.read({ x: 100, y: 0 })
        table.arrive()
        const far = { x: TableArea.x + TableArea.width - 100, y: 200, width: 60, height: 60 }
        expect(table.focus.showAct([far])).toBe(false)
        table.putBack()
        table.arrive()
        expect(placeOf(table.at())).toEqual(stood)
        expect(table.focus.showAct([far])).toBe(true)
    })

    it('with room to spare it may slide anywhere on its board, over its zoom row and its hand', () => {
        const table = tableOf()
        table.now.strip = 90
        const map = table.focus.charterMap()
        const { width } = table.at()
        expect(map?.least.x).toBe(TableArea.x)
        expect(map?.most.x).toBeCloseTo(TableArea.x + TableArea.width - width)
        expect(map?.strip).toBe(90)
    })
})

describe.each([['a desk', undefined] as const, ['a phone held sideways', 'sideways'] as const])(
    'R-4.12 Contract, Card preview: on %s a dawn plays under a read charter',
    (_name, hold) => {
        const dawnUnder = (by: number) => {
            const table = tableOf(hold)
            const stood = placeOf(table.at())
            table.read({ x: by, y: 0 })
            table.arrive()
            const read = placeOf(table.at())
            table.pick.flying = true
            flushSync()
            table.focus.settle()
            const along = table.focus.along()
            assertExists(along, 'the steps know where the map will stand')
            expect(along.stands.x).toBeCloseTo(stood.x)
            const right = TableArea.x + TableArea.width
            const first = along.bring([{ x: right - 90, y: 200, width: 60, height: 60 }])
            const last = along.bring([{ x: TableArea.x + 30, y: 200, width: 60, height: 60 }])
            assertExists(first, 'the first stop is out of view')
            assertExists(last, 'the second stop is out of view')
            table.focus.slideTo(first)
            table.focus.slideTo(last)
            table.arrive()
            expect(placeOf(table.at())).toEqual(read)
            return { ...table, stood, last }
        }
        const over = ({ pick, focus }: ReturnType<typeof tableOf>) => {
            pick.flying = false
            flushSync()
            focus.settle()
        }

        it.each([
            ['slid for it', 120],
            ['that stood still for it', 0]
        ])('and a map %s goes to the stop of the moment as it is put back', (_map, by) => {
            const table = dawnUnder(by)
            table.putBack()
            table.arrive()
            expect(table.at().x).toBeCloseTo(table.last.x)
            expect(table.at().scale).toBeCloseTo(table.stood.scale)
            const next = { x: table.stood.x + 40, y: table.stood.y }
            table.focus.slideTo(next)
            table.arrive()
            expect(table.at().x).toBeCloseTo(next.x)
            over(table)
            table.arrive()
            near(table.at(), { ...table.at(), ...table.stood })
        })

        it.each([120, 0])(
            'and the next charter, by its arrow, leaves the stop of the moment as it was: slid %i',
            (by) => {
                const table = dawnUnder(by)
                const next = table.focus.charterMap()
                assertExists(next, 'the next charter is placed')
                expect(next.most).toEqual(next.least)
                table.focus.standForCharter(next.from)
                table.arrive()
                table.putBack()
                table.arrive()
                expect(table.at().x).toBeCloseTo(table.last.x)
                over(table)
                table.arrive()
                near(table.at(), { ...table.at(), ...table.stood })
            }
        )

        it.each([120, 0])(
            'docs/hidden-information.md: and to the next seat the map stands at once at that stop: slid %i',
            (by) => {
                const table = dawnUnder(by)
                table.now.viewer = 'ben'
                table.putBack()
                expect(table.at().x).toBeCloseTo(table.last.x)
                expect(table.moves.at(-1)?.animate).toBe(false)
            }
        )

        it('and once it is over the map goes back to where it stood', () => {
            const table = dawnUnder(120)
            over(table)
            table.putBack()
            table.arrive()
            near(table.at(), { ...table.at(), ...table.stood })
        })
    }
)

describe('R-4.12 Contract, Card preview: a dawn begins under a charter read over the whole table', () => {
    const begun = () => {
        const table = tableOf('sideways')
        const stood = placeOf(table.at())
        table.focus.showWhole()
        table.arrive()
        table.read({ x: 0, y: 0 })
        table.pick.flying = true
        flushSync()
        table.focus.settle()
        const whole = table.at()
        table.focus.begin()
        table.arrive()
        expect(table.at()).toEqual(whole)
        expect(table.focus.shownScale()).toBeCloseTo(HeldScale)
        return { ...table, stood, whole }
    }

    it('and the map comes back at its size as the charter is put back', () => {
        const table = begun()
        const to = { x: table.stood.x + 60, y: table.stood.y }
        table.focus.slideTo(to)
        table.putBack()
        table.arrive()
        near(table.at(), { ...table.at(), ...to, scale: HeldScale })
        expect(table.focus.showMap()).toBe(false)
    })

    it('and with the dawn over by then the whole table is still up', () => {
        const table = begun()
        table.focus.slideTo({ x: table.stood.x + 60, y: table.stood.y })
        table.pick.flying = false
        flushSync()
        table.focus.settle()
        table.putBack()
        table.arrive()
        expect(table.at()).toEqual(table.whole)
    })
})

it('a slide that fails to stand leaves the next one its motion', () => {
    const table = tableOf()
    table.read({ x: 120, y: 0 })
    table.arrive()
    table.now.fails = true
    expect(() => table.focus.slideByHand({ x: 20, y: 0 })).toThrow('The view is gone')
    table.now.fails = false
    table.focus.standForCharter({ x: table.at().x + 60, y: table.at().y })
    expect(table.moves.at(-1)?.animate).toBe(true)
})
