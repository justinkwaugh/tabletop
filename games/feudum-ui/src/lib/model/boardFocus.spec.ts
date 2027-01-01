import { assertExists, type BoundingBox, type RectangleDimensions } from '@tabletop/common'
import type { HeldMap } from './heldMap.js'
import {
    GuildIds,
    HydratedFeudumGameState,
    StartingSpaceIds,
    type GuildId,
    type SpaceId
} from '@tabletop/feudum'
import { flushSync } from 'svelte'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { OpenPick } from '$lib/testing/openPick.svelte.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { FeudumHost } from '$lib/testing/sessionHarness.js'
import {
    DiscFrame,
    GuildAreaHeight,
    GuildAreas,
    GuildLens,
    GuildAreaWidth,
    guildBoardOn,
    MapArea,
    spaceGeometry,
    SpaceCentres,
    TableArea
} from '$lib/utils/boardGeometry.js'
import type { TableView } from '$lib/utils/tableView.js'
import {
    pilferTarget,
    type BoardOffer,
    type BoardTarget,
    type BoardTargetOffer
} from './boardOffer.js'
import { DeclinePress } from './chipPairs.js'
import { drawnPick } from './fightBoard.js'
import { litTargets } from './litBoxes.js'
import { ownChipBoxes, spaceChipBoxes } from './ownChips.js'
import { middleOf, overlapOf, squareAround } from './boxes.js'
import { TargetRoom, unionOfBoxes } from './packedChips.js'
import { PickedRise } from './pickLook.js'
import { viewAtRest } from './popupAtRest.js'
import type { PopupRoom } from './popupPlacement.js'
import { ChipHeight } from './chipSize.js'
import { payStands } from './payPlace.js'
import { guildStandOf, InPlace, type GuildSides, type GuildSlide } from './guildSlide.js'
import { chipLayout } from './chipLayout.js'
import { PieceFrame, shownOn } from './shownPieces.js'
import { spaceChips, standingRings } from './spaceChips.js'
import { BoardFocus } from './boardFocus.svelte.js'
import { CornerRowHeight, CornerRowWidth } from './viewEdges.js'
import { pickFrameOf, type MeetingFrame, type PickFrame } from './pickFrame.js'
import { coverBelowScaleOf, restScaleOf, zoomRowBandOf } from './restScale.js'
import type { BoardFocusSetting, BoardView } from './boardFocusSetting.js'
import { HeldScale } from './heldMap.js'

interface Focused {
    readonly rect: BoundingBox
    readonly maxScale: number
}
type Calls = { focused: Focused[]; asked: Parameters<BoardView['focusRect']>[]; fits: number }

const ScaledHeight = TableArea.height + zoomRowBandOf('upright')

function fakeView(): { view: BoardView; calls: Calls } {
    const calls: Calls = { focused: [], asked: [], fits: 0 }
    return {
        calls,
        view: {
            focusRect: (rect, options) => {
                calls.focused.push({ rect, maxScale: options.maxScale })
                calls.asked.push([rect, options])
            },
            fitToContent: () => {
                calls.fits += 1
            }
        }
    }
}

const Frame = 1.8

function focusOn(setting: Partial<BoardFocusSetting> = {}) {
    const { view, calls } = fakeView()
    const pick = new OpenPick()
    const focus = new BoardFocus({
        view: () => view,
        restScale: () => Frame,
        viewSize: () => ({ width: 0, height: 0 }),
        animate: () => false,
        pickFrame: pick.read,
        holds: pick.holds,
        flying: pick.flies,
        ...setting
    })
    return { focus, calls, pick }
}

function shownBy({ asked }: Calls, view: RectangleDimensions): TableView {
    const last = asked.at(-1)
    assertExists(last, 'the pick is framed')
    const [rect, options] = last
    const shown = viewAtRest({ rect, ...options }, view, { height: ScaledHeight, middled: false })
    assertExists(shown, 'the view shows the table')
    return shown
}

const inView = ({ x, y, width, height }: BoundingBox, shown: TableView): BoundingBox => ({
    x: (x - shown.x) * shown.scale,
    y: (y - shown.y) * shown.scale,
    width: width * shown.scale,
    height: height * shown.scale
})

const tableRect = ({ x, y, width, height }: BoundingBox): BoundingBox => ({
    x: x - TableArea.x,
    y: y - TableArea.y,
    width,
    height
})

const frameA: PickFrame = { key: 'a', rect: { x: 1, y: 2, width: 3, height: 4 } }
const frameB: PickFrame = { key: 'b', rect: { x: 5, y: 6, width: 7, height: 8 } }

function offerOf(...targets: BoardTarget[]): BoardOffer {
    return {
        targets: new Map(targets.map((target) => [target, { role: 'lit' as const }])),
        dimsRest: true
    }
}

function boardsBox(...guilds: GuildId[]): BoundingBox {
    const left = Math.min(...guilds.map((guild) => GuildAreas[guild].x))
    const top = Math.min(...guilds.map((guild) => GuildAreas[guild].y))
    const right = Math.max(...guilds.map((guild) => GuildAreas[guild].x + GuildAreaWidth))
    const bottom = Math.max(...guilds.map((guild) => GuildAreas[guild].y + GuildAreaHeight))
    return { x: left, y: top, width: right - left, height: bottom - top }
}

describe("Contract, Desk layout; Phone layout: the table opens fitted to the view's height", () => {
    it("rests at the height's fit, never past its own size, never below nought", () => {
        expect(restScaleOf({ width: 4000, height: TableArea.height / 2 })).toBeCloseTo(0.5)
        expect(restScaleOf({ width: 300, height: TableArea.height / 2 })).toBeCloseTo(0.5)
        expect(restScaleOf({ width: 0, height: 10_000 })).toBe(1)
        expect(restScaleOf({ width: 0, height: -20 })).toBe(0)
    })

    it('a phone held upright rests with the band under the table, at the height', () => {
        const upright = { width: 375, height: 420 }
        expect(restScaleOf(upright, 'upright')).toBeCloseTo(upright.height / ScaledHeight)
        expect(restScaleOf({ width: 900, height: 2000 }, 'upright')).toBeCloseTo(
            900 / TableArea.width
        )
    })

    it('held sideways the table is as large as an upright phone draws it, whatever the view’s size', () => {
        const upright = restScaleOf({ width: 343, height: 488 }, 'upright')
        expect(upright).toBeCloseTo(0.5036, 4)
        for (const view of [
            { width: 468, height: 210 },
            { width: 468, height: 311 },
            { width: 323, height: 181 },
            { width: 796, height: 311 }
        ]) {
            expect(restScaleOf(view, 'sideways')).toBe(0.5036)
        }
        // The width's fit.
        expect(restScaleOf({ width: 1800, height: 400 }, 'sideways')).toBeCloseTo(
            1800 / TableArea.width
        )
    })

    it('held sideways the whole table, zoomed out, stands clear above the zoom row', () => {
        for (const { width, height } of [
            { width: 468, height: 210 },
            { width: 468, height: 311 },
            { width: 323, height: 181 }
        ]) {
            const whole = Math.min(
                width / TableArea.width,
                height / (TableArea.height + zoomRowBandOf('sideways'))
            )
            expect(height - TableArea.height * whole).toBeGreaterThanOrEqual(CornerRowHeight)
        }
        expect(zoomRowBandOf('sideways')).toBe(210)
    })

    it("docs/game-ui-layout.md: the scaling wrapper rests at its cover fit below the height's fit, and at its whole fit where that is the height's", () => {
        // A 1096 by 544 desk view, narrower than the table: it rests at the height's fit, and pans
        // across.
        const desk = { width: 1096, height: 544 }
        const whole = Math.min(desk.width / TableArea.width, desk.height / TableArea.height)
        const cover = Math.max(desk.width / TableArea.width, desk.height / TableArea.height)
        expect(whole).toBeLessThan(coverBelowScaleOf(desk))
        expect(cover).toBeCloseTo(restScaleOf(desk))
        expect(restScaleOf(desk) / whole).toBeCloseTo(1.41, 1)
        // The height's fit.
        const wide = { width: 2000, height: 400 }
        const wideWhole = Math.min(wide.width / TableArea.width, wide.height / TableArea.height)
        expect(wideWhole).toBeGreaterThanOrEqual(coverBelowScaleOf(wide))
        expect(wideWhole).toBeCloseTo(restScaleOf(wide))
    })

    it("at rest the table fills the view's height, centred across it, the map cut at both sides", () => {
        const view = { width: 1096, height: 544 }
        const scale = restScaleOf(view)
        const left = (view.width - TableArea.width * scale) / 2
        expect(TableArea.height * scale).toBeCloseTo(view.height)
        expect(left).toBeLessThan(0)
        expect(left + (MapArea.x - TableArea.x) * scale).toBeLessThan(view.width / 2)
        expect(left + TableArea.width * scale).toBeGreaterThan(view.width)
    })
})

describe('Contract, Pick framing: a pick keeps the size the table rests at', () => {
    const small = { x: 1200, y: 400, width: 80, height: 80 }

    it.each([
        ['an upright phone', { width: 330, height: 488 }],
        ['a longer one', { width: 343, height: 517 }],
        ['one in full screen', { width: 359, height: 748 }]
    ])('%s: a small pick is no larger than at rest, an answer too', (_, view) => {
        const rest = restScaleOf(view, 'upright')
        const { focus, calls, pick } = focusOn({ restScale: () => rest, viewSize: () => view })
        pick.frame = { key: 'small', rect: small }
        focus.settle()
        expect(shownBy(calls, view).scale).toBeCloseTo(rest, 9)
    })

    it('a lit guild board and its ⌕ take a finger at an upright phone’s rest', () => {
        for (const view of [
            { width: 390, height: 581 },
            { width: 390, height: 700 }
        ]) {
            const rest = restScaleOf(view, 'upright')
            expect(GuildAreaHeight * rest).toBeGreaterThanOrEqual(44)
            expect(GuildLens.press * rest).toBeGreaterThanOrEqual(44)
        }
    })
})

describe('Contract, Pick framing: an upright phone slides to a pick, as little as it can', () => {
    const view = { width: 330, height: 488 }
    const rest = restScaleOf(view, 'upright')
    const width = view.width / rest
    const home = TableArea.x + (TableArea.width - width) / 2
    const Edge = 12 / rest
    const boxAt = (x: number, y = 400): BoundingBox => ({ x, y, width: 80, height: 80 })
    const frameOf = (
        key: string,
        rect: BoundingBox,
        frame: Partial<PickFrame> = {}
    ): PickFrame => ({
        key,
        rect,
        place: () => ({ anchors: [], lit: [{ box: rect, own: true }] }),
        ...frame
    })
    const upright = (setting: Partial<BoardFocusSetting> = {}) => {
        const table: { shown?: TableView } = {}
        const opened = focusOn({
            restScale: () => rest,
            viewSize: () => view,
            tableDrawn: () => ({ height: ScaledHeight, middled: false }),
            shown: () => table.shown,
            ...setting
        })
        const { focus, calls, pick } = opened
        const open = (frame: PickFrame | undefined) => {
            pick.frame = frame
            focus.settle()
        }
        const arrive = () => {
            table.shown = shownBy(calls, view)
            focus.viewStands()
        }
        focus.settle()
        table.shown = { x: home, y: TableArea.y, width, height: view.height / rest, scale: rest }
        focus.viewStands()
        return { ...opened, table, open, arrive }
    }

    it('moves nothing for a pick in view already', () => {
        const { calls, open } = upright()
        open(frameOf('near', boxAt(home + Edge)))
        const { x, y, scale } = shownBy(calls, view)
        expect(x).toBeCloseTo(home)
        expect(y).toBe(TableArea.y)
        expect(scale).toBeCloseTo(rest)
    })

    it.each([
        ['right', boxAt(home + width + 100), home + 100 + 80 + Edge],
        ['left', boxAt(home - 100), home - 100 - Edge]
    ])(
        'one past its %s comes 12 px inside that edge, the table’s head where it was',
        (_, box, to) => {
            const { calls, open } = upright()
            open(frameOf('far', box))
            expect(shownBy(calls, view).x).toBeCloseTo(to)
            expect(shownBy(calls, view).y).toBe(TableArea.y)
        }
    )

    it('one all but as wide as the view stands whole all the same, what is drawn beside it too', () => {
        const { calls, open } = upright()
        const piece = boxAt(home + 200)
        const tally = { ...piece, x: piece.x + 100, width: width - 100 - 8 / rest }
        const rect = { ...piece, width: width - 8 / rest }
        open(
            frameOf('wide', rect, {
                place: () => ({ anchors: [tally], lit: [{ box: piece, own: true }] })
            })
        )
        const { x, width: across } = inView(rect, shownBy(calls, view))
        expect(x).toBeGreaterThanOrEqual(2 - 1e-6)
        expect(x + across).toBeLessThanOrEqual(view.width - 2 + 1e-6)
    })

    describe('a popup that says where it stands, over a pick too wide for the view', () => {
        const popupAnchor = 'space:space.badlands.3'
        const { x, y } = SpaceCentres['space.badlands.3']
        const space = squareAround({ x, y }, TargetRoom)
        const stands = { x: -100, y: -150, width: 150, height: 110 }
        const left = x + 40 / rest - width
        const pawn = { x: left + 40 / rest, y, width: 54, height: 54 }

        const place =
            (anchors: readonly BoundingBox[], picked = pawn) =>
            () => ({
                anchors,
                picked: [picked],
                lit: [{ box: space, own: true }]
            })

        function asked(picked: BoundingBox = pawn) {
            const popup: { room?: PopupRoom } = {}
            const seen = upright({ popupRoom: () => popup.room })
            const { focus, table, open, calls, arrive } = seen
            const ways = (key = 'ways') =>
                frameOf(key, TableArea, { place: place([picked], picked) })
            const handLeaves = (corner: number) => {
                focus.handMoved()
                table.shown = {
                    x: corner,
                    y: TableArea.y,
                    width,
                    height: view.height / rest,
                    scale: rest
                }
            }
            const cornerNow = () => {
                arrive()
                return shownBy(calls, view).x
            }
            open(ways())
            arrive()
            handLeaves(left)
            return {
                ...seen,
                handLeaves,
                opens(key = 'ways asked') {
                    popup.room = { width: 150, height: 110, side: 'top', stands }
                    open(
                        frameOf(key, TableArea, {
                            place: place([space, picked], picked),
                            popupAnchor
                        })
                    )
                    return cornerNow()
                },
                closes(key?: string) {
                    popup.room = undefined
                    open(ways(key))
                    return cornerNow()
                }
            }
        }

        it('slides the map only until it is whole, and the picked piece stays in view', () => {
            const corner = asked().opens()
            // 50 px past the space, and 12 px inside the view's edge.
            expect((corner - left) * rest).toBeCloseTo(50 + 12 - 40)
            expect(corner).toBeLessThanOrEqual(pawn.x)
        })

        it('closed, the map goes back to where a hand had left it, three times over', () => {
            const { opens, closes } = asked()
            const open = opens()
            for (let time = 0; time < 3; time += 1) {
                expect(closes()).toBeCloseTo(left)
                expect(opens()).toBeCloseTo(open)
            }
        })

        it('with a way picked in it, the next pick goes on from where the map stood as it opened', () => {
            const slid = asked()
            slid.opens()
            expect(slid.closes('on')).toBeCloseTo(asked().closes('on'))
        })

        it('one that opens on the very pick a hand has slid slides it too, and the map goes back', () => {
            const { opens, closes, focus } = asked()
            const open = asked().opens()
            for (let time = 0; time < 2; time += 1) {
                expect(opens('ways')).toBeCloseTo(open)
                expect(closes()).toBeCloseTo(left)
                expect(focus.resting, 'the view is the hand’s again').toBe(false)
            }
        })

        it('one on the very pick a hand has zoomed moves nothing, nor does one a hand has slid under', () => {
            const zoomed = asked()
            const { shown } = zoomed.table
            assertExists(shown, 'the view shows the table')
            zoomed.table.shown = { ...shown, scale: 2 * rest }
            const { asked: before } = zoomed.calls
            const count = before.length
            zoomed.opens('ways')
            expect(zoomed.calls.asked).toHaveLength(count)

            const slid = asked()
            slid.handLeaves(slid.opens('ways') - 30)
            const after = slid.calls.asked.length
            slid.focus.settle()
            expect(slid.calls.asked).toHaveLength(after)
        })

        it('R-4.3-H3 a space a card is short at, with no popup, slides no map a hand has left', () => {
            const { open, calls } = asked()
            const before = calls.asked.length
            open(frameOf('ways', TableArea, { place: place([space]), popupAnchor, owes: true }))
            expect(calls.asked).toHaveLength(before)
        })

        it('one over a pick that keeps the view leaves it to the hand', () => {
            const { focus, open, calls } = asked()
            const before = calls.asked.length
            const keeps = { place: place([space, pawn]), keepsView: true as const }
            open(frameOf('ways', TableArea, { ...keeps, popupAnchor }))
            expect(focus.framed).toBeUndefined()
            open(frameOf('ways', TableArea, keeps))
            expect(focus.framed).toBeUndefined()
            expect(focus.resting).toBe(false)
            expect(calls.asked).toHaveLength(before)
        })

        it('a hand’s move under it stays as it closes', () => {
            const { opens, closes, handLeaves } = asked()
            handLeaves(opens() - 30)
            const by = asked()
            by.handLeaves(left + 22 / rest - 30)
            expect(closes('on')).toBeCloseTo(by.closes('on'))
        })
    })

    it('the next pick slides from where the last one left it, and closing gives the rest back', () => {
        const { calls, open, arrive } = upright()
        open(frameOf('far', boxAt(home + width + 100)))
        arrive()
        const { x } = shownBy(calls, view)
        open(frameOf('by it', boxAt(home + width)))
        expect(shownBy(calls, view).x).toBeCloseTo(x)
        const { fits } = calls
        open(undefined)
        expect(calls.fits).toBe(fits + 1)
    })

    it('one opened as the view goes back to the rest stands where it does from the rest', () => {
        const { calls, open, arrive, table } = upright()
        const pick = frameOf('near', boxAt(home + Edge))
        open(frameOf('far', boxAt(home + width + 100)))
        arrive()
        open(undefined)
        assertExists(table.shown, 'the view is on its way')
        table.shown = { ...table.shown, x: (table.shown.x + home) / 2 }
        open(pick)
        expect(shownBy(calls, view).x).toBeCloseTo(home)
    })

    it('a popup that asks for room slides it, and it comes back as that closes', () => {
        const popup: { room?: PopupRoom } = {}
        const { focus, calls, open, arrive } = upright({ popupRoom: () => popup.room })
        const { x, y } = SpaceCentres['space.desert.4']
        const rect = { x: x - 40, y: y - 40, width: 80, height: 80 }
        const pick = frameOf('asks', rect, { popupAnchor: 'space:space.desert.4' })
        open(pick)
        arrive()
        const before = shownBy(calls, view).x
        const stands = { x: -20, y: -190, width: 200, height: 150 }
        popup.room = { width: 200, height: 150, side: 'top', stands }
        focus.settle()
        const shown = shownBy(calls, view)
        expect((x - shown.x) * rest + stands.x + stands.width).toBeCloseTo(view.width - 12)
        arrive()
        popup.room = undefined
        focus.settle()
        expect(shownBy(calls, view).x).toBeCloseTo(before)
    })

    it('from a view a hand has moved it slides as little, at the rest’s size again', () => {
        const { focus, calls, open, table } = upright()
        table.shown = { x: home + 200, y: 300, width: width / 2, height: 300, scale: 2 * rest }
        focus.handMoved()
        const middle = home + 200 + width / 4
        open(frameOf('near', boxAt(middle)))
        const { x, scale } = shownBy(calls, view)
        expect(scale).toBeCloseTo(rest)
        expect(x + width / 2).toBeCloseTo(middle)
    })

    describe('Contract, Full screen: the hand’s strip lies over the view’s foot', () => {
        const full = { width: 330, height: 703 }
        const Strip = 179
        const scale = restScaleOf(full, 'upright')
        const across = full.width / scale
        const middle = TableArea.x + (TableArea.width - across) / 2
        const tableFoot = TableArea.y + TableArea.height
        const inFullScreen = () => {
            const table: { shown?: TableView; strip: number } = { strip: Strip }
            const opened = focusOn({
                restScale: () => scale,
                viewSize: () => full,
                tableDrawn: () => drawn(),
                handStrip: () => table.strip,
                shown: () => table.shown
            })
            const { focus, calls, pick } = opened
            const drawn = () => ({
                height: TableArea.height + Math.max(zoomRowBandOf('upright'), focus.footRoom),
                middled: true
            })
            const goesTo = () => {
                const [rect, options] = calls.asked.at(-1) ?? []
                assertExists(rect, 'the view is asked to go somewhere')
                assertExists(options, 'the view is asked to go somewhere')
                const shown = viewAtRest({ rect, ...options }, full, drawn())
                assertExists(shown, 'the view shows the table')
                return shown
            }
            const open = (frame: PickFrame | undefined) => {
                pick.frame = frame
                focus.settle()
            }
            focus.settle()
            table.shown = {
                x: middle,
                y: TableArea.y,
                width: across,
                height: full.height / scale,
                scale
            }
            focus.viewStands()
            const stands = () => {
                table.shown = goesTo()
                focus.viewStands()
            }
            return { ...opened, table, open, goesTo, stands }
        }
        const head = full.height - Strip

        it('a pick under it comes up until it is 12 px clear, at the rest’s size, and no further', () => {
            const { open, goesTo } = inFullScreen()
            const low = boxAt(middle + 100, tableFoot - 180)
            expect((low.y + low.height - TableArea.y) * scale).toBeGreaterThan(head)
            open(frameOf('low', low))
            const { y, height } = inView(low, goesTo())
            expect(y + height).toBeCloseTo(head - 12)
            expect(goesTo().x).toBeCloseTo(middle)
            expect(goesTo().scale).toBeCloseTo(scale)
        })

        it('one at the table’s foot brings that to the strip’s head, never past it', () => {
            const { open, goesTo } = inFullScreen()
            const last = boxAt(middle + 100, tableFoot - 84)
            open(frameOf('last', last))
            const { y, scale: size } = goesTo()
            expect((tableFoot - y) * size).toBeCloseTo(head)
        })

        it('one clear of it already moves nothing', () => {
            const { focus, open, goesTo } = inFullScreen()
            open(frameOf('high', boxAt(middle + 100)))
            expect(goesTo().x).toBeCloseTo(middle)
            expect(goesTo().y).toBe(TableArea.y)
            expect(focus.footRoom).toBe(0)
        })

        it('one larger than the strip leaves keeps what is picked clear of it', () => {
            const { open, goesTo } = inFullScreen()
            const picked = boxAt(middle + 100, tableFoot - 200)
            const lit = boxAt(middle + 100, TableArea.y)
            const rect = { ...lit, height: picked.y + picked.height - lit.y }
            const place = () => ({
                anchors: [picked],
                picked: [picked],
                lit: [{ box: lit, own: true }]
            })
            open(frameOf('tall', rect, { place }))
            const { y, height } = inView(picked, goesTo())
            expect(y + height).toBeLessThanOrEqual(head)
        })

        it('one wider than the view comes up no further than what it shows needs', () => {
            const { open, goesTo } = inFullScreen()
            const low = boxAt(middle + 100, tableFoot - 180)
            const far = boxAt(middle + across + 400, TableArea.y + 300)
            const rect = { ...low, y: far.y, width: far.x + far.width - low.x, height: 0 }
            const place = () => ({
                anchors: [low],
                picked: [low],
                lit: [low, far].map((box) => ({ box, own: true }))
            })
            open(frameOf('broad', rect, { place }))
            const { y, height } = inView(low, goesTo())
            expect(y + height).toBeCloseTo(head - 12)
        })

        it('it stays up while what the pick sent flies, then the table goes back down to its rest', () => {
            const { focus, pick, open, goesTo, stands } = inFullScreen()
            open(frameOf('low', boxAt(middle + 100, tableFoot - 200)))
            stands()
            const up = goesTo().y
            expect(up).toBeGreaterThan(TableArea.y)
            pick.flying = true
            open(undefined)
            expect(goesTo().y).toBe(up)
            expect(focus.footRoom).toBeGreaterThan(0)
            pick.flying = false
            focus.settle()
            expect(goesTo().y).toBe(TableArea.y)
            expect(goesTo().x).toBeCloseTo(middle)
            expect(goesTo().scale).toBeCloseTo(scale)
        })

        it('the band under the table goes once the table stands high enough, never on its way', () => {
            const { focus, open, stands } = inFullScreen()
            open(frameOf('low', boxAt(middle + 100, tableFoot - 200)))
            stands()
            const room = focus.footRoom
            expect(room).toBeGreaterThan(zoomRowBandOf('upright'))
            open(frameOf('high', boxAt(middle + 100)))
            expect(focus.footRoom, 'one pick to the next').toBe(room)
            open(undefined)
            expect(focus.footRoom, 'back to the rest').toBe(room)
            stands()
            expect(focus.footRoom).toBe(0)
        })

        it.each([
            { how: 'shrinks', strip: 90 },
            { how: 'goes', strip: 0 }
        ])(
            'a strip that $how under a pick cuts nothing off the band until the table stands',
            ({ strip }) => {
                const { focus, table, open, goesTo, stands } = inFullScreen()
                open(frameOf('low', boxAt(middle + 100, tableFoot - 200)))
                stands()
                const room = focus.footRoom
                expect(room).toBeGreaterThan(zoomRowBandOf('upright'))
                table.strip = strip
                expect(focus.footRoom, 'as it changes').toBe(room)
                open(undefined)
                expect(focus.footRoom, 'on its way down').toBe(room)
                expect(goesTo().y).toBe(TableArea.y)
                stands()
                expect(focus.footRoom).toBe(0)
            }
        )

        it.each([
            { when: 'as it lies there', strip: Strip },
            { when: 'before its table lies there', strip: 0 }
        ])(
            'Contract, Round end: a dawn’s step stands up over it as a pick does, $when',
            ({ strip }) => {
                const { focus, table, goesTo } = inFullScreen()
                table.strip = strip
                const y = tableFoot - head / scale
                focus.slideTo({ x: middle, y })
                expect(goesTo().y).toBeCloseTo(y)
                expect(goesTo().scale).toBeCloseTo(scale)
            }
        )

        it('a table that stands at its rest already is on its way nowhere', () => {
            const { focus, table, open } = inFullScreen()
            open(undefined)
            assertExists(table.shown, 'the table stands')
            const other = scale * 1.2
            table.shown = { ...table.shown, scale: other }
            expect(focus.shownScale()).toBe(other)
        })
    })

    it('chips that stand over another’s are packed into the view, as on a phone held sideways', () => {
        const restsAt = vi.fn<NonNullable<BoardFocusSetting['restsAt']>>()
        const { open } = upright({ restsAt })
        const rect = boxAt(home + 200)
        open(frameOf('crowded', rect, { at: () => rect, clear: (_, room) => room !== undefined }))
        const [scale, room] = restsAt.mock.lastCall ?? []
        expect(scale).toBeCloseTo(rest)
        expect(room?.width).toBeCloseTo(view.width - 24)
    })
})

describe('Contract, Guild and Feast: the boards come in over the map', () => {
    const upright = { width: 330, height: 358 }

    function brought(setting: Partial<BoardFocusSetting> = {}) {
        const slides: GuildSlide[] = []
        const sides: { now: GuildSides | undefined } = { now: { west: true, east: true } }
        const seen = focusOn({
            viewSize: () => upright,
            restScale: () => restScaleOf(upright, 'upright'),
            sidesIn: () => sides.now,
            slidesTo: (slide) => slides.push(slide),
            ...setting
        })
        return { ...seen, slides, sides }
    }

    it('the table takes its rest, and each side slides to the edge of what the view shows', () => {
        const { focus, calls, slides, pick } = brought()
        pick.frame = frameA
        focus.settle()
        const rest = restScaleOf(upright, 'upright')
        const across = upright.width / rest
        const left = TableArea.x + (TableArea.width - across) / 2
        expect(calls.fits).toBe(0)
        expect(calls.focused).toHaveLength(1)
        const [{ rect, maxScale }] = calls.focused
        expect(maxScale).toBeCloseTo(rest)
        expect(rect.x + rect.width / 2).toBeCloseTo(TableArea.width / 2)
        expect(rect.width).toBeCloseTo(across)
        expect(rect.height).toBe(TableArea.height)
        expect(slides.at(-1)?.west).toBeCloseTo(left - GuildAreas.merchant.x)
        expect(slides.at(-1)?.east).toBeCloseTo(GuildAreas.monk.x + GuildAreaWidth - left - across)
        expect(focus.boardsIn).toBe(true)
    })

    it('a view too narrow for its height to hold both sides frames the pick, the boards in place', () => {
        const tall = { width: 375, height: 720 }
        const { focus, calls, slides, pick, sides } = brought({
            viewSize: () => tall,
            restScale: () => restScaleOf(tall, 'upright')
        })
        pick.frame = frameA
        focus.settle()
        expect(focus.boardsIn).toBe(false)
        expect(slides.at(-1)).toEqual(InPlace)
        expect(calls.focused).toHaveLength(1)
        sides.now = { west: true, east: false }
        focus.settle()
        expect(focus.boardsIn).toBe(true)
    })

    it('an upright phone’s view, too narrow for both at the map’s size, holds them smaller, the table at its rest', () => {
        const phone = { width: 330, height: 488 }
        const stood: number[] = []
        const { focus, calls, slides, sides } = brought({
            viewSize: () => phone,
            restScale: () => restScaleOf(phone, 'upright'),
            boardsShrink: () => true,
            boardsAt: (size) => stood.push(size)
        })
        focus.settle()
        const rest = restScaleOf(phone, 'upright')
        expect(focus.boardsIn).toBe(true)
        expect(calls.focused[0]?.maxScale).toBeCloseTo(rest)
        expect(calls.focused[0]?.rect.width).toBeCloseTo(phone.width / rest)
        const size = 161 / (GuildAreaWidth * rest)
        expect(slides.at(-1)?.small?.west.size).toBeCloseTo(size)
        expect(slides.at(-1)?.small?.east.size).toBeCloseTo(size)
        expect(stood).toEqual([expect.closeTo(size)])
        sides.now = { west: true, east: false }
        focus.settle()
        expect(slides.at(-1)?.small).toBeUndefined()
        expect(stood.at(-1)).toBe(1)
        sides.now = undefined
        focus.settle()
        expect(focus.boardsIn).toBe(false)
        expect(slides.at(-1)).toEqual(InPlace)
    })

    describe('R-3.16.3 Contract, Feast: with meeting spaces lit', () => {
        const Tall = { width: 341, height: 445 }
        const boxAt = (x: number, y: number, width: number, height = 180): BoundingBox => ({
            x: x - width / 2,
            y: y - height / 2,
            width,
            height
        })
        const meeting = (key: string, ...boxes: BoundingBox[]): MeetingFrame => ({
            key,
            rect: unionOfBoxes(boxes),
            at: () => unionOfBoxes(boxes),
            clear: () => true,
            boxes: () => boxes
        })
        function met(view: RectangleDimensions, phone: boolean) {
            const shown: { now: TableView | undefined } = { now: undefined }
            const spaces: { now: MeetingFrame | undefined } = { now: undefined }
            const seen = brought({
                viewSize: () => view,
                meets: () => spaces.now,
                restScale: () => restScaleOf(view, phone ? 'upright' : undefined),
                desk: () => !phone,
                boardsShrink: () => phone,
                shown: () => shown.now
            })
            const now = () => {
                const [{ rect, maxScale }] = seen.calls.focused.slice(-1)
                const slide = seen.slides.at(-1) ?? InPlace
                return {
                    x: rect.x + TableArea.x,
                    y: rect.y + TableArea.y,
                    width: view.width / maxScale,
                    height: view.height / maxScale,
                    scale: maxScale,
                    boards: GuildIds.map((guild) =>
                        guildBoardOn(TableArea, guild, guildStandOf(slide, guild))
                    )
                }
            }
            const open = (key: string, ...boxes: BoundingBox[]) => {
                seen.pick.frame = { ...frameA, key }
                spaces.now = meeting(key, ...boxes)
                seen.focus.settle()
                return now()
            }
            return { ...seen, shown, spaces, now, open }
        }
        const clear = (
            box: BoundingBox,
            { x, width, boards }: ReturnType<ReturnType<typeof met>['now']>
        ) =>
            box.x >= x - 0.01 &&
            box.x + box.width <= x + width + 0.01 &&
            boards.every((board) => overlapOf(board, box) === 0)

        it.each([
            { where: 'low', y: 690 },
            { where: 'high', y: 230 }
        ])(
            '$where on the map: in an upright phone’s middle, clear of smaller boards, the map its size',
            ({ y }) => {
                const { open } = met(Tall, true)
                const box = boxAt(1600, y, 285)
                const at = open('one', box)
                expect(at.scale).toBeCloseTo(restScaleOf(Tall, 'upright'))
                expect(at.x + at.width / 2).toBeCloseTo(1600)
                expect(clear(box, at)).toBe(true)
                const foot = Math.max(...at.boards.map((board) => board.y + board.height))
                expect((foot - at.y) * at.scale).toBeLessThanOrEqual(0.6 * Tall.height)
            }
        )

        it('a desk’s boards keep the map’s size, and the table slides only as far as clears it', () => {
            const { open } = met({ width: 1096, height: 630 }, false)
            const inside = boxAt(1250, 300, 200)
            const rest = open('middle', inside)
            expect(rest.x + rest.width / 2).toBeCloseTo(TableArea.x + TableArea.width / 2)
            const aside = boxAt(504, 420, 100)
            const at = open('aside', aside)
            expect(clear(aside, at)).toBe(true)
            expect(at.boards[0].width).toBeCloseTo(GuildAreaWidth)
        })

        it('a tablet too narrow for both sides has them small too, and a plain pick there none', () => {
            const upright = { width: 424, height: 581 }
            const { open, focus, pick, spaces } = met(upright, false)
            const box = boxAt(1182, 690, 130)
            const at = open('one', box)
            expect(focus.boardsIn).toBe(true)
            expect(at.scale).toBeCloseTo(restScaleOf(upright))
            expect(at.x + at.width / 2).toBeCloseTo(1182)
            expect(clear(box, at)).toBe(true)
            for (const board of at.boards) {
                expect(board.x).toBeGreaterThanOrEqual(at.x - 0.01)
                expect(board.x + board.width).toBeLessThanOrEqual(at.x + at.width + 0.01)
            }
            pick.frame = frameA
            spaces.now = undefined
            focus.settle()
            expect(focus.boardsIn).toBe(false)
        })

        it('an upright phone’s full screen has them small too, and a plain pick there none', () => {
            const view = { width: 359, height: 703 }
            const scale = restScaleOf(view, 'upright')
            const box = boxAt(1182, 690, 130)
            const { focus, pick, calls, slides } = brought({
                viewSize: () => view,
                restScale: () => scale,
                meets: () => (pick.frame === frameA ? meeting('one', box) : undefined),
                boardsShrink: () => false
            })
            pick.frame = frameA
            focus.settle()
            expect(focus.boardsIn).toBe(true)
            const [{ rect, maxScale }] = calls.focused.slice(-1)
            expect(maxScale).toBeCloseTo(scale)
            expect(rect.x + TableArea.x + rect.width / 2).toBeCloseTo(1182)
            const boards = GuildIds.map((guild) =>
                guildBoardOn(TableArea, guild, guildStandOf(slides.at(-1) ?? InPlace, guild))
            )
            expect(boards.filter((board) => overlapOf(board, box) > 0)).toEqual([])
            pick.frame = frameB
            focus.settle()
            expect(focus.boardsIn).toBe(false)
        })

        it('in full screen a chip under the hand’s strip has the room over it, and nothing moves for it', () => {
            const view = { width: 359, height: 703 }
            const scale = restScaleOf(view, 'upright')
            const strip = { now: 180 }
            const first = boxAt(1182, 520, 130)
            const low = (y: number) => boxAt(1290, y, 180)
            const spaces: MeetingFrame = {
                ...meeting('two', first, low(720)),
                boxes: (_, room) => [first, low(room ? 640 : 720)]
            }
            const restsAt = vi.fn<NonNullable<BoardFocusSetting['restsAt']>>()
            const { focus, pick, calls, slides } = brought({
                viewSize: () => view,
                restScale: () => scale,
                meets: () => spaces,
                handStrip: () => strip.now,
                boardsShrink: () => false,
                restsAt
            })
            pick.frame = frameA
            focus.settle()
            const [{ rect }] = calls.focused.slice(-1)
            const room = restsAt.mock.lastCall?.[1]
            expect(room?.height).toBeCloseTo(view.height - strip.now)
            expect(room?.at?.x).toBeCloseTo(rect.x + TableArea.x)
            expect(room?.at?.y).toBe(TableArea.y)
            const slid = slides.at(-1)
            strip.now = 0
            focus.settle()
            expect(restsAt.mock.lastCall?.[1]).toBeUndefined()
            expect(calls.focused.at(-1)?.rect).toEqual(rect)
            expect(slides.at(-1)).toEqual(slid)
        })

        it('a table drawn anew under a grown board has them, and the map, as before', () => {
            const box = boxAt(1600, 230, 285)
            const before = met(Tall, true).open('one', box)
            const anew = met(Tall, true)
            anew.pick.grown = 'merchant'
            expect(anew.open('one', box)).toEqual(before)
        })

        it('no side’s width is kept from a pick made sideways: a later upright frame has its whole view', () => {
            const framed = (sidewaysFirst: boolean) => {
                const on = { sideways: sidewaysFirst }
                const spaces: { now: MeetingFrame | undefined } = { now: undefined }
                const seen = brought({
                    viewSize: () => (on.sideways ? { width: 468, height: 210 } : Tall),
                    restScale: () => (on.sideways ? HeldScale : restScaleOf(Tall, 'upright')),
                    held: () =>
                        on.sideways ? { scale: HeldScale, actions: 1, pawns: [] } : undefined,
                    meets: () => spaces.now,
                    boardsShrink: () => !on.sideways
                })
                if (sidewaysFirst) {
                    seen.pick.frame = frameA
                    spaces.now = meeting('one', boxAt(1182, 690, 285))
                    seen.focus.settle()
                    expect(seen.focus.boardsIn).toBe(true)
                    on.sideways = false
                    seen.focus.viewRefitted()
                }
                spaces.now = undefined
                seen.sides.now = undefined
                const lit = boxAt(1900, 400, 600)
                seen.pick.frame = {
                    key: 'move',
                    rect: lit,
                    at: () => lit,
                    clear: () => true,
                    place: () => ({ anchors: [lit], picked: [], lit: [] })
                }
                seen.focus.settle()
                return seen.calls.focused.at(-1)
            }
            expect(framed(true)).toEqual(framed(false))
        })

        it('a board grown keeps them, and the map, where they stand', () => {
            const { open, now, pick, focus } = met(Tall, true)
            const before = open('one', boxAt(1600, 230, 285))
            pick.grown = 'merchant'
            pick.frame = frameB
            focus.settle()
            expect(now()).toEqual(before)
        })

        it('a hand slides the map to a space out of sight, under boards that keep to the view', () => {
            const { open, now, focus, shown, slides, calls, pick } = met(Tall, true)
            const far = boxAt(1900, 230, 213)
            const before = open('two', boxAt(1180, 690, 285), far)
            expect(focus.unseen).toHaveLength(1)
            expect(focus.boardColumns.right?.wide).toBeGreaterThan(0)
            expect(focus.boardsHold).toBe(false)
            focus.handMoved()
            const asked = calls.focused.length
            focus.settle()
            expect(calls.focused, 'nothing pulls it back').toHaveLength(asked)
            shown.now = { ...before, x: 1450 }
            focus.boardsKeepTo(shown.now)
            const west = guildBoardOn(
                TableArea,
                'merchant',
                guildStandOf(slides.at(-1) ?? InPlace, 'merchant')
            )
            expect(west.x).toBeCloseTo(1450)
            focus.handRests()
            const after = now()
            expect(clear(far, after)).toBe(true)
            expect(after.x).toBeGreaterThan(1450)
            expect(focus.unseen).toHaveLength(1)
            pick.grown = 'merchant'
            pick.frame = frameB
            focus.settle()
            expect(now()).toEqual(after)
            pick.grown = undefined
            pick.frame = { ...frameA, key: 'two' }
            focus.settle()
            expect(now()).toEqual(after)
        })
    })

    it('a desk slides them at its own rest', () => {
        const desk = { width: 1096, height: 630 }
        const { focus, slides } = brought({
            viewSize: () => desk,
            restScale: () => restScaleOf(desk),
            desk: () => true
        })
        focus.settle()
        const across = desk.width / restScaleOf(desk)
        expect(slides.at(-1)?.west).toBeCloseTo(
            TableArea.x + (TableArea.width - across) / 2 - GuildAreas.merchant.x
        )
    })

    it('they stand while what the pick sent flies, then go back as the rest does', () => {
        const { focus, calls, slides, sides, pick } = brought()
        pick.frame = frameA
        focus.settle()
        pick.flying = true
        sides.now = undefined
        pick.frame = undefined
        focus.settle()
        expect(slides).toHaveLength(1)
        expect(focus.boardsIn).toBe(true)
        pick.flying = false
        focus.settle()
        expect(slides.at(-1)).toEqual({ west: 0, east: 0 })
        expect(focus.boardsIn).toBe(false)
        expect(calls.fits).toBe(1)
    })
})

describe('R-3.7 a pick frames once, and a hand clears it', () => {
    it('frames a lit set only when it is new: a hand’s pan stays until the lit set changes', () => {
        const { focus, pick } = focusOn()
        pick.frame = frameA
        expect(focus.framed).toBe(frameA)
        focus.handMoved()
        pick.frame = { ...frameA }
        expect(focus.framed).toBeUndefined()
        pick.frame = frameB
        expect(focus.framed).toBe(frameB)
    })

    it('settling frames a pick at the rest’s scale, and with no pick the table rests whole', () => {
        const { focus, calls, pick } = focusOn()
        pick.frame = frameA
        focus.settle()
        expect(calls.focused).toEqual([{ rect: tableRect(frameA.rect), maxScale: Frame }])
        pick.frame = undefined
        focus.settle()
        expect(calls.fits).toBe(1)
    })

    it('a hand pan clears the framing: closing moves nothing', () => {
        const { focus, calls, pick } = focusOn()
        pick.frame = frameA
        focus.handMoved()
        expect(focus.framed).toBeUndefined()
        expect(focus.resting).toBe(false)
        pick.frame = undefined
        focus.settle()
        expect(calls.focused).toHaveLength(0)
        expect(calls.fits).toBe(0)
    })

    it('a pick that framed the view gives the rest back when it closes untouched, though a hand moved the view before it', () => {
        const { focus, calls, pick } = focusOn()
        focus.handMoved()
        expect(focus.resting).toBe(false)
        pick.frame = frameA
        focus.settle()
        expect(calls.focused).toHaveLength(1)
        pick.frame = undefined
        focus.settle()
        expect(focus.resting).toBe(true)
        expect(calls.fits).toBe(1)
    })

    it('a hand move with no pick open stays where the hand left it', () => {
        const { focus, calls, pick } = focusOn()
        pick.frame = frameA
        focus.settle()
        pick.frame = undefined
        focus.settle()
        expect(calls.fits).toBe(1)
        focus.handMoved()
        focus.settle()
        expect(focus.resting).toBe(false)
        expect(calls.fits).toBe(1)
        expect(calls.focused).toHaveLength(1)
    })

    it('a grown guild holds the frame it grew with: a new lit set, or none, moves nothing', () => {
        const { focus, calls, pick } = focusOn()
        pick.frame = frameA
        pick.grown = 'merchant'
        expect(focus.framed).toBe(frameA)
        focus.settle()
        pick.frame = undefined
        expect(focus.framed).toBe(frameA)
        pick.frame = frameB
        expect(focus.framed).toBe(frameA)
        focus.settle()
        expect(calls.fits).toBe(0)
        expect(calls.focused.map(({ rect }) => rect)).toEqual([
            tableRect(frameA.rect),
            tableRect(frameA.rect)
        ])
    })

    it('the hold ends when the grow closes, and a swap takes the frame it grows with', () => {
        const { focus, pick } = focusOn()
        pick.frame = frameA
        pick.grown = 'merchant'
        expect(focus.framed).toBe(frameA)
        pick.frame = frameB
        pick.grown = 'alchemist'
        expect(focus.framed).toBe(frameB)
        pick.frame = frameA
        expect(focus.framed).toBe(frameB)
        pick.grown = undefined
        expect(focus.framed).toBe(frameA)
    })

    it('a hand move while a guild is grown stays: the staged pick reframes nothing', () => {
        const { focus, calls, pick } = focusOn()
        pick.frame = frameA
        pick.grown = 'merchant'
        expect(focus.framed).toBe(frameA)
        focus.handMoved()
        pick.frame = undefined
        expect(focus.framed).toBeUndefined()
        focus.settle()
        expect(calls.fits).toBe(0)
        expect(calls.focused).toHaveLength(0)
    })

    it('a frame in board units is focused from the table’s corner, where the drawn table starts', () => {
        const { focus, calls, pick } = focusOn()
        pick.frame = { key: 'c', rect: { x: 500, y: 300, width: 100, height: 80 } }
        focus.settle()
        expect(calls.focused[0]?.rect).toEqual({
            x: 500 - TableArea.x,
            y: 300 - TableArea.y,
            width: 100,
            height: 80
        })
    })

    it('settling keeps a framing framed, as the view’s size changes', () => {
        const { focus, calls, pick } = focusOn()
        pick.frame = frameA
        focus.settle()
        focus.settle()
        expect(calls.focused).toHaveLength(2)
        expect(calls.focused[1]?.rect).toEqual(tableRect(frameA.rect))
        expect(calls.fits).toBe(0)
    })

    /** 36 px toggles, their press areas 4 px past them. */
    const CornerRow = 40

    it('a phone frame keeps the corner row’s height clear at the view’s foot', () => {
        expect(CornerRowHeight).toBe(CornerRow)
    })

    it('on a phone held upright the frame stands whole above the corner row', () => {
        const view = { width: 330, height: 501 }
        const { focus, calls, pick } = focusOn({ restScale: () => 1, viewSize: () => view })
        const rect = { x: 900, y: 460, width: 200, height: 300 }
        pick.frame = { key: 'c', rect }
        focus.settle()
        const { x, y, width, height } = inView(rect, shownBy(calls, view))
        expect(Math.min(x, y)).toBeGreaterThanOrEqual(12 - 1e-6)
        expect(x + width).toBeLessThanOrEqual(view.width - 12 + 1e-6)
        expect(y + height).toBeLessThanOrEqual(view.height - 12 - CornerRow + 1e-6)
    })

    it('Contract, Playing a card: held upright, the frame stands above a Tax’s scroll', () => {
        const view = { width: 330, height: 488 }
        const foot = 184
        const { focus, calls, pick } = focusOn({
            restScale: () => 1,
            viewSize: () => view,
            scrollRoom: () => ({ foot, head: foot, strip: 0 })
        })
        const rect = { x: 900, y: 300, width: 220, height: 200 }
        pick.frame = { key: 'k', rect }
        focus.settle()
        const { y, height } = inView(rect, shownBy(calls, view))
        expect(y).toBeGreaterThanOrEqual(12 - 1e-6)
        expect(y + height).toBeLessThanOrEqual(view.height - foot - 12 + 1e-6)
    })

    describe('Contract, Playing a card: a Tax’s scroll and a Knight that stands low', () => {
        const view = { width: 330, height: 488 }
        const low = { x: 900, y: 700, width: 180, height: 120 }
        const high = { ...low, y: 200 }
        const scrolled = (setting: Partial<BoardFocusSetting> = {}) =>
            focusOn({
                restScale: () => 1,
                viewSize: () => view,
                scrollRoom: () => ({ foot: 184, head: 148, strip: 0 }),
                ...setting
            })
        const placeOf = (calls: Calls, box: BoundingBox) => {
            const { y, height } = inView(box, shownBy(calls, view))
            return { top: y, foot: y + height }
        }

        it('the scroll goes to the view’s head where its foot would slide the table off its own', () => {
            const { focus, calls, pick } = scrolled()
            pick.frame = { key: 'k', rect: low }
            focus.settle()
            expect(focus.scrollEnd).toBe('head')
            expect(placeOf(calls, low).top).toBeGreaterThanOrEqual(148)
            expect(placeOf(calls, low).foot).toBeLessThanOrEqual(view.height - CornerRowHeight)
            expect(placeOf(calls, TableArea).foot).toBeGreaterThanOrEqual(view.height - 1e-9)
        })

        it('it stays at the head while the answer flies, and the next scroll starts at the foot', () => {
            let open = true
            const { focus, pick } = scrolled({
                scrollRoom: () => (open ? { foot: 184, head: 148, strip: 0 } : undefined)
            })
            pick.frame = { key: 'k', rect: low }
            focus.settle()
            pick.flying = true
            pick.frame = undefined
            focus.settle()
            expect(focus.scrollEnd).toBe('head')
            focus.handMoved()
            focus.settle()
            expect(focus.scrollEnd).toBe('head')
            open = false
            focus.settle()
            expect(focus.scrollEnd).toBe('foot')
            open = true
            pick.flying = false
            pick.frame = { key: 'other', rect: high }
            focus.settle()
            expect(focus.scrollEnd).toBe('foot')
        })

        it('under a scroll at the head, a Knight framed alone stands clear of the zoom row', () => {
            const { focus, calls, pick } = scrolled()
            const height = 280
            const knight = {
                x: 900,
                y: TableArea.y + TableArea.height - 60 - height,
                width: 200,
                height
            }
            pick.frame = {
                key: 'k',
                rect: knight,
                at: () => TableArea,
                place: () => ({ anchors: [knight], lit: [{ box: knight, own: true }] })
            }
            focus.settle()
            expect(focus.scrollEnd).toBe('head')
            const { top, foot } = placeOf(calls, knight)
            expect(top).toBeGreaterThanOrEqual(148)
            expect(foot).toBeLessThanOrEqual(view.height - CornerRowHeight)
        })

        it('a scroll too tall for the Knight’s chips still leaves the Knight above it', () => {
            const foot = 350
            const { focus, calls, pick } = scrolled({
                scrollRoom: () => ({ foot, head: 314, strip: 0 })
            })
            pick.frame = {
                key: 'k',
                rect: high,
                at: () => ({ ...high, y: high.y - 900, height: high.height + 900 }),
                place: () => ({ anchors: [high], lit: [{ box: high, own: true }] })
            }
            focus.settle()
            const { top, foot: knightFoot } = placeOf(calls, high)
            expect(top).toBeGreaterThanOrEqual(-1e-6)
            expect(knightFoot).toBeLessThanOrEqual(view.height - foot + 1e-6)
        })
    })

    it.each(['top', 'right'] as const)(
        'Contract, Pick conventions: a popup with no side clear asks the frame for its room, %s of it',
        (side) => {
            const view = { width: 330, height: 488 }
            const room = { width: 120, height: 100, side }
            const { focus, calls, pick } = focusOn({
                restScale: () => 1,
                viewSize: () => view,
                popupRoom: () => room
            })
            const rect = { x: 1300, y: 400, width: 100, height: 60 }
            pick.frame = { key: 'k', rect }
            focus.settle()
            const { x, y, width } = inView(rect, shownBy(calls, view))
            if (side === 'top') {
                expect(y - 12).toBeGreaterThanOrEqual(room.height + 8 - 1e-6)
            } else {
                expect(view.width - 12 - x - width).toBeGreaterThanOrEqual(room.width + 8 - 1e-6)
            }
        }
    )

    it('Contract, Pick conventions: where the table ends close over the space, the room is under it', () => {
        const view = { width: 330, height: 488 }
        const room = { width: 300, height: 238, side: 'top' } as const
        const { focus, calls, pick } = focusOn({
            restScale: () => 1,
            viewSize: () => view,
            popupRoom: () => room
        })
        const rect = { x: 1046, y: 180, width: 144, height: 150 }
        pick.frame = { key: 'k', rect }
        focus.settle()
        const shown = shownBy(calls, view)
        const { y, height } = inView(rect, shown)
        expect(y).toBeGreaterThanOrEqual(12)
        expect(view.height - 12 - 40 - y - height).toBeGreaterThanOrEqual(room.height + 8 - 1e-6)
        expect(shown.y).toBeGreaterThanOrEqual(TableArea.y)
    })

    it('Contract, Pick conventions: a popup’s room over a space that stands low keeps the table under the view', () => {
        const view = { width: 330, height: 488 }
        const room = { width: 300, height: 100, side: 'top' } as const
        const { focus, calls, pick } = focusOn({
            restScale: () => 1,
            viewSize: () => view,
            popupRoom: () => room
        })
        const tableFoot = TableArea.y + TableArea.height
        const rect = { x: 1046, y: tableFoot - 210, width: 144, height: 150 }
        pick.frame = { key: 'k', rect }
        focus.settle()
        const shown = shownBy(calls, view)
        expect(shown.y + shown.height).toBeLessThanOrEqual(tableFoot + 1e-6)
        const { x, y, height } = inView(rect, shown)
        expect(y).toBeGreaterThanOrEqual(12 + room.height + 8 - 1e-6)
        const foot = x >= CornerRowWidth ? view.height : view.height - CornerRowHeight
        expect(y + height).toBeLessThanOrEqual(foot - 12 + 1e-6)
    })

    it('R-3.3, R-4.4-H1 the box of a tile that paid stays where it stands once its space is asked about no more', () => {
        const view = { width: 330, height: 488 }
        const Rest = view.height / TableArea.height
        const stands = payStands({ view, hold: 'upright', plate: 260, presses: () => 6 })
        const { focus, pick } = focusOn({
            restScale: () => Rest,
            desk: () => true,
            viewSize: () => view,
            payStands: () => stands
        })
        const { x, y } = SpaceCentres['space.mountain.1']
        const rect = { x: x - 300, y: y - 40, width: 340, height: 80 }
        pick.frame = { key: 'asked', rect, popupAnchor: 'space:space.mountain.1' }
        focus.settle()
        expect(focus.pay?.stand.at).toBe('left')
        pick.frame = { key: 'answered', rect }
        focus.settle()
        expect(focus.pay?.stand.at).toBe('left')
    })

    it('R-4.3.3, R-4.10.1 the box of the tiles that feed takes the place that leaves the hungry pawns clear, and keeps it, the view with it, as they are answered and under a raised writ', () => {
        const view = { width: 330, height: 488 }
        const Rest = view.height / TableArea.height
        const stands = payStands({
            view,
            hold: 'upright',
            plate: 260,
            presses: () => 2,
            feeding: { asked: { feeds: 2, others: 0 } }
        })
        let drawn = stands
        const { focus, pick, calls } = focusOn({
            restScale: () => Rest,
            viewSize: () => view,
            tableDrawn: () => ({ height: ScaledHeight, middled: false }),
            payStands: () => drawn,
            feedStands: () => stands
        })
        const { x, y } = SpaceCentres['space.mountain.1']
        const rect = { x: x - 300, y: y - 40, width: 340, height: 80 }
        const covers: (BoundingBox | undefined)[] = []
        const [right] = stands
        const standsIn = (_: TableView, covered?: BoundingBox) => {
            covers.push(covered)
            const clear = covered !== undefined && covered.x !== right.box.x
            return { clear, hidden: 0, cost: clear ? 0 : 100 }
        }
        pick.frame = { key: 'feeding', rect, standsIn }
        focus.settle()
        expect(covers).toContainEqual(right.box)
        expect(focus.pay?.stand.at).toBe('left')
        const taken = calls.focused.length
        pick.frame = {
            key: 'feeding',
            rect,
            standsIn: () => ({ clear: false, hidden: 0, cost: 1 })
        }
        focus.settle()
        drawn = []
        focus.settle()
        drawn = stands
        focus.settle()
        expect(focus.pay?.stand.at).toBe('left')
        expect(calls.focused).toHaveLength(taken)
    })

    it.each([
        ['past the view’s left', { x: -240, y: 40, width: 200, height: 150 }],
        ['past its right', { x: 100, y: 40, width: 200, height: 150 }],
        ['in view already', { x: -100, y: 40, width: 200, height: 150 }]
    ])(
        'Contract, Setup: a popup that says where it stands, %s, slides the table as little as shows it whole',
        (_where, stands) => {
            const view = { width: 330, height: 660 }
            const Rest = 0.6
            const window = (room?: PopupRoom) => {
                const { focus, calls, pick } = focusOn({
                    restScale: () => Rest,
                    desk: () => true,
                    viewSize: () => view,
                    popupRoom: () => room
                })
                const { x, y } = SpaceCentres['space.forest.3']
                const rect = { x: x - 40, y: y - 40, width: 80, height: 80 }
                pick.frame = { key: 'k', rect, popupAnchor: 'space:space.forest.3' }
                focus.settle()
                const focused = calls.focused[0]?.rect
                assertExists(focused, 'the pick is framed')
                return { width: focused.width, at: (x - TableArea.x - focused.x) * Rest }
            }
            const before = window()
            const after = window({ width: 200, height: 150, side: 'top', stands })
            expect(after.width).toBeCloseTo(before.width)
            const fits = (at: number) =>
                at + stands.x >= 12 - 1e-6 && at + stands.x + stands.width <= view.width - 12 + 1e-6
            expect(fits(after.at)).toBe(true)
            if (fits(before.at)) {
                expect(after.at).toBeCloseTo(before.at)
            } else {
                expect(
                    Math.min(
                        Math.abs(after.at + stands.x - 12),
                        Math.abs(after.at + stands.x + stands.width - view.width + 12)
                    )
                ).toBeLessThan(1e-6)
            }
        }
    )

    it('an unmeasured view takes the frame as it stands', () => {
        const { focus, calls, pick } = focusOn({ viewSize: () => ({ width: 0, height: 0 }) })
        pick.frame = frameA
        focus.settle()
        expect(calls.focused[0]?.rect).toEqual(tableRect(frameA.rect))
    })

    it('a frame reaches no offer: it reads the view only', () => {
        const focusRect = vi.fn()
        const view = { focusRect, fitToContent: vi.fn() }
        const pick = new OpenPick()
        const focus = new BoardFocus({
            view: () => view,
            restScale: () => Frame,
            viewSize: () => ({ width: 390, height: 600 }),
            animate: () => false,
            pickFrame: pick.read
        })
        pick.frame = frameA
        flushSync(() => focus.settle())
        expect(focusRect).toHaveBeenCalledOnce()
    })
})

describe('Contract, Pick framing: a frame whose chips keep their size on screen', () => {
    it('moves the view once, its chips sized for the rest', () => {
        const view = { width: 330, height: 488 }
        const rest = restScaleOf(view, 'upright')
        const asked: number[] = []
        const rests: number[] = []
        const { focus, calls, pick } = focusOn({
            viewSize: () => view,
            restScale: () => rest,
            restsAt: (scale) => rests.push(scale)
        })
        /** Three pilfers and their crosses, in px at any scale. */
        const at = (scale: number): BoundingBox => {
            asked.push(scale)
            return {
                x: 1000 - 163 / scale / 2,
                y: 500 - 152 / scale,
                width: 163 / scale,
                height: 152 / scale + 120
            }
        }
        pick.frame = { key: 'pilfers', rect: TableArea, at }
        focus.settle()
        expect(calls.focused).toHaveLength(1)
        expect(rests).toEqual([rest])
        expect(new Set(asked)).toEqual(new Set([rest]))
        const { x, y, width, height } = inView(at(rest), shownBy(calls, view))
        expect(x).toBeGreaterThanOrEqual(12 - 1e-6)
        expect(x + width).toBeLessThanOrEqual(view.width - 12 + 1e-6)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(y + height).toBeLessThanOrEqual(view.height - 12 - CornerRowHeight + 1e-6)
    })
})

describe('Contract, Pick framing: no pick draws the table smaller than it rests', () => {
    const upright = { width: 330, height: 366 }
    const box = (x: number, y = 450) => ({ x, y, width: 100, height: 100 })
    const wide = (frame: Partial<PickFrame> = {}): PickFrame => ({
        key: 'far apart',
        rect: { x: 500, y: 400, width: 1700, height: 200 },
        at: () => ({ x: 500, y: 400, width: 1700, height: 200 }),
        clear: () => true,
        ...frame
    })
    const framed = (frame: PickFrame, view: { width: number; height: number }) => {
        const rest = restScaleOf(view, 'upright')
        const sizes: number[] = []
        const { focus, calls, pick } = focusOn({
            restScale: () => rest,
            viewSize: () => view,
            restsAt: (scale) => sizes.push(scale)
        })
        pick.frame = frame
        focus.settle()
        const { x, width, scale } = shownBy(calls, view)
        const shown = { left: x, right: x + width }
        return { rest, scale, shown, sizes }
    }

    it('a phone held upright keeps the rest’s scale for a pick too wide for it', () => {
        const rect = { ...TableArea }
        const place = () => ({ anchors: [box(600)], lit: [{ box: box(1800), own: true }] })
        const { rest, scale, sizes } = framed(wide({ rect, at: () => rect, place }), upright)
        expect(scale).toBeCloseTo(rest, 6)
        expect(sizes).toEqual([rest])
    })

    it('it stands where what is picked is in view, with as many of its targets as it can hold', () => {
        const place = () => ({
            anchors: [box(600)],
            lit: [
                { box: box(900), own: true },
                { box: box(2100), own: false }
            ]
        })
        const { shown } = framed(wide({ place }), upright)
        expect(shown.left).toBeLessThanOrEqual(600)
        expect(shown.right).toBeGreaterThanOrEqual(1000)
    })

    it('turns to an open popup’s target, but not under a hand', () => {
        const { focus, calls, pick } = focusOn({
            viewSize: () => upright,
            restScale: () => 0.45
        })
        const near = { x: 500, y: 400, width: 100, height: 100 }
        const far = squareAround(SpaceCentres['space.desert.5'], DiscFrame / 2)
        const wide = { x: 500, y: 400, width: 1200, height: 400 }
        const shown = (anchor: BoundingBox): PickFrame => ({
            key: 'wide',
            rect: wide,
            at: () => wide,
            place: () => ({ anchors: [anchor], lit: [] })
        })
        const holds = (box: BoundingBox) => {
            const { x, width } = shownBy(calls, upright)
            return x <= box.x && x + width >= box.x + box.width
        }
        pick.frame = shown(near)
        focus.settle()
        expect(holds(near)).toBe(true)
        pick.frame = { ...shown(far), popupAnchor: 'space:space.desert.5' }
        focus.settle()
        expect(holds(far)).toBe(true)
        focus.handMoved()
        const moves = calls.focused.length
        pick.frame = shown(near)
        focus.settle()
        expect(calls.focused).toHaveLength(moves)
    })

    it('a frame that asks for no place keeps the rest’s scale too, on its middle', () => {
        const { rest, scale, shown } = framed(
            { key: 'k', rect: { x: 500, y: 400, width: 1700, height: 200 } },
            upright
        )
        expect(scale).toBeCloseTo(rest, 6)
        expect((shown.left + shown.right) / 2).toBeCloseTo(1350)
    })

    it('a guild grown out of a pick lit on both sides keeps its board in view', () => {
        const rest = restScaleOf(upright, 'upright')
        const rect = boardsBox('merchant', 'monk')
        const { focus, calls, pick } = focusOn({
            restScale: () => rest,
            viewSize: () => upright
        })
        pick.frame = { key: 'k', rect, part: boardsBox('monk'), at: () => rect, clear: () => true }
        pick.grown = 'merchant'
        focus.settle()
        const { x, width } = shownBy(calls, upright)
        const merchant = boardsBox('merchant')
        expect(x).toBeLessThanOrEqual(merchant.x + 1e-6)
        expect(x + width).toBeGreaterThanOrEqual(merchant.x + merchant.width - 1e-6)
    })
})

describe('Contract, Pick framing: while what a pick sent flies the view stays', () => {
    it('keeps its frame with the pick gone, and takes the rest back once the last has landed', () => {
        const { focus, calls, pick } = focusOn()
        pick.frame = frameA
        focus.settle()
        pick.flying = true
        pick.frame = undefined
        expect(focus.framed).toBe(frameA)
        focus.settle()
        expect(calls.focused).toHaveLength(1)
        expect(calls.fits).toBe(0)
        pick.flying = false
        expect(focus.framed).toBeUndefined()
        focus.settle()
        expect(calls.fits).toBe(1)
    })

    it('keeps a grown guild’s frame as the board goes back', () => {
        const { focus, calls, pick } = focusOn()
        pick.frame = frameA
        pick.grown = 'merchant'
        focus.settle()
        pick.flying = true
        pick.frame = undefined
        pick.grown = undefined
        expect(focus.framed).toBe(frameA)
        focus.settle()
        expect(calls.focused).toHaveLength(1)
        expect(calls.fits).toBe(0)
    })

    it('a hand’s move stays, then and after', () => {
        const { focus, calls, pick } = focusOn()
        pick.frame = frameA
        focus.settle()
        pick.flying = true
        pick.frame = undefined
        focus.settle()
        focus.handMoved()
        expect(focus.framed).toBeUndefined()
        pick.flying = false
        focus.settle()
        expect(calls.focused).toHaveLength(1)
        expect(calls.fits).toBe(0)
    })

    it('a hand’s move before the send stays too', () => {
        const { focus, calls, pick } = focusOn()
        pick.frame = frameA
        focus.settle()
        focus.handMoved()
        pick.flying = true
        pick.frame = undefined
        expect(focus.framed).toBeUndefined()
        pick.flying = false
        focus.settle()
        expect(calls.focused).toHaveLength(1)
        expect(calls.fits).toBe(0)
    })

    it('the next pick frames itself at once', () => {
        const { focus, calls, pick } = focusOn()
        pick.frame = frameA
        focus.settle()
        pick.flying = true
        pick.frame = undefined
        focus.settle()
        pick.frame = frameB
        pick.flying = false
        focus.settle()
        expect(calls.focused.map(({ rect }) => rect)).toEqual([
            tableRect(frameA.rect),
            tableRect(frameB.rect)
        ])
        expect(calls.fits).toBe(0)
    })
})

describe('Contract, Follow-ups, KeepingWrits: the map holds still under drawn writs', () => {
    function dealt() {
        const writs = { lie: false }
        const shown = focusOn({ veiled: () => writs.lie })
        const { focus, pick } = shown
        pick.frame = frameA
        focus.settle()
        pick.flying = true
        pick.frame = undefined
        writs.lie = true
        focus.settle()
        pick.flying = false
        focus.settle()
        return { ...shown, writs }
    }

    it('it stays where the pick left it as they land, and takes its rest with the last kept', () => {
        const { focus, calls, writs } = dealt()
        expect(calls.focused).toHaveLength(1)
        expect(calls.fits).toBe(0)
        writs.lie = false
        focus.settle()
        expect(calls.fits).toBe(1)
    })

    it('a view of another size is placed anew, as a phone turned', () => {
        const { focus, calls } = dealt()
        focus.viewRefitted()
        expect(calls.fits).toBe(1)
    })

    it('a pick made meanwhile takes the view, and it comes back after it', () => {
        const { focus, calls, pick } = dealt()
        pick.frame = frameB
        focus.settle()
        expect(calls.focused.map(({ rect }) => rect)).toEqual([
            tableRect(frameA.rect),
            tableRect(frameB.rect)
        ])
        pick.frame = undefined
        focus.settle()
        expect(calls.fits).toBe(1)
    })
})

describe('Contract, Desk layout: the table fills the view’s height through a pick', () => {
    const view = { width: 1096, height: 632 }
    const rest = restScaleOf(view)
    const deskFocus = (setting: Partial<BoardFocusSetting> = {}) =>
        focusOn({
            restScale: () => restScaleOf(view),
            desk: () => true,
            viewSize: () => view,
            ...setting
        })
    const windowOf = (frame: PickFrame, setting: Partial<BoardFocusSetting> = {}) => {
        const { focus, calls, pick } = deskFocus(setting)
        pick.frame = frame
        focus.settle()
        const focused = calls.focused[0]?.rect
        assertExists(focused, 'the pick is framed')
        return focused
    }

    it.each([
        ['a small frame', { x: 900, y: 300, width: 80, height: 80 }],
        ['a frame as tall as the table', { x: 700, y: TableArea.y, width: 300, height: 841 }],
        ['a frame as wide as the table', { ...TableArea }]
    ])('%s is shown at the rest’s scale, the table at the view’s whole height', (_, rect) => {
        const shown = windowOf({ key: 'k', rect })
        expect(shown.y).toBe(0)
        expect(view.height / shown.height).toBeCloseTo(rest)
        expect(view.width / shown.width).toBeCloseTo(rest)
        expect(shown.height).toBeCloseTo(TableArea.height)
    })

    it('a frame stands in the view’s middle', () => {
        const rect = { x: 900, y: 300, width: 80, height: 80 }
        const plain = windowOf({ key: 'k', rect })
        expect(plain.x + plain.width / 2).toBeCloseTo(rect.x - TableArea.x + rect.width / 2)
    })

    it('a pick wider than the view keeps what is picked in it, with the most of its targets whole', () => {
        const box = (x: number) => ({ x, y: 300, width: 100, height: 100 })
        const place = {
            anchors: [box(700)],
            lit: [
                { box: box(400), own: true },
                { box: box(1100), own: true },
                { box: box(2200), own: false }
            ]
        }
        const rect = { x: 400, y: 300, width: 1900, height: 100 }
        const shown = windowOf({ key: 'k', rect, place: () => place })
        expect(shown.y).toBe(0)
        expect(view.height / shown.height).toBeCloseTo(rest)
        expect(shown.x).toBeLessThanOrEqual(400 - TableArea.x)
        expect(shown.x + shown.width).toBeGreaterThanOrEqual(1200 - TableArea.x)
    })

    it('a frame wider than the view shows its part: the side with more lit boards', () => {
        const boards = boardsBox('merchant', 'knight', 'monk')
        const part = boardsBox('knight', 'monk')
        const shown = windowOf({ key: 'k', rect: boards, part })
        expect(shown.x).toBeLessThanOrEqual(part.x - TableArea.x)
        expect(shown.x + shown.width).toBeGreaterThanOrEqual(part.x - TableArea.x + part.width)
        const wide = { width: 2400, height: 632 }
        const whole = windowOf(
            { key: 'k', rect: boards, part },
            { viewSize: () => wide, restScale: () => restScaleOf(wide) }
        )
        expect(whole.x).toBeLessThanOrEqual(boards.x - TableArea.x)
        expect(whole.x + whole.width).toBeGreaterThanOrEqual(boards.x - TableArea.x + boards.width)
    })

    describe('a popup over a pick whose table a hand has slid', () => {
        const popupAnchor = 'space:space.badlands.3'
        const { x, y } = SpaceCentres['space.badlands.3']
        const width = view.width / rest
        const stands = { x: 40, y: -55, width: 118, height: 110 }
        const left = x + 40 / rest - width
        const ways: PickFrame = { key: 'ways', rect: squareAround({ x: x - 300, y }, 80) }

        function slid(leftAt = rest) {
            const now: { room?: PopupRoom; shown?: TableView } = {}
            const { focus, calls, pick } = deskFocus({
                popupRoom: () => now.room,
                shown: () => now.shown
            })
            const handLeaves = (corner: number, scale = rest) => {
                focus.handMoved()
                const height = view.height / scale
                now.shown = { x: corner, y: TableArea.y, width: view.width / scale, height, scale }
            }
            const settles = (frame: PickFrame, room?: PopupRoom) => {
                pick.frame = frame
                now.room = room
                focus.settle()
                const { x: corner } = calls.focused[calls.focused.length - 1].rect
                now.shown = {
                    x: corner + TableArea.x,
                    y: TableArea.y,
                    width,
                    height: view.height / rest,
                    scale: rest
                }
                focus.viewStands()
                return corner + TableArea.x
            }
            const framed = settles(ways)
            handLeaves(left, leftAt)
            return {
                focus,
                calls,
                framed,
                handLeaves,
                opens: (room: PopupRoom = { width: 118, height: 110, side: 'right', stands }) =>
                    settles({ ...ways, popupAnchor }, room),
                closes: () => settles(ways)
            }
        }

        it('slides the table from there only until it is whole, and back there as it closes, each time', () => {
            const { opens, closes, focus } = slid()
            for (let time = 0; time < 3; time += 1) {
                expect((opens() - left) * rest).toBeCloseTo(158 + 12 - 40)
                expect(focus.acrossUnslid?.x).toBeCloseTo(left)
                expect(closes()).toBeCloseTo(left)
                expect(focus.resting, 'the view is the hand’s again').toBe(false)
            }
        })

        it('one that fits on no side has the room it asks for, where the pick stands, and the hand its place after', () => {
            const { opens, closes, framed } = slid()
            const { opens: opensThere } = slid()
            const room = { width: 118, height: 110, side: 'right' } as const
            const corner = opens(room)
            expect(corner).toBeCloseTo(opensThere(room))
            expect(Math.abs(corner - framed)).toBeLessThan(Math.abs(corner - left))
            expect(closes()).toBeCloseTo(left)
        })

        it('moves nothing on a table a hand has zoomed, nor on one it has slid under the popup', () => {
            const zoomed = slid(1.5 * rest)
            const before = zoomed.calls.focused.length
            zoomed.opens()
            expect(zoomed.calls.focused).toHaveLength(before)

            const under = slid()
            under.handLeaves(under.opens() - 30)
            const after = under.calls.focused.length
            under.focus.settle()
            under.closes()
            expect(under.calls.focused).toHaveLength(after)
        })
    })

    it('a board grown out of a both-sides pick keeps its own side in view', () => {
        const rect = boardsBox('merchant', 'knight', 'monk')
        const { focus, calls, pick } = deskFocus()
        pick.frame = { key: 'k', rect, part: boardsBox('knight', 'monk') }
        pick.grown = 'merchant'
        focus.settle()
        const shown = calls.focused[0]?.rect
        const merchant = boardsBox('merchant')
        assertExists(shown, 'the grown board is framed')
        expect(shown.x).toBeLessThanOrEqual(merchant.x - TableArea.x)
        expect(shown.x + shown.width).toBeGreaterThanOrEqual(
            merchant.x - TableArea.x + merchant.width
        )
    })
})

describe('Contract, Pick conventions: what the view comes to show, by which a popup is placed', () => {
    const pick: PickFrame = { key: 'k', rect: { x: 900, y: 300, width: 80, height: 80 } }
    const view = { width: 1096, height: 632 }
    const deskFocus = (setting: Partial<BoardFocusSetting> = {}) => {
        const desk = focusOn({
            restScale: () => restScaleOf(view),
            desk: () => true,
            viewSize: () => view,
            tableDrawn: () => ({ height: TableArea.height, middled: false }),
            ...setting
        })
        desk.pick.frame = pick
        desk.focus.settle()
        return desk
    }

    it('a pick’s slide, from the moment it is asked for', () => {
        const { focus, calls } = deskFocus()
        const asked = calls.focused[0]?.rect
        expect(focus.rests?.x).toBeCloseTo(TableArea.x + (asked?.x ?? 0))
        expect(focus.rests?.scale).toBeCloseTo(restScaleOf(view))
        expect(focus.rests?.y).toBe(TableArea.y)
    })

    it('nothing once a hand moves it, until it is asked for again', () => {
        const { focus, pick } = deskFocus()
        focus.handMoved()
        expect(focus.rests).toBeUndefined()
        pick.frame = { ...frameB, key: 'next' }
        focus.settle()
        expect(focus.rests).toBeDefined()
    })

    it('one slide, however often the place it goes to is asked for', () => {
        const { focus, calls, pick } = deskFocus()
        const { rests } = focus
        focus.settle()
        focus.settle()
        expect(calls.focused).toHaveLength(1)
        expect(focus.rests).toBe(rests)
        pick.frame = { ...frameB, key: 'next' }
        focus.settle()
        expect(calls.focused).toHaveLength(2)
        focus.handMoved()
        pick.frame = { ...frameB, key: 'after a hand' }
        focus.settle()
        expect(calls.focused).toHaveLength(3)
        focus.viewRefitted()
        expect(calls.focused).toHaveLength(4)
    })

    it('the same place under a finger that stops the slide, which goes on there as the finger lifts', () => {
        const table: { shown?: TableView } = {}
        const { focus, calls } = deskFocus({ shown: () => table.shown })
        const { rests } = focus
        assertExists(rests, 'A pick slides it')
        table.shown = { ...rests, x: rests.x - 40 }
        focus.handTouched()
        focus.viewStands()
        focus.settle()
        expect(focus.rests).toBe(rests)
        expect(calls.focused).toHaveLength(1)
        focus.handLifted()
        expect(calls.focused).toHaveLength(2)
        expect(focus.rests).toEqual(rests)
    })

    it('no other place while the finger is down: what is asked for meanwhile waits for it to lift', () => {
        const table: { shown?: TableView } = {}
        const { focus, calls, pick } = deskFocus({ shown: () => table.shown })
        const { rests } = focus
        assertExists(rests, 'A pick slides it')
        table.shown = { ...rests, x: rests.x - 40 }
        focus.handTouched()
        pick.frame = { ...frameB, key: 'next' }
        focus.settle()
        expect(calls.focused).toHaveLength(1)
        focus.handLifted()
        expect(calls.focused).toHaveLength(2)
        expect(focus.rests).not.toEqual(rests)
        focus.handTouched()
        focus.handMoved()
        pick.frame = { ...frameB, key: 'after a hand' }
        focus.settle()
        expect(calls.focused).toHaveLength(3)
    })

    it('the place asked for again once something else has stopped the slide short of it', () => {
        const table: { shown?: TableView } = {}
        const { focus, calls } = deskFocus({ shown: () => table.shown })
        const { rests } = focus
        assertExists(rests, 'A pick slides it')
        table.shown = { ...rests, x: rests.x - 40 }
        focus.viewStands()
        expect(focus.rests).toBeUndefined()
        focus.settle()
        expect(calls.focused).toHaveLength(2)
        expect(focus.rests).toEqual(rests)
    })

    it('nothing more after a tap once it stands there, which starts nothing', () => {
        const table: { shown?: TableView } = {}
        const { focus, calls } = deskFocus({ shown: () => table.shown })
        table.shown = focus.rests
        focus.handTouched()
        focus.handLifted()
        expect(focus.rests).toBeUndefined()
        focus.handTouched()
        focus.handLifted()
        expect(calls.focused).toHaveLength(1)
    })

    it('anew in a resized window', () => {
        let size = view
        const { focus } = deskFocus({ viewSize: () => size })
        size = { width: 800, height: 632 }
        focus.viewRefitted()
        expect(focus.rests?.scale).toBeCloseTo(restScaleOf(view))
        expect(focus.rests?.width).toBeCloseTo(800 / restScaleOf(view))
    })

    it('where a dawn’s step slides it, and nothing once a hand has taken it from the steps', () => {
        const scale = restScaleOf(view)
        const at = { x: TableArea.x, y: TableArea.y, scale }
        const shown = { ...at, width: view.width / scale, height: view.height / scale }
        const { focus, pick } = deskFocus({ shown: () => shown })
        pick.flying = true
        focus.slideTo({ x: at.x + 200, y: at.y })
        expect(focus.rests?.x).toBeCloseTo(at.x + 200)
        focus.handMoved()
        focus.slideTo({ x: at.x + 400, y: at.y })
        expect(focus.rests).toBeUndefined()
    })

    it('where a pick that keeps the view slides it, to the nearest it lights', () => {
        const scale = restScaleOf(view)
        const { x, y } = TableArea
        const shown = { x, y, scale, width: view.width / scale, height: view.height / scale }
        const { focus, pick } = deskFocus({ shown: () => shown })
        const box = { x: x + shown.width + 100, y: y + 300, width: 80, height: 80 }
        const place = () => ({ anchors: [], lit: [{ box, own: true }] })
        pick.frame = { key: 'kept', rect: box, keepsView: true, place }
        focus.settle()
        const { rests } = focus
        assertExists(rests, 'It slides to what it lights')
        expect(rests.scale).toBeCloseTo(scale)
        expect(rests.x + rests.width).toBeGreaterThan(box.x + box.width)
    })

    it('nothing once it stands still, short of there too', () => {
        const { focus } = deskFocus()
        focus.viewStands()
        expect(focus.rests).toBeUndefined()
    })

    it('nothing once the pick closes and the table goes back to its rest', () => {
        const { focus, pick } = deskFocus()
        pick.frame = undefined
        focus.settle()
        expect(focus.rests).toBeUndefined()
    })
})

describe('R-6.2 Contract, The board’s view: where the final scores leave it', () => {
    const upright = { width: 375, height: 420 }
    const scale = restScaleOf(upright, 'upright')
    const atRest: TableView = {
        x: TableArea.x,
        y: TableArea.y,
        width: upright.width / scale,
        height: upright.height / scale,
        scale
    }
    const tabAt = (x: number) => {
        const box = { x: TableArea.x + x, y: 300, width: 60, height: 40 }
        return [{ playerId: 'ana', box, seen: box }]
    }

    function phoneFocus(setting: Partial<BoardFocusSetting> = {}) {
        const table = { size: upright, shown: atRest }
        const desk = focusOn({
            restScale: () => restScaleOf(table.size, 'upright'),
            viewSize: () => table.size,
            tableDrawn: () => ({ height: TableArea.height, middled: false }),
            shown: () => table.shown,
            besideDawnTable: () => ({ ...table.size, strip: 0, restScale: scale }),
            ...setting
        })
        const { focus, pick, calls } = desk
        const endsAt = (stays: boolean, tab = 1500) => {
            pick.flying = true
            focus.settle()
            focus.showStage(() => tabAt(tab), 'ana', stays)
            const { rests } = focus
            assertExists(rests, 'The stage slides the map')
            table.shown = rests
            focus.viewStands()
            pick.flying = false
            focus.settle()
            return rests
        }
        return { focus, calls, table, pick, endsAt }
    }

    it('it stays at the last stage, still at rest', () => {
        const { focus, calls, endsAt } = phoneFocus()
        const before = calls.fits
        const stage = endsAt(true)
        expect(stage.x).toBeGreaterThan(atRest.x + 100)
        expect(calls.fits).toEqual(before)
        expect(calls.focused).toHaveLength(1)
        focus.settle()
        expect(calls.fits).toEqual(before)
        expect(focus.resting).toBe(true)
    })

    it('the guild boards in as the last stage ends: the map has its place once they are out', () => {
        const sides: { now: GuildSides | undefined } = { now: undefined }
        for (const held of [false, true]) {
            const heldMap = (): HeldMap => ({ scale, actions: 9, pawns: [] })
            const { focus, calls, table, pick } = phoneFocus({
                sidesIn: () => sides.now,
                ...(held ? { held: heldMap } : {})
            })
            focus.settle()
            focus.viewStands()
            pick.flying = true
            focus.settle()
            focus.showStage(() => tabAt(1500), 'ana', true)
            const { rests } = focus
            assertExists(rests, 'The stage slides the map')
            table.shown = rests
            focus.viewStands()
            sides.now = { west: true, east: true }
            pick.flying = false
            focus.settle()
            if (focus.rests) {
                table.shown = focus.rests
                focus.viewStands()
            }
            sides.now = undefined
            const fits = calls.fits
            focus.settle()
            const { x, y } = focus.rests ?? table.shown
            expect(x, `held ${held}`).toBeCloseTo(rests.x)
            expect(y, `held ${held}`).toBeCloseTo(rests.y)
            expect(calls.fits).toBe(fits)
        }
    })

    it('a view of another size is fitted as at any rest', () => {
        const { focus, calls, table, endsAt } = phoneFocus()
        endsAt(true)
        const before = calls.fits
        table.size = { width: 390, height: 460 }
        focus.viewRefitted()
        expect(calls.fits).not.toEqual(before)
        expect(calls.focused).toHaveLength(1)
    })

    it('after a Replay of them it goes back to its rest, or to where a hand had it', () => {
        const rested = phoneFocus()
        const before = rested.calls.fits
        rested.endsAt(false)
        expect(rested.calls.fits).not.toEqual(before)

        const { focus, calls, table, endsAt } = phoneFocus()
        table.shown = { ...atRest, x: atRest.x + 40 }
        focus.handMoved()
        endsAt(false)
        expect(calls.focused).toHaveLength(2)
        expect(focus.rests?.x).toBeCloseTo(atRest.x + 40)
        expect(focus.resting).toBe(false)
    })

    it('after a Replay it goes back to where the game’s own end had left it', () => {
        const { focus, calls, endsAt } = phoneFocus()
        const stage = endsAt(true)
        const before = calls.fits
        const replayed = endsAt(false, 200)
        expect(replayed.x).toBeLessThan(stage.x - 100)
        expect(focus.rests?.x).toBeCloseTo(stage.x)
        expect(calls.fits).toEqual(before)
    })

    it('after a Replay beside a taller table it goes back there, once the view has its size', () => {
        const { focus, calls, table, endsAt } = phoneFocus()
        const stage = endsAt(true)
        const { size } = table
        const before = calls.fits
        table.size = { width: 375, height: 371 }
        focus.viewRefitted()
        expect(calls.fits).not.toEqual(before)
        table.shown = atRest
        focus.viewStands()
        endsAt(false)
        table.size = size
        table.shown = atRest
        focus.viewRefitted()
        expect(focus.rests?.x).toBeCloseTo(stage.x)
        expect(focus.resting).toBe(true)
    })
})

describe('R-4.6.1 what a pick’s offer asks of the board', () => {
    let host: FeudumHost
    let stateWith: HydratedFeudumGameState

    beforeAll(async () => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined)
        host = new FeudumHost(3)
        await host.playStartingGoods()
        await host.playStartingPawns()
        stateWith = new HydratedFeudumGameState(structuredClone(host.state))
    })

    afterAll(() => {
        host.close()
        vi.restoreAllMocks()
    })

    it('guilds lit on both sides frame their boards together, so each stays in view', () => {
        const frame = pickFrameOf(stateWith, offerOf('guild:merchant', 'guild:monk'))
        expect(frame?.rect).toEqual(boardsBox('merchant', 'monk'))
        expect(frame?.part).toEqual(boardsBox('monk'))
        const more = pickFrameOf(stateWith, offerOf('guild:merchant', 'guild:monk', 'guild:knight'))
        expect(more?.part).toEqual(boardsBox('monk', 'knight'))
    })

    it('a guild lit alone frames its own board', () => {
        expect(pickFrameOf(stateWith, offerOf('guild:knight'))?.rect).toEqual(boardsBox('knight'))
    })

    it('R-3.7 a voyage disc frames its track', () => {
        const frame = pickFrameOf(stateWith, offerOf('voyage:2'))
        expect(frame?.rect.width).toBeGreaterThan(0)
    })

    it('R-3.16.3 boards lit with the map frame the boards; the map stays lit, unframed', () => {
        const player = stateWith.players[0]
        const pawn = player.pawns.find(({ spaceId }) => spaceId !== undefined)
        assertExists(pawn, 'The fixture stands a pawn on a space')
        const pawnTarget: BoardTarget = `pawn:${player.playerId}:${pawn.n}`
        const space: BoardTarget = 'space:space.desert.3'
        const frame = pickFrameOf(stateWith, offerOf(pawnTarget, space, 'guild:monk'))
        expect(frame?.rect).toEqual(boardsBox('monk'))
    })

    it('the map lit alone frames the map', () => {
        const frame = pickFrameOf(stateWith, offerOf('space:space.desert.3'))
        expect(frame?.rect.width).toBeGreaterThan(0)
        expect(frame?.rect.width).toBeLessThan(MapArea.width)
    })

    it('R-3.6 a pick frames every chip of the pawns sharing a space whole, as well as the pawns', () => {
        const player = stateWith.players[0]
        assertExists(player, 'The table has a first seat')
        const placed = player.pawns.find(({ spaceId }) => spaceId !== undefined)
        const shared = new HydratedFeudumGameState(structuredClone(host.state))
        const pawns = shared.getPlayerState(player.playerId).pawns
        for (const pawn of pawns) {
            pawn.spaceId = placed?.spaceId
            pawn.character = pawn.character ?? 'merchant'
        }
        const off = { kind: 'role', label: 'off', tone: 'amber' } as const
        const targets = new Map<BoardTarget, { role: 'lit'; chip: typeof off }>(
            pawns.map(({ n }) => [`pawn:${player.playerId}:${n}`, { role: 'lit', chip: off }])
        )
        const offer: BoardOffer = { targets, dimsRest: true }
        const frame = pickFrameOf(shared, offer)
        assertExists(frame, 'R-3.6 The pick is framed')
        const chips = spaceChips(shared, offer, placed?.spaceId ?? 'space.sea.1')
        expect(chips).toHaveLength(3)
        for (const { chip, at } of chips) {
            const half = chipLayout(chip).width / 2
            expect(frame.rect.x).toBeLessThanOrEqual(at.x - half)
            expect(frame.rect.x + frame.rect.width).toBeGreaterThanOrEqual(at.x + half)
            expect(frame.rect.y).toBeLessThanOrEqual(at.y - ChipHeight / 2)
        }
    })

    it('an open popup keeps its anchor framed: a guild’s holds its own board', () => {
        expect(pickFrameOf(stateWith, offerOf(), 'guild:merchant')?.rect).toEqual(
            boardsBox('merchant')
        )
        expect(pickFrameOf(stateWith, offerOf('guild:merchant'), 'guild:monk')?.rect).toEqual(
            boardsBox('monk')
        )
        expect(pickFrameOf(stateWith, offerOf(), 'voyage:2')?.rect.width).toBeGreaterThan(0)
    })

    it("R-3.7.4 a pilfer's good, its chip and its red cross are framed whole: the highest of them and their space makes its top edge, the cross's press or the space its right", () => {
        const target = pilferTarget(StartingSpaceIds[0], 'space', 'iron')
        const chip = { kind: 'role', label: 'Pilfer iron', tone: 'amber' } as const
        const offer: BoardOffer = {
            targets: new Map([[target, { role: 'lit', chip, declines: true }]]),
            dimsRest: true
        }
        const stocked = new HydratedFeudumGameState(structuredClone(host.state))
        stocked.spaces[StartingSpaceIds[0]].goods.iron = 1
        const frame = pickFrameOf(stocked, offer)
        assertExists(frame, 'R-3.7.4 The pilfer is framed')
        const [chipBox, cross] = spaceChipBoxes(stocked, offer, StartingSpaceIds[0])
        const good = standingRings(stocked, offer, StartingSpaceIds[0]).get(target)
        assertExists(good, 'R-3.7.4 The good is lit where it lies')
        assertExists(cross, 'R-3.7.4 The pilfer can be turned down')
        const { x, y, width, height } = frame.rect
        const { centre } = spaceGeometry(StartingSpaceIds[0])
        const space = squareAround(centre, 2 * TargetRoom)
        expect(y).toBeCloseTo(Math.min(chipBox.y - 6, cross.y - 6, space.y))
        const press = cross.x + cross.width / 2 + DeclinePress.after
        expect(x + width).toBeCloseTo(Math.max(press + 6, space.x + space.width))
        for (const box of [chipBox, cross, good]) {
            expect(x).toBeLessThanOrEqual(box.x)
            expect(y + height).toBeGreaterThanOrEqual(box.y + box.height)
        }
        expect(cross.x).toBeGreaterThanOrEqual(chipBox.x + chipBox.width)
    })

    it.each([
        { fixture: 'conquer-service-ask', what: 'a service disc on its track' },
        { fixture: 'starve-asked-defend', what: 'the answer to a Starve' },
        { fixture: 'conquer-asked-defend', what: 'the answer to an attack' }
    ] as const)(
        "$fixture, $what: the frame holds the red cross's press to its outer edge",
        async ({ fixture }) => {
            const { host: table, seat } = await fixtureNamed(fixture).build()
            const { gameState, boardOffer, boardAnswer, boardFight } = await table.openSeat(seat)
            const drawn = drawnPick(
                gameState,
                boardOffer,
                { fight: boardFight, answer: boardAnswer },
                true
            )
            const frame = pickFrameOf(gameState, drawn.offer, undefined, drawn.extra)
            assertExists(frame, 'The ask is framed')
            const { answerPlace } = drawn
            const [cross] = answerPlace
                ? [{ ...answerPlace.cross, out: answerPlace.mirrored ? -1 : 1 }]
                : litTargets(drawn.offer).flatMap((target) => {
                      const [chip, box] = ownChipBoxes(drawn.offer, target)
                      const { x, y } = middleOf(box)
                      return [{ x, y, out: x < middleOf(chip).x ? -1 : 1 }]
                  })
            const press = cross.x + cross.out * DeclinePress.after
            expect(press).toBeGreaterThanOrEqual(frame.rect.x)
            expect(press).toBeLessThanOrEqual(frame.rect.x + frame.rect.width)
            table.close()
        }
    )

    it('no lit target frames nothing', () => {
        expect(pickFrameOf(stateWith, offerOf())).toBeUndefined()
    })

    const holds = (rect: BoundingBox, { x, y }: { x: number; y: number }, room: number) =>
        rect.x <= x - room &&
        rect.y <= y - room &&
        rect.x + rect.width >= x + room &&
        rect.y + rect.height >= y + room

    it('R-4.8.2 a staged target is framed with its space and every piece on it, beside what it opened', () => {
        const player = stateWith.players[0]
        assertExists(player, 'The table has a first seat')
        const pawn = player.pawns.find(({ spaceId }) => spaceId !== undefined)
        assertExists(pawn?.spaceId, 'The fixture stands a pawn on a space')
        const target: BoardTarget = `pawn:${player.playerId}:${pawn.n}`
        const offer: BoardOffer = {
            targets: new Map([[target, { role: 'picked' as const }]]),
            dimsRest: true
        }
        const { centre, pieceSlots } = spaceGeometry(pawn.spaceId)
        const tally = { x: centre.x + 400, y: centre.y - 70, width: 120, height: 140 }
        const frame = pickFrameOf(stateWith, offer, undefined, { key: 'fight', boxes: [tally] })
        assertExists(frame, 'the fight is framed')
        expect(holds(frame.rect, centre, DiscFrame / 2)).toBe(true)
        const shown = shownOn(stateWith, offer, pawn.spaceId).shown
        expect(shown.length).toBeGreaterThan(0)
        for (const at of pieceSlots.slice(0, shown.length)) {
            expect(holds(frame.rect, at, PieceFrame / 2)).toBe(true)
            expect(holds(frame.rect, { x: at.x, y: at.y - PickedRise }, PieceFrame / 2)).toBe(true)
        }
        expect(frame.rect.x + frame.rect.width).toBeGreaterThanOrEqual(tally.x + tally.width)
    })

    it('R-3.7.1 a staged step is framed with the piece where it stands, its ghost and its trail', () => {
        const player = stateWith.players[0]
        assertExists(player, 'The table has a first seat')
        const pawn = player.pawns.find(({ spaceId }) => spaceId !== undefined)
        assertExists(pawn?.spaceId, 'The fixture stands a pawn on a space')
        const target: BoardTarget = `pawn:${player.playerId}:${pawn.n}`
        const from = pawn.spaceId
        const to: SpaceId = from === 'space.desert.1' ? 'space.forest.1' : 'space.desert.1'
        const lit: SpaceId = to === 'space.desert.1' ? 'space.desert.2' : 'space.forest.2'
        const litTarget: BoardTarget = `space:${lit}`
        const offer: BoardOffer = {
            targets: new Map<BoardTarget, BoardTargetOffer>([
                [target, { role: 'picked' }],
                [litTarget, { role: 'lit' }]
            ]),
            dimsRest: true,
            staged: [{ target, from, to }],
            trail: [
                {
                    n: 1,
                    piece: { kind: 'pawn', playerId: player.playerId, n: pawn.n },
                    from,
                    to,
                    medium: 'road'
                }
            ]
        }
        const frame = pickFrameOf(stateWith, offer)
        assertExists(frame, 'the step is framed')
        for (const spaceId of [from, to, lit]) {
            expect(holds(frame.rect, spaceGeometry(spaceId).centre, DiscFrame / 2)).toBe(true)
        }
    })

    it('R-4.8.2 a fight drawn anew, its tally grown, is framed anew and whole', () => {
        const tally = { x: 900, y: 400, width: 120, height: 140 }
        const grown = { ...tally, height: 200 }
        const sword = { x: 940, y: 545, width: 52, height: 52 }
        const extra = (card: BoundingBox) => ({ key: 'fight:pawn:p1:1', boxes: [card, sword] })
        const before = pickFrameOf(stateWith, offerOf(), undefined, extra(tally))
        const after = pickFrameOf(stateWith, offerOf(), undefined, extra(grown))
        assertExists(before, 'the fight is framed')
        assertExists(after, 'the grown fight is framed')
        expect(after.key).not.toBe(before.key)
        expect(after.rect.y + after.rect.height).toBeGreaterThanOrEqual(grown.y + grown.height)
        expect(pickFrameOf(stateWith, offerOf(), undefined, extra({ ...tally }))?.key).toBe(
            before.key
        )
    })
})

describe('Contract, Pick framing: a pick that keeps the view, upright and on a desk', () => {
    const Shown = { x: TableArea.x + 400, y: TableArea.y, width: 1000, height: 700, scale: 0.8 }
    const View = { width: 800, height: 560 }
    const at = (x: number, y: number): BoundingBox => ({ x, y, width: 60, height: 60 })
    const lighting = (...boxes: BoundingBox[]): PickFrame => ({
        key: 'vessel',
        rect: TableArea,
        keepsView: true,
        place: () => ({ anchors: [], lit: boxes.map((box) => ({ box, own: true })) })
    })
    const open = (rest = Shown.scale) => {
        const sizes: number[] = []
        const table: { shown: TableView } = { shown: Shown }
        const opened = focusOn({
            restScale: () => rest,
            viewSize: () => View,
            shown: () => table.shown,
            desk: () => true,
            restsAt: (scale) => sizes.push(scale)
        })
        const arrive = () => {
            const last = opened.calls.focused.at(-1)
            assertExists(last, 'the view was asked to move')
            const { rect, maxScale: scale } = last
            const width = View.width / scale
            table.shown = {
                x: rect.x + 0.5 + TableArea.x - width / 2,
                y: rect.y + TableArea.y,
                width,
                height: View.height / scale,
                scale
            }
        }
        return { ...opened, sizes, arrive }
    }
    const near = at(Shown.x + 500, Shown.y + 300)
    const past = at(Shown.x + Shown.width + 40, near.y)

    it('moves nothing while one of what it lights is whole in view, at the size the view has', () => {
        const { focus, calls, pick, sizes } = open()
        pick.frame = lighting(at(Shown.x - 300, near.y), near)
        focus.settle()
        expect(calls).toEqual({ focused: [], asked: [], fits: 0 })
        expect(sizes).toEqual([Shown.scale])
    })

    it('moves nothing for one that is whole though close by the view’s edge', () => {
        const { focus, calls, pick } = open()
        const width = near.width
        pick.frame = lighting(at(Shown.x + Shown.width - width - 6 / Shown.scale, near.y))
        focus.settle()
        expect(calls.focused).toEqual([])
    })

    it('slides to the nearest alone, only as far as shows it, at the size the view has', () => {
        const { focus, calls, pick } = open()
        pick.frame = lighting(at(Shown.x - 300, near.y), past)
        focus.settle()
        const [{ rect, maxScale }] = calls.focused
        expect(calls.focused).toHaveLength(1)
        expect(maxScale).toBe(Shown.scale)
        // The view's middle moved by what the ring stood past the edge, and the frame's 12 px.
        const moved = rect.x + 0.5 + TableArea.x - (Shown.x + Shown.width / 2)
        expect(moved).toBeCloseTo(40 + past.width + 12 / Shown.scale, 1)
        expect(rect.y).toBeCloseTo(Shown.y - TableArea.y)
    })

    it('grows to the rest where the view has grown past it, unless a hand made it small', () => {
        const { focus, calls, pick } = open(1)
        pick.frame = lighting(near)
        focus.settle()
        expect(calls.focused.map(({ maxScale }) => maxScale)).toEqual([1])
        const byHand = open(1)
        byHand.focus.handMoved()
        byHand.pick.frame = lighting(near)
        byHand.focus.settle()
        expect(byHand.calls.focused).toEqual([])
    })

    it('comes to the rest where full screen left it larger, unless a hand made it so', () => {
        const { focus, calls, pick } = open(0.6)
        pick.frame = lighting(near)
        focus.settle()
        expect(calls.focused.map(({ maxScale }) => maxScale)).toEqual([0.6])
        const byHand = open(0.6)
        byHand.focus.handMoved()
        byHand.pick.frame = lighting(near)
        byHand.focus.settle()
        expect(byHand.calls.focused).toEqual([])
    })

    it('a view a hand has left slides once, at the hand’s size, and stays there as the pick closes', () => {
        const { focus, calls, pick, arrive } = open(1)
        focus.settle()
        focus.handMoved()
        const { fits } = calls
        pick.frame = lighting(past)
        focus.settle()
        arrive()
        focus.settle()
        pick.frame = undefined
        focus.settle()
        expect(calls.focused.map(({ maxScale }) => maxScale)).toEqual([Shown.scale])
        expect(calls.fits).toBe(fits)
    })

    it('a view at its rest that slid goes back to the rest once, as the pick closes', () => {
        const { focus, calls, pick, arrive } = open()
        focus.settle()
        const { fits } = calls
        pick.frame = lighting(past)
        focus.settle()
        arrive()
        focus.settle()
        expect(calls.fits).toBe(fits)
        pick.frame = undefined
        focus.settle()
        expect(calls.focused).toHaveLength(1)
        expect(calls.fits).toBe(fits + 1)
    })

    it('a pick right after one takes the view as any does, a hand’s before it too, and gives the rest back', () => {
        const { focus, calls, pick } = open()
        focus.settle()
        focus.handMoved()
        pick.frame = lighting(near)
        focus.settle()
        expect(calls.focused).toEqual([])
        const { fits } = calls
        pick.frame = { ...frameA, place: () => ({ anchors: [], lit: [{ box: past, own: true }] }) }
        focus.settle()
        expect(calls.focused).toHaveLength(1)
        expect(calls.fits).toBe(fits)
        pick.frame = undefined
        focus.settle()
        expect(calls.fits).toBe(fits + 1)
    })

    it('a view a hand has left stays as the pick opens and as it closes', () => {
        const { focus, calls, pick } = open()
        focus.settle()
        focus.handMoved()
        const { fits } = calls
        pick.frame = lighting(near)
        focus.settle()
        pick.frame = undefined
        focus.settle()
        expect(calls).toEqual({ focused: [], asked: [], fits })
    })
})

describe('Contract, The board’s view: a phone turned and turned back has its map where it stood', () => {
    const upright = { width: 343, height: 517 }
    const sideways = { width: 468, height: 210 }
    const seen = (x: number, { width, height }: RectangleDimensions): TableView => ({
        x,
        y: TableArea.y,
        width: width / Frame,
        height: height / Frame,
        scale: Frame
    })

    it.each([
        ['at the same position', 1, 1],
        ['but not at another position', 2, 0]
    ])('%s', (_, position, places) => {
        const now: {
            hold: 'upright' | 'sideways'
            view: RectangleDimensions
            x: number
            at: number
        } = { hold: 'upright', view: upright, x: 700, at: 1 }
        const { focus, calls } = focusOn({
            viewSize: () => now.view,
            shown: () => seen(now.x, now.view),
            hold: () => now.hold,
            position: () => now.at
        })
        focus.settle()
        focus.handMoved()
        focus.mapRests()
        Object.assign(now, { hold: 'sideways', view: sideways, x: 900 })
        focus.settle()
        Object.assign(now, { hold: 'upright', view: upright, at: position })
        calls.asked.length = 0
        focus.settle()
        expect(calls.asked).toHaveLength(places)
        if (places > 0) {
            const [{ x, width }] = calls.asked[0]
            const middle = x + width / 2 + TableArea.x
            expect(middle - upright.width / Frame / 2).toBeCloseTo(700)
        }
    })
})
