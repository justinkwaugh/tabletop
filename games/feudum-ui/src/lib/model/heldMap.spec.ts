import { assertExists, type BoundingBox, type Point } from '@tabletop/common'
import { HydratedFeudumGameState } from '@tabletop/feudum'
import { describe, expect, it } from 'vitest'
import { OpenPick } from '$lib/testing/openPick.svelte.js'
import { FeudumHost } from '$lib/testing/sessionHarness.js'
import {
    GuildAreas,
    GuildAreaWidth,
    MapArea,
    SpaceCentres,
    SpaceRingFrame,
    TableArea
} from '$lib/utils/boardGeometry.js'
import type { TableView } from '$lib/utils/tableView.js'
import { BoardFocus } from './boardFocus.svelte.js'
import { CornerRowBand, CornerRowHeight, CornerRowWidth } from './viewEdges.js'
import type { BoardFocusSetting } from './boardFocusSetting.js'
import type { MeetingFrame, PickFrame } from './pickFrame.js'
import { pawnTarget } from './boardOffer.js'
import {
    guildStandOf,
    InPlace,
    smallSizeOf,
    type GuildSides,
    type GuildSlide
} from './guildSlide.js'
import { pawnsOnMap, type HeldMap } from './heldMap.js'
import { litBoxes } from './litBoxes.js'
import { unionOfBoxes, type ViewRoom } from './packedChips.js'
import type { PopupRoom } from './popupPlacement.js'
import { popupDown, tailedPlace } from './tailedPopup.js'

const Scale = 0.5036
/** The two phones' views with the hand up, and the first one's with nothing in the hand's place. */
const Side = { width: 468, height: 210 }
const Small = { width: 323, height: 181 }
const Tall = { width: 468, height: 310 }
const Edge = 12

interface Shown {
    readonly corner: Point
    readonly animate: boolean
}

interface Changing {
    view: { width: number; height: number }
    held: HeldMap
    sides?: GuildSides
    popup?: PopupRoom
}

const around = (x: number, y: number, size = SpaceRingFrame): BoundingBox => ({
    x: x - size / 2,
    y: y - size / 2,
    width: size,
    height: size
})

const pickOf = (key: string, rect: BoundingBox, frame: Partial<PickFrame> = {}): PickFrame => ({
    key,
    rect,
    ...frame
})

function heldSideways(now: Partial<Changing> = {}, setting: Partial<BoardFocusSetting> = {}) {
    const state: Changing = {
        view: Side,
        held: { scale: Scale, actions: 1, pawns: [] },
        ...now
    }
    const shown: Shown[] = []
    const fits: number[] = []
    const wholes: BoundingBox[] = []
    const sizes: [number, ViewRoom | undefined][] = []
    const boards: number[] = []
    const slides: GuildSlide[] = []
    const pick = new OpenPick()
    const focus = new BoardFocus({
        view: () => ({
            focusRect: (rect, { maxScale, padding, animate, align }) => {
                if (rect.width === TableArea.width) {
                    wholes.push(rect)
                    return
                }
                expect(maxScale).toBe(Scale)
                expect(align).toBe('top')
                expect([rect.width, rect.height, padding.x, padding.y]).toEqual([1, 1, 0, 0])
                shown.push({
                    corner: {
                        x: rect.x + 0.5 + TableArea.x - state.view.width / Scale / 2,
                        y: rect.y + TableArea.y
                    },
                    animate
                })
            },
            fitToContent: () => fits.push(1)
        }),
        restScale: () => Scale,
        viewSize: () => state.view,
        animate: () => true,
        held: () => state.held,
        pickFrame: pick.read,
        holds: pick.holds,
        flying: pick.flies,
        sidesIn: () => state.sides,
        popupRoom: () => state.popup,
        slidesTo: (slide) => slides.push(slide),
        restsAt: (scale, room) => sizes.push([scale, room]),
        boardsAt: (size) => boards.push(size),
        ...setting
    })
    const settle = () => {
        focus.settle()
        const last = shown.at(-1)
        assertExists(last, 'the map is placed')
        return last
    }
    const drawn = ({ x, y, width, height }: BoundingBox) => {
        const { corner } = shown[shown.length - 1]
        const left = (x - corner.x) * Scale
        const top = (y - corner.y) * Scale
        return { left, top, right: left + width * Scale, bottom: top + height * Scale }
    }
    return { state, focus, pick, shown, fits, wholes, sizes, boards, slides, settle, drawn }
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

describe('Contract, The board’s view: a phone held sideways opens on the seat’s own pawns', () => {
    it('with none on the map, on the map’s middle, placed with no motion and never fitted', () => {
        const { settle, fits } = heldSideways()
        const { corner, animate } = settle()
        expect(corner.x + Side.width / Scale / 2).toBeCloseTo(MapArea.x + MapArea.width / 2)
        expect(corner.y + Side.height / Scale / 2).toBeCloseTo(MapArea.y + MapArea.height / 2)
        expect(animate).toBe(false)
        expect(fits).toEqual([])
    })

    it.each([Side, Small])('holds three pawns that stand together, each with its ring', (view) => {
        const pawns = [around(700, 400), around(860, 420), around(780, 560)]
        const { settle, drawn } = heldSideways({
            view,
            held: { scale: Scale, actions: 1, pawns }
        })
        settle()
        for (const pawn of pawns) {
            const { left, top, right, bottom } = drawn(pawn)
            expect(Math.min(left, top)).toBeGreaterThanOrEqual(0)
            expect(right).toBeLessThanOrEqual(view.width)
            expect(bottom).toBeLessThanOrEqual(view.height)
        }
    })

    it('holds the side of the board with more of them, the left where they are even', () => {
        const west = [around(620, 300), around(700, 420)]
        const east = [around(1900, 300), around(1850, 420)]
        const seen = (pawns: BoundingBox[]) => {
            const { settle } = heldSideways({ held: { scale: Scale, actions: 1, pawns } })
            const { corner } = settle()
            return corner.x + Side.width / Scale / 2 < TableArea.x + TableArea.width / 2
        }
        expect(seen([...west, ...east])).toBe(true)
        expect(seen([west[0], ...east])).toBe(false)
    })

    it('is placed again, with no motion, while the view of a table just opened takes its size', () => {
        const pawns = [around(900, 780)]
        const { state, settle, drawn } = heldSideways({
            view: Tall,
            held: { scale: Scale, actions: 1, pawns }
        })
        settle()
        state.view = Side
        expect(settle().animate).toBe(false)
        expect(drawn(pawns[0]).bottom).toBeLessThanOrEqual(Side.height - CornerRowHeight + 40)
    })

    it('a turn that begins with a pawn out of view slides to it once; with them in view it stays', () => {
        const near = [around(1250, 470)]
        const far = [around(560, 200)]
        const { state, settle, drawn } = heldSideways({
            held: { scale: Scale, actions: 1, pawns: near }
        })
        const opened = settle().corner
        state.held = { scale: Scale, actions: 5, turn: 5, pawns: near }
        expect(distance(settle().corner, opened)).toBe(0)
        state.held = { scale: Scale, actions: 8, pawns: far }
        expect(distance(settle().corner, opened)).toBe(0)
        state.held = { scale: Scale, actions: 12, turn: 12, pawns: far }
        const begun = settle()
        expect(begun.animate).toBe(true)
        expect(drawn(far[0]).left).toBeGreaterThanOrEqual(0)
        state.held = { scale: Scale, actions: 6, turn: 5, pawns: near }
        expect(distance(settle().corner, begun.corner)).toBe(0)
    })

    it('a view that changes its height moves nothing while the table fills it', () => {
        const { state, pick, settle } = heldSideways()
        pick.frame = pickOf('a', around(1300, 480))
        settle()
        pick.frame = undefined
        const { corner } = settle()
        state.view = { ...Side, height: 190 }
        expect(distance(settle().corner, corner)).toBe(0)
        state.view = Tall
        expect(distance(settle().corner, corner)).toBe(0)
    })

    it('R-3.1 a pawn’s place is the ring a pick lights it with', () => {
        const host = new FeudumHost(3)
        host.edit((edited) => {
            Object.assign(edited.getPlayerState('p1').pawns[0], { spaceId: 'space.forest.3' })
        })
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        const placed = state.getPlayerState('p1').pawns.filter(({ spaceId }) => spaceId)
        const lit = litBoxes(state, {
            targets: new Map(placed.map(({ n }) => [pawnTarget('p1', n), { role: 'lit' }])),
            dimsRest: true
        })
        const boxes = pawnsOnMap(state, 'p1')
        host.close()
        expect(placed.length).toBeGreaterThan(0)
        expect(boxes).toEqual(lit.map(({ ring }) => ring))
        expect(pawnsOnMap(state, undefined)).toEqual([])
    })
})

describe('Contract, Pick framing: held sideways a pick slides the map as little as it can', () => {
    it('one in view already moves nothing', () => {
        const { pick, settle } = heldSideways()
        const { corner } = settle()
        pick.frame = pickOf('a', around(corner.x + 500, corner.y + 200))
        expect(distance(settle().corner, corner)).toBe(0)
    })

    it.each([
        ['left', { x: -200, y: 200 }],
        ['right', { x: 1100, y: 200 }],
        ['above', { x: 500, y: -60 }],
        ['below, right of the zoom row', { x: 600, y: 440 }]
    ])('one past the edge, %s, comes in 12 px inside it by that much alone', (_, off) => {
        const { pick, settle, drawn } = heldSideways()
        const { corner } = settle()
        const rect = around(corner.x + off.x, corner.y + off.y, 100)
        pick.frame = pickOf('a', rect)
        const slid = settle()
        const { left, top, right, bottom } = drawn(rect)
        expect(slid.animate).toBe(true)
        if (off.x < 0) expect(left).toBeCloseTo(Edge)
        if (off.x > 929) expect(right).toBeCloseTo(Side.width - Edge)
        if (off.y < 0) expect(top).toBeCloseTo(Edge)
        if (off.y > 400) expect(bottom).toBeCloseTo(Side.height - Edge)
        const across = off.x < 0 || off.x > 929
        expect(across ? slid.corner.y : slid.corner.x).toBeCloseTo(across ? corner.y : corner.x)
    })

    it('one under the zoom row comes out from under it: over it, or right of it where it is too tall', () => {
        const { pick, settle, drawn } = heldSideways()
        const { corner } = settle()
        const low = { x: corner.x + 60, y: corner.y + 330, width: 80, height: 60 }
        pick.frame = pickOf('low', low)
        settle()
        expect(drawn(low).bottom).toBeCloseTo(Side.height - CornerRowHeight - Edge)
        const tall = { x: corner.x + 60, y: corner.y + 60, width: 80, height: 340 }
        pick.frame = pickOf('tall', tall)
        settle()
        expect(drawn(tall).left).toBeCloseTo(CornerRowWidth + Edge)
    })

    it('stays where it slid as the pick closes, for its Undo and for the turn after it', () => {
        const { state, pick, settle } = heldSideways()
        settle()
        pick.frame = pickOf('a', around(560, 300))
        const { corner } = settle()
        pick.frame = undefined
        state.held = { ...state.held, actions: 2 }
        expect(distance(settle().corner, corner)).toBe(0)
        state.held = { ...state.held, actions: 1 }
        expect(distance(settle().corner, corner)).toBe(0)
    })

    it('stops 44 px past the table’s foot', () => {
        const { pick, settle, drawn } = heldSideways()
        settle()
        const rect = around(TableArea.x + 60, TableArea.y + TableArea.height - 45)
        pick.frame = pickOf('a', rect)
        const { corner } = settle()
        const past = corner.y + Side.height / Scale - TableArea.y - TableArea.height
        expect(past * Scale).toBeCloseTo(CornerRowBand)
        expect(drawn(rect).bottom).toBeLessThanOrEqual(Side.height - CornerRowHeight)
    })

    it('answers left of the lit answer card, at the map’s one size', () => {
        const { pick, settle, drawn } = heldSideways({}, { answerCardRoom: () => 64 })
        const { corner } = settle()
        const rect = around(corner.x + 860, corner.y + 150, 100)
        pick.frame = pickOf('a', rect)
        settle()
        expect(drawn(rect).right).toBeCloseTo(Side.width - 64 - Edge)
    })

    it('makes the room an open popup asked for, over its space or under it', () => {
        const { state, pick, settle, drawn } = heldSideways({ view: Tall })
        const { corner } = settle()
        const rect = around(corner.x + 500, corner.y + 160, 90)
        pick.frame = pickOf('a', rect, { popupAnchor: 'space:space.desert.1' })
        settle()
        state.popup = { width: 200, height: 118, side: 'top' }
        settle()
        const { top, bottom } = drawn(rect)
        const over = top - Edge
        const under = Tall.height - Edge - bottom
        expect(Math.max(over, under)).toBeGreaterThanOrEqual(118 + 8 - 1e-6)
    })

    it.each([
        ['on a phone 812 px long', Side],
        ['on one 667 px long', Small]
    ])(
        'stands a popup as tall as the view beside its space, right of the zoom row, %s',
        (_size, view) => {
            const map = heldSideways({ view })
            const { state, pick, settle, drawn } = map
            for (const id of ['forest.3', 'badlands.4', 'sea.1'] as const) {
                const { x, y } = SpaceCentres[`space.${id}`]
                const space = around(x, y)
                pick.frame = pickOf(id, space, { popupAnchor: `space:space.${id}` })
                state.popup = { width: 210, height: 178, side: 'right' }
                settle()
                const { left, right, top, bottom } = drawn(space)
                expect(top).toBeGreaterThanOrEqual(0)
                expect(bottom).toBeLessThanOrEqual(view.height)
                const onRight = right + 8 >= CornerRowWidth && right + 8 + 210 <= view.width
                const onLeft = left - 8 - 210 >= CornerRowWidth
                expect(onRight || onLeft, id).toBe(true)
            }
        }
    )

    it('a pick too wide for the view gives way to its open popup and the popup’s own space', () => {
        const { state, pick, settle, drawn } = heldSideways()
        const { x, y } = SpaceCentres['space.desert.1']
        const space = around(x, y)
        const wide = { x: x - 900, y: y - 300, width: 1800, height: 700 }
        pick.frame = pickOf('a', wide, { popupAnchor: 'space:space.desert.1' })
        state.popup = { width: 200, height: 100, side: 'top' }
        settle()
        const { top, bottom } = drawn(space)
        const over = top - 8 - 100 >= 0
        const under = bottom + 8 + 100 <= Side.height - CornerRowBand
        expect(over || under).toBe(true)
    })

    it('packs the chips into the view only where their own places don’t fit it', () => {
        const rect = around(1200, 450, 300)
        const { pick, settle, sizes } = heldSideways()
        pick.frame = pickOf('own', rect, { at: () => rect, clear: () => true })
        settle()
        expect(sizes.at(-1)).toEqual([Scale, undefined])
        pick.frame = pickOf('packed', rect, { at: () => rect, clear: (_, room) => !!room })
        settle()
        expect(sizes.at(-1)?.[1]).toBeDefined()
    })

    it('of one too large it keeps what is picked, with as much of what is lit as fits', () => {
        const picked = around(700, 300, 110)
        const lit = [around(1000, 320, 110), around(1900, 320, 110)]
        const { pick, settle, drawn, sizes } = heldSideways()
        pick.frame = pickOf('wide', TableArea, {
            at: () => TableArea,
            place: () => ({ anchors: [picked], lit: lit.map((box) => ({ box, own: true })) })
        })
        settle()
        for (const box of [picked, lit[0]]) {
            expect(drawn(box).left).toBeGreaterThanOrEqual(Edge - 1e-6)
            expect(drawn(box).right).toBeLessThanOrEqual(Side.width - Edge + 1e-6)
        }
        expect(sizes.at(-1)?.[0]).toBe(Scale)
        const { corner } = settle()
        expect(distance(settle().corner, corner)).toBe(0)
    })

    it('of one too large, chips that would read as another’s stand by their own rings', () => {
        const asked: (ViewRoom | undefined)[] = []
        const lit = { box: around(1200, 450), own: true }
        const { pick, settle, sizes } = heldSideways()
        pick.frame = pickOf('close', TableArea, {
            at: () => TableArea,
            clear: () => false,
            place: (_, room) => {
                asked.push(room)
                return { anchors: [], lit: [lit] }
            }
        })
        settle()
        expect(asked.at(-1)).toBeDefined()
        expect(sizes.at(-1)?.[1]).toEqual(asked.at(-1))
    })

    it.each([
        ['the view was another size', { view: Small }],
        ['its popup had not asked for its room', { popup: undefined }],
        ['its popup had asked for more', { popup: { width: 200, height: 160, side: 'top' } }]
    ] as const)('stands in the one place, though it was first placed as %s', (_, before) => {
        const popup = { width: 200, height: 60, side: 'top' } as const
        const placed = (first?: Partial<Changing>) => {
            const { state, pick, settle } = heldSideways()
            const { corner } = settle()
            const space = around(corner.x - 80, corner.y - 60)
            pick.frame = pickOf('a', space, { popupAnchor: 'space:space.desert.1' })
            if (first) {
                Object.assign(state, first)
                settle()
            }
            Object.assign(state, { view: Side, popup })
            return settle().corner
        }
        expect(distance(placed(before), placed())).toBeCloseTo(0)
    })

    it('starts no slide over as its popup tells where it stands, frame by frame', () => {
        const { state, pick, settle, shown } = heldSideways()
        const { corner } = settle()
        const space = around(corner.x - 80, corner.y - 60)
        pick.frame = pickOf('a', space, { popupAnchor: 'space:space.desert.1' })
        const tells = (y: number): PopupRoom => ({
            width: 152,
            height: 139,
            side: 'right',
            stands: { x: -185, y, width: 152, height: 139 }
        })
        state.popup = tells(-134)
        settle()
        const slides = shown.length
        for (const y of [-133, -132, -131]) {
            state.popup = tells(y)
            settle()
        }
        expect(shown).toHaveLength(slides)
        state.view = Small
        settle()
        expect(shown).toHaveLength(slides + 1)
    })

    it.each<[string, Partial<HeldMap> & { key?: string }]>([
        ['the next pick', { key: 'b' }],
        ['a send', { actions: 2 }],
        ['an Undo', { actions: 0 }],
        ['a turn', { turn: 1 }]
    ])('%s slides from where the map stands then', (_, { key = 'a', ...next }) => {
        const { state, pick, settle } = heldSideways()
        const { corner } = settle()
        pick.frame = pickOf('a', around(corner.x - 200, corner.y + 200))
        const slid = settle().corner
        expect(slid.x).toBeLessThan(corner.x)
        pick.frame = pickOf(key, around(corner.x + 200, corner.y + 200))
        state.held = { ...state.held, ...next }
        expect(distance(settle().corner, slid)).toBe(0)
    })

    it('a slide a touch stopped short goes on at the next settle, and the next pick starts there', () => {
        const { state, focus, pick, settle, shown } = heldSideways()
        const { corner } = settle()
        const head = ({ x, y }: Point) => ({
            x: x + Side.width / Scale / 2,
            y: y + Side.height / Scale / 2
        })
        const stopsAt = (at: Point) => {
            state.held = { ...state.held, shows: () => head(at) }
            focus.handTouched()
        }
        const far = around(corner.x - 200, corner.y + 200)
        pick.frame = pickOf('a', far)
        const slid = settle().corner
        stopsAt(slid)
        const slides = shown.length
        settle()
        expect(shown).toHaveLength(slides)
        const short = { x: (corner.x + slid.x) / 2, y: corner.y }
        stopsAt(short)
        expect(distance(settle().corner, slid)).toBeCloseTo(0)
        expect(shown).toHaveLength(slides + 1)
        stopsAt(short)
        pick.frame = pickOf('b', around(corner.x + 200, corner.y + 200))
        expect(distance(settle().corner, short)).toBeCloseTo(0)
    })

    it('holds still while what the pick sent flies', () => {
        const { state, pick, settle, shown } = heldSideways()
        settle()
        pick.frame = pickOf('a', around(560, 300))
        settle()
        pick.flying = true
        pick.frame = undefined
        state.held = { ...state.held, actions: 2, turn: 2, pawns: [around(1900, 300)] }
        const moves = shown.length
        settle()
        expect(shown).toHaveLength(moves)
    })

    it('a hand’s move holds until the next pick, which slides from where the hand left the map', () => {
        const middle = { x: 1500, y: 500 }
        const { state, focus, pick, settle, shown } = heldSideways()
        settle()
        state.held = { ...state.held, shows: () => middle }
        focus.handMoved()
        const moves = shown.length
        settle()
        expect(shown).toHaveLength(moves)
        pick.frame = pickOf('a', around(1500, 500))
        const { corner } = settle()
        expect(corner.x + Side.width / Scale / 2).toBeCloseTo(middle.x)
        expect(corner.y + Side.height / Scale / 2).toBeCloseTo(middle.y)
    })
})

describe('Contract, Pick framing: held sideways a popup that says where it stands slides the map from where it stood', () => {
    const { x, y } = SpaceCentres['space.badlands.3']
    const space = around(x, y)
    const popupAnchor = 'space:space.badlands.3'
    const beside = (left: number): PopupRoom => ({
        width: 156,
        height: 110,
        side: 'right',
        stands: { x: left, y: -20, width: 156, height: 110 }
    })
    function asked(corner: Point, others: readonly BoundingBox[], picked?: BoundingBox) {
        const { width, height } = { width: Side.width / Scale, height: Side.height / Scale }
        let placed = Infinity
        const map = heldSideways(
            {},
            {
                shown: () => {
                    const at =
                        map.shown.length > placed ? map.shown[map.shown.length - 1].corner : corner
                    return { ...at, width, height, scale: Scale }
                }
            }
        )
        const { state, pick, focus, settle, shown } = map
        const place = (anchors: readonly BoundingBox[]) => () => ({
            anchors,
            ...(picked ? { picked: [picked] } : {}),
            lit: [space, ...others].map((box) => ({ box, own: true }))
        })
        const lights = (key: string) => pickOf(key, TableArea, { place: place([]) })
        pick.frame = lights('ways')
        settle()
        placed = shown.length
        const middle = { x: corner.x + width / 2, y: corner.y + height / 2 }
        state.held = { ...state.held, shows: () => middle }
        focus.handMoved()
        return {
            ...map,
            opens(left: number, key = 'ways asked') {
                pick.frame = pickOf(key, TableArea, {
                    place: place([around(x, y, 130)]),
                    popupAnchor
                })
                state.popup = beside(left)
                return settle().corner
            },
            closes(key = 'ways') {
                pick.frame = lights(key)
                state.popup = undefined
                return settle().corner
            }
        }
    }

    it('not at all where its space and it are whole there', () => {
        const corner = { x: x - 780, y: y - 60 }
        const { opens } = asked(corner, [around(x - 700, y + 40)])
        expect(distance(opens(-200), corner)).toBeLessThan(0.01)
    })

    it('only as far as brings its cut space in, with all that stood whole', () => {
        const corner = { x: x - 900, y: y - 60 }
        const other = around(x - 700, y + 40)
        const { opens, drawn } = asked(corner, [other])
        const after = opens(-200)
        expect(after.x).toBeGreaterThan(corner.x)
        expect(after.y).toBeCloseTo(corner.y)
        expect(drawn(space).right).toBeLessThanOrEqual(Side.width)
        expect(drawn(other).left).toBeGreaterThanOrEqual(0)
    })

    it('one that opens on the very pick a hand has slid brings its cut space in too', () => {
        const corner = { x: x - 900, y: y - 60 }
        const other = around(x - 700, y + 40)
        const cut = asked(corner, [other]).opens(-200)
        const { opens, closes } = asked(corner, [other])
        expect(distance(opens(-200, 'ways'), cut)).toBeLessThan(0.01)
        expect(distance(closes(), corner)).toBeLessThan(0.01)
    })

    it('what stood clear of the zoom row does not go under it: the map slides up with it', () => {
        const at = (left: number, top: number) => ({ x: left / Scale, y: top / Scale })
        const corner = { x: x - at(430, 0).x, y: y - at(0, 100).y }
        const low = around(corner.x + at(280, 0).x, corner.y + at(0, 187).y)
        const { opens, drawn } = asked(corner, [low])
        opens(30)
        const { left, bottom } = drawn(low)
        expect(left).toBeGreaterThanOrEqual(0)
        expect(left).toBeLessThan(CornerRowWidth)
        expect(bottom).toBeLessThanOrEqual(Side.height - CornerRowHeight)
        expect(drawn(space).top).toBeGreaterThanOrEqual(0)
    })

    it('with no slide that keeps all, the fewest go, and the picked piece stays where a slide keeps it', () => {
        const corner = { x: x - 500, y: y + 60 }
        const low = [around(x - 200, y + 380), around(x - 300, y + 380)]
        const pawn = around(x - 400, y + 340, 54)
        const { opens, drawn } = asked(corner, [...low, around(x - 100, y + 200)], pawn)
        opens(-200)
        expect(drawn(space).top).toBeGreaterThanOrEqual(0)
        expect(drawn(pawn).bottom).toBeLessThanOrEqual(Side.height)
        expect(drawn(around(x - 100, y + 200)).bottom).toBeLessThanOrEqual(Side.height)
    })

    it('the picked piece stays clear of the zoom row before any lit space stays whole, however many', () => {
        const corner = { x: x - 240 / Scale, y: y + 5 / Scale }
        const at = (left: number, top: number, size?: number) =>
            around(corner.x + left / Scale, corner.y + top / Scale, size)
        const right = [at(430, 60), at(430, 110)]
        const pawn = at(40, 140, 54)
        const whole = ({ drawn }: ReturnType<typeof asked>) =>
            right.filter((box) => drawn(box).right <= Side.width).length
        const without = asked(corner, right)
        without.opens(-200)
        expect(whole(without)).toBe(2)
        const picked = asked(corner, right, pawn)
        picked.opens(-200)
        expect(picked.drawn(pawn).left).toBeGreaterThanOrEqual(CornerRowWidth)
        expect(picked.drawn(space).top).toBeGreaterThanOrEqual(0)
        expect(whole(picked)).toBe(0)
    })

    describe('and is kept over the zoom row, where it stands by the popup’s own rule', () => {
        const Foot = 44
        const at = (left: number, top: number) => around(x + left / Scale, y + top / Scale)
        const onScreen = ({ x: left, y: top, width, height }: BoundingBox): BoundingBox => ({
            x: (left - x) * Scale,
            y: (top - y) * Scale,
            width: width * Scale,
            height: height * Scale
        })
        const keptOver = (others: readonly BoundingBox[], height: number) => {
            const size = { width: 156, height }
            const ground = { space: onScreen(space), lit: others.map(onScreen) }
            return popupDown(
                { x: 0, y: 0, ...Side },
                (view) =>
                    tailedPlace(
                        {
                            ...ground,
                            pawns: [],
                            room: { x: -200, width: 400, y: view.y, height: view.height },
                            feet: [view.y + view.height - Foot]
                        },
                        size
                    ),
                { ...ground, head: 0, feet: [Foot], size }
            )
        }
        function slides(corner: Point, others: readonly BoundingBox[], height = 110) {
            const map = asked(corner, others)
            const before = map.opens(36)
            const downTheView = keptOver(others, height)
            const settles = (left: number) => {
                map.state.popup = { ...beside(left), downTheView }
                return map.settle().corner
            }
            const after = settles(36)
            const down = map.drawn(space).top + (space.height * Scale) / 2
            return {
                ...map,
                before,
                after,
                settles,
                down,
                was: downTheView.at,
                stands: downTheView.at(down)
            }
        }

        it('up or down as little as leaves it a place over nothing lit', () => {
            const others = [at(130, -20), at(-130, -20)]
            const { before, after, was, down, drawn } = slides(
                { x: x - 234 / Scale, y: y - 100 / Scale },
                others
            )
            expect(was(100)?.covers).toBe(1)
            for (const off of [-1.5, 0, 1.5]) {
                expect(was(down + off)?.covers).toBe(0)
            }
            expect(after.x).toBeCloseTo(before.x)
            const went = Math.abs(after.y - before.y) * Scale
            expect(went).toBeGreaterThan(1)
            // It stops 2 px past where the popup's place turns, which the popup measures a little
            // off.
            for (let short = 1; short < went - 2; short += 1) {
                expect(was(100 + Math.sign(down - 100) * short)?.covers).toBe(1)
            }
            expect(drawn(space).top).toBeGreaterThanOrEqual(0)
            expect(drawn(space).bottom).toBeLessThanOrEqual(Side.height)
        })

        it('not at all where it has one', () => {
            const { before, after } = slides({ x: x - 200 / Scale, y: y - 80 / Scale }, [
                at(-130, 20)
            ])
            expect(distance(after, before)).toBeLessThan(0.01)
        })

        it('from a space so low that it would stand aslant of it, to where its tail runs level or straight', () => {
            const { was, stands } = slides({ x: x - 200 / Scale, y: y - 170 / Scale }, [], 139)
            const isAslant = (box?: BoundingBox) =>
                box !== undefined &&
                (box.x > 0 || box.x + box.width < 0) &&
                (box.y > 0 || box.y + box.height < 0)
            expect(isAslant(was(170))).toBe(true)
            expect(stands).toBeDefined()
            expect(isAslant(stands)).toBe(false)
        })

        it('the same wherever the popup stands meanwhile, so the two never go to and fro', () => {
            const { after, settles } = slides({ x: x - 234 / Scale, y: y - 100 / Scale }, [
                at(130, -20),
                at(-130, -20)
            ])
            for (const left of [-200, 4, 36, -200]) {
                expect(distance(settles(left), after)).toBeLessThan(0.01)
            }
        })
    })

    it('closed, the map goes back to where a hand had left it, at every settle after', () => {
        const corner = { x: x - 900, y: y - 60 }
        const { opens, closes, settle } = asked(corner, [])
        expect(distance(opens(-200), corner)).toBeGreaterThan(1)
        expect(distance(closes(), corner)).toBeLessThan(0.01)
        expect(distance(settle().corner, corner)).toBeLessThan(0.01)
    })

    it.each([1, 2])(
        'with a way picked in it, the next pick goes on from where the map stood as it opened, %i Actions on',
        (actions) => {
            const corner = { x: x - 900, y: y - 60 }
            const slid = asked(corner, [])
            slid.opens(-200)
            const untouched = asked(corner, [])
            slid.state.held = { ...slid.state.held, actions }
            untouched.state.held = { ...untouched.state.held, actions }
            expect(distance(slid.closes('on'), untouched.closes('on'))).toBeLessThan(0.01)
        }
    )

    it('with a way picked in it that a pawn walks, the map ends where that walk leaves it without the popup, and the next popup slides it from there', () => {
        const corner = { x: x - 900, y: y - 60 }
        const walked = ({ state, pick, focus, settle }: ReturnType<typeof asked>) => {
            pick.flying = true
            focus.settle()
            for (let step = 0; step <= 50; step += 1) {
                const at = { x: x - 500, y: y + step * 10 }
                focus.goWith({ piece: 'pawn:p1:1', at, along: step / 50 })
            }
            pick.flying = false
            pick.frame = undefined
            state.popup = undefined
            state.held = { ...state.held, actions: 2 }
            return settle().corner
        }
        const slid = asked(corner, [])
        slid.opens(-200)
        const lands = walked(slid)
        expect(distance(lands, walked(asked(corner, [])))).toBeLessThan(0.01)
        expect(lands.y).toBeGreaterThan(corner.y + 100)
        const next = slid.closes('next')
        slid.opens(-200)
        expect(distance(slid.closes('next'), next)).toBeLessThan(0.01)
    })

    it('with its pick sent and nothing walked, the map stays where it has it', () => {
        const { state, pick, focus, settle, opens } = asked({ x: x - 900, y: y - 60 }, [])
        const open = opens(-200)
        pick.flying = true
        focus.settle()
        pick.flying = false
        pick.frame = undefined
        state.popup = undefined
        state.held = { ...state.held, actions: 2 }
        expect(distance(settle().corner, open)).toBeLessThan(0.01)
    })

    it('a hand’s move under it stays as it closes', () => {
        const { state, focus, opens, closes, shown } = asked({ x: x - 900, y: y - 60 }, [])
        const open = opens(-200)
        const { width, height } = Side
        const middle = {
            x: open.x - 40 + width / Scale / 2,
            y: open.y + height / Scale / 2
        }
        state.held = { ...state.held, shows: () => middle }
        focus.handMoved()
        const placed = shown.length
        state.popup = undefined
        focus.settle()
        expect(shown).toHaveLength(placed)
        const by = { x: open.x - 40, y: open.y }
        expect(distance(closes('on'), asked(by, []).closes('on'))).toBeLessThan(0.01)
    })

    it('opened and closed three times, it ends where it began', () => {
        const corner = { x: x - 900, y: y - 60 }
        const { opens, closes } = asked(corner, [])
        const open = opens(-200)
        for (let time = 0; time < 3; time += 1) {
            expect(distance(closes(), corner)).toBeLessThan(0.01)
            expect(distance(opens(-200), open)).toBeLessThan(0.01)
        }
    })
})

describe('Contract, Pick framing: in full screen held sideways what is lit rests above the hand’s strip', () => {
    const Full = { width: 796, height: 311 }
    const Strip = 101
    const inFull = (now: Partial<Changing> = {}) => {
        const strip = { px: 0 }
        const table = heldSideways({ view: Full, ...now }, { handStrip: () => strip.px })
        return { ...table, strip }
    }

    it('a pick under the strip slides up to 12 px over it, at the same size', () => {
        const { pick, settle, drawn, strip } = inFull()
        strip.px = Strip
        const { corner } = settle()
        const rect = around(corner.x + 700, corner.y + 500)
        pick.frame = pickOf('a', rect)
        settle()
        expect(drawn(rect).bottom).toBeCloseTo(Full.height - Strip - Edge)
    })

    it('one at the table’s own foot comes clear of the strip too', () => {
        const { pick, settle, drawn, strip } = inFull()
        strip.px = Strip
        settle()
        const rect = around(TableArea.x + 1100, TableArea.y + TableArea.height - 50, 90)
        pick.frame = pickOf('a', rect)
        settle()
        expect(drawn(rect).bottom).toBeLessThanOrEqual(Full.height - Strip)
    })

    it('what a dawn brings at the table’s foot is slid clear of the strip', () => {
        const { x, y, width, height } = TableArea
        const { focus } = heldSideways(
            { view: Full },
            {
                handStrip: () => Strip,
                shown: () => ({
                    x: x + 600,
                    y,
                    width: Full.width / Scale,
                    height: Full.height / Scale,
                    scale: Scale
                })
            }
        )
        const rect = around(x + width / 2, y + height - 50, 90)
        const corner = focus.along()?.bring([rect])
        assertExists(corner, 'It stands under the strip')
        const foot = (rect.y + rect.height - corner.y) * Scale
        expect(foot).toBeLessThanOrEqual(Full.height - Strip)
    })

    it('the small guild boards come in whole over the strip', () => {
        const { focus, settle, strip } = inFull({ sides: { west: true, east: true } })
        strip.px = Strip
        settle()
        expect(focus.boardsIn).toBe(true)
        expect(focus.boardsSize).toBeCloseTo(smallSizeOf((Full.height - Strip) / Scale))
    })

    it('a pick that keeps the view does so for a pawn over the strip, and slides one from under it', () => {
        const { pick, settle, drawn, strip } = inFull()
        strip.px = Strip
        const { corner } = settle()
        const lighting = (box: BoundingBox) =>
            pickOf('vessel', TableArea, {
                keepsView: true,
                place: () => ({ anchors: [], lit: [{ box, own: true }] })
            })
        pick.frame = lighting(around(corner.x + 700, corner.y + 200))
        expect(distance(settle().corner, corner)).toBe(0)
        const under = around(corner.x + 700, corner.y + 500)
        expect(drawn(under).bottom).toBeLessThan(Full.height)
        pick.frame = { ...lighting(under), key: 'tile' }
        settle()
        expect(drawn(under).bottom).toBeCloseTo(Full.height - Strip - Edge)
    })

    it('with nothing lit the map stays as it stands when the strip comes', () => {
        const { settle, strip } = inFull()
        const { corner } = settle()
        strip.px = Strip
        expect(distance(settle().corner, corner)).toBe(0)
    })

    const tallPick = (now: Partial<Changing> = {}) => {
        const table = inFull(now)
        const { pick, settle, strip } = table
        strip.px = Strip
        const { corner } = settle()
        const space = SpaceCentres['space.badlands.3']
        const head = around(space.x, space.y)
        const foot = around(space.x - 500, space.y + 310)
        const boxes = [head, foot]
        const rect = { x: foot.x - 20, y: head.y - 20, width: 640, height: 480 }
        const frame = { place: () => ({ anchors: [], lit: boxes.map(asLit) }) }
        pick.frame = pickOf('a', rect, frame)
        settle()
        const open = (key = 'a picked') => {
            pick.frame = pickOf(key, rect, {
                place: () => ({ anchors: [around(space.x, space.y, 130)], lit: [asLit(foot)] }),
                popupAnchor: 'space:space.badlands.3'
            })
        }
        return { ...table, corner, head, foot, open }
    }
    const asLit = (box: BoundingBox) => ({ box, own: true })
    const Room = Full.height - Strip

    it.each([
        ['another name', 'a picked'],
        ['the same', 'a']
    ])(
        'a popup opened by a space that stands whole over the strip moves nothing, its pick by %s',
        (_, key) => {
            const { settle, shown, drawn, head, foot, open } = tallPick()
            for (const ring of [head, foot]) {
                expect(drawn(ring).top).toBeGreaterThanOrEqual(0)
                expect(drawn(ring).bottom).toBeLessThanOrEqual(Room)
            }
            const slides = shown.length
            open(key)
            settle()
            expect(shown).toHaveLength(slides)
        }
    )

    it('a popup that asks for a room the view has already moves nothing', () => {
        const { state, settle, shown, open } = tallPick()
        const slides = shown.length
        open()
        state.popup = { width: 114, height: 96, side: 'top' }
        settle()
        expect(shown).toHaveLength(slides)
    })

    it('a popup that asked for more room first ends where one that never did', () => {
        const placed = (first?: PopupRoom) => {
            const { state, settle, open } = tallPick()
            open()
            state.popup = first
            settle()
            state.popup = { width: 114, height: 110, side: 'top' }
            return settle().corner
        }
        const more = { width: 200, height: 150, side: 'top' } as const
        expect(distance(placed(more), placed())).toBeCloseTo(0)
    })

    it('a popup with no room by its space slides the map from where it stands, and cuts no ring it can keep', () => {
        const { state, pick, settle, drawn, strip } = inFull()
        strip.px = Strip
        const { corner } = settle()
        const space = SpaceCentres['space.badlands.3']
        const own = around(space.x, space.y)
        const other = around(space.x - 500, space.y + 60)
        const lit = [own, other].map(asLit)
        pick.frame = pickOf('a', unionOfBoxes([own, other]), {
            place: () => ({ anchors: [], lit })
        })
        const before = settle().corner
        pick.frame = pickOf('a picked', unionOfBoxes([own, other]), {
            place: () => ({ anchors: [own], lit: [asLit(other)] }),
            popupAnchor: 'space:space.badlands.3'
        })
        state.popup = { width: 114, height: 130, side: 'top' }
        const after = settle().corner
        const { top, bottom } = drawn(own)
        expect(Math.max(top, Room - bottom)).toBeGreaterThanOrEqual(130 + 8)
        expect(drawn(other).top).toBeGreaterThanOrEqual(0)
        expect(drawn(other).bottom).toBeLessThanOrEqual(Room)
        expect(distance(after, before)).toBeLessThanOrEqual(distance(after, corner) + 0.01)
        expect(after.x).toBeCloseTo(before.x)
    })

    describe('the rest on the seat’s pawns takes no count of it', () => {
        const near = [around(900, 480), around(1000, 700)]
        const held = { scale: Scale, actions: 1, pawns: near }

        it('on a table as it opened, the strip comes', () => {
            const { corner } = inFull({ held }).settle()
            const { settle, strip } = inFull({ held })
            strip.px = Strip
            expect(distance(settle().corner, corner)).toBeLessThan(0.01)
        })

        it('as a turn begins with a pawn out of view, the strip up', () => {
            const restOf = (px: number) => {
                const { state, settle, strip } = inFull({ held })
                const before = settle().corner
                strip.px = px
                state.held = { ...held, turn: 1, actions: 2, pawns: [around(2150, 640)] }
                return { before, after: settle().corner }
            }
            const { before, after } = restOf(0)
            expect(distance(after, before)).toBeGreaterThan(100)
            expect(distance(restOf(Strip).after, after)).toBeLessThan(0.01)
        })
    })

    it('two lit places of a pick too wide for the view are drawn above the strip', () => {
        const { pick, settle, drawn, strip } = inFull()
        strip.px = Strip
        const { corner } = settle()
        const lit = [
            { x: 300, y: 560 },
            { x: 1000, y: 560 },
            { x: 3000, y: 200 }
        ].map(({ x, y }) => ({ box: around(corner.x + x, corner.y + y), own: true }))
        pick.frame = pickOf('a', around(corner.x + 1500, corner.y + 400, 3000), {
            place: () => ({ anchors: [], lit })
        })
        settle()
        for (const { box } of lit.slice(0, 2)) {
            expect(drawn(box).bottom).toBeLessThanOrEqual(Full.height - Strip)
        }
    })
})

describe('Contract, Phone layout: held sideways the guild boards come in small', () => {
    const Both = { west: true, east: true }

    it('over a map that keeps its place, and at one size while the view grows', () => {
        const { state, focus, pick, settle, slides, sizes, boards } = heldSideways()
        const { corner } = settle()
        state.sides = Both
        pick.frame = pickOf('boards', TableArea)
        expect(distance(settle().corner, corner)).toBe(0)
        expect(focus.boardsIn).toBe(true)
        const { boardsSize } = focus
        expect(boardsSize).toBeCloseTo(0.4, 1)
        expect(sizes.at(-1)?.[0]).toBe(Scale)
        expect(boards.at(-1)).toBe(boardsSize)
        const slide = slides.at(-1)
        state.view = Tall
        expect(distance(settle().corner, corner)).toBe(0)
        expect(focus.boardsSize).toBe(boardsSize)
        expect(sizes.at(-1)?.[0]).toBe(Scale)
        expect(boards.at(-1)).toBe(boardsSize)
        expect(slides.at(-1)).toEqual(slide)
        state.sides = undefined
        pick.frame = undefined
        expect(distance(settle().corner, corner)).toBe(0)
        expect(slides.at(-1)).toEqual(InPlace)
        expect(focus.boardsSize).toBe(1)
        expect(boards.at(-1)).toBe(1)
        expect(sizes.at(-1)?.[0]).toBe(Scale)
    })

    it('both sides on the narrow phone too, and one alone for a reeve', () => {
        const { state, focus, settle, slides } = heldSideways({ view: Small, sides: Both })
        settle()
        expect(focus.boardsIn).toBe(true)
        state.sides = { west: true, east: false }
        settle()
        expect(slides.at(-1)?.east).toBe(0)
        expect(slides.at(-1)?.small?.east.size).toBe(1)
        expect(slides.at(-1)?.small?.west.size).toBeLessThan(0.4)
    })

    it('a table that opens under a grown board has the six as they came in', () => {
        const { focus, settle } = heldSideways({ sides: Both })
        settle()
        const { boardsSize } = focus
        expect(boardsSize).toBeLessThan(0.5)
        const grownBy = () => Tall.height - Side.height
        const anew = heldSideways({ sides: Both, view: Tall }, { grownBy })
        anew.pick.grown = 'merchant'
        anew.pick.frame = pickOf('grown', TableArea)
        anew.settle()
        expect(anew.focus.boardsSize).toBeCloseTo(boardsSize)
        anew.focus.viewRefitted()
        expect(anew.focus.boardsSize).toBeCloseTo(boardsSize)
    })
})

describe('R-3.16.3 Contract, Feast: held sideways the meeting spaces stand between the boards', () => {
    const Both = { west: true, east: true }
    const meeting = (key: string, ...boxes: BoundingBox[]): MeetingFrame => ({
        key,
        rect: unionOfBoxes(boxes),
        at: () => unionOfBoxes(boxes),
        clear: () => true,
        boxes: () => boxes
    })
    const between = (box: ReturnType<ReturnType<typeof heldSideways>['drawn']>, size: number) => {
        const side = GuildAreaWidth * size * Scale
        return (
            box.left >= side &&
            box.right <= Side.width - side &&
            box.top >= 0 &&
            box.bottom <= Side.height
        )
    }

    it('the map slides for them, and stays as a board grows', () => {
        const spaces: { now: MeetingFrame | undefined } = { now: undefined }
        const { state, focus, pick, settle, drawn } = heldSideways({}, { meets: () => spaces.now })
        const { corner } = settle()
        const first = around(corner.x + 60, corner.y + 200, 160)
        const second = around(corner.x + 260, corner.y + 220, 100)
        state.sides = Both
        pick.frame = pickOf('two', TableArea)
        spaces.now = meeting('two', first, second)
        const at = settle().corner
        expect(at.x).toBeLessThan(corner.x)
        expect(between(drawn(first), focus.boardsSize)).toBe(true)
        expect(between(drawn(second), focus.boardsSize)).toBe(true)
        expect(focus.unseen).toEqual([])
        expect(focus.boardsHold).toBe(true)
        pick.grown = 'merchant'
        pick.frame = pickOf('grown', TableArea)
        state.view = Tall
        expect(distance(settle().corner, at)).toBeCloseTo(0)
        expect(focus.unseen).toEqual([])
    })

    it('one too far off glows and frees the map; a hand brings it in, the boards at the view’s edges', () => {
        const shows: { at: TableView | undefined } = { at: undefined }
        const spaces: { now: MeetingFrame | undefined } = { now: undefined }
        const { state, focus, pick, settle, drawn, slides } = heldSideways(
            {},
            { shown: () => shows.at, meets: () => spaces.now }
        )
        const { corner } = settle()
        const first = around(corner.x + 300, corner.y + 200, 100)
        const far = around(corner.x + 1100, corner.y + 200, 100)
        state.sides = Both
        pick.frame = pickOf('far', TableArea)
        spaces.now = meeting('far', first, far)
        const at = settle().corner
        expect(between(drawn(first), focus.boardsSize)).toBe(true)
        expect(focus.unseen).toHaveLength(1)
        expect(focus.boardsHold).toBe(false)
        focus.handMoved()
        const width = Side.width / Scale
        const height = Side.height / Scale
        shows.at = { x: at.x + 300, y: at.y, width, height, scale: Scale }
        focus.boardsKeepTo(shows.at)
        expect(guildStandOf(slides[slides.length - 1], 'merchant').x).toBeCloseTo(
            at.x + 300 - focus.boardsSize * GuildAreas.merchant.x
        )
        focus.settle()
        focus.handRests()
        expect(between(drawn(far), focus.boardsSize)).toBe(true)
        expect(focus.unseen).toHaveLength(1)
        expect(focus.unseen[0].past).toBe('left')
    })
})

describe('Contract, Pick framing: held sideways a pick that keeps the view', () => {
    const lighting = (...boxes: BoundingBox[]): PickFrame =>
        pickOf('vessel', TableArea, {
            keepsView: true,
            place: () => ({ anchors: [], lit: boxes.map((box) => ({ box, own: true })) })
        })

    it('moves nothing while one of what it lights is whole in view', () => {
        const { shown, settle, pick } = heldSideways()
        const { corner } = settle()
        const inView = around(corner.x + 600, corner.y + 200)
        pick.frame = lighting(around(corner.x - 300, corner.y + 200), inView)
        expect(distance(settle().corner, corner)).toBe(0)
        expect(shown).toHaveLength(1)
    })

    it('a map a hand has moved stays where it left it while a lit pawn is in view there, and after', () => {
        const middle = { x: 1500, y: 500 }
        const { state, focus, settle, pick } = heldSideways()
        const opened = settle().corner
        state.held = { ...state.held, shows: () => middle }
        focus.handMoved()
        const left = {
            x: middle.x - Side.width / Scale / 2,
            y: middle.y - Side.height / Scale / 2
        }
        pick.frame = lighting(around(opened.x + 20, 500), around(middle.x + 200, middle.y))
        expect(distance(settle().corner, left)).toBeLessThan(0.1)
        pick.frame = undefined
        expect(distance(settle().corner, left)).toBeLessThan(0.1)
    })

    it('slides to the nearest alone, and once, though the view grows under it', () => {
        const { state, settle, pick, drawn } = heldSideways()
        const { corner } = settle()
        const width = Side.width / Scale
        const nearest = around(corner.x + width + 60, corner.y + 200)
        pick.frame = lighting(around(corner.x - 400, corner.y + 200), nearest)
        const slid = settle().corner
        expect(slid.y).toBeCloseTo(corner.y)
        expect(drawn(nearest).right).toBeCloseTo(Side.width - Edge, 0)
        state.view = Tall
        expect(distance(settle().corner, slid)).toBeLessThan(0.1)
    })
})

describe('Contract, Phone layout: held sideways the whole table is a look', () => {
    const table = { x: 0, y: 0, width: TableArea.width, height: TableArea.height }

    it('R-3.7.4 a pick taller than the view, its map at a rest of its own, is back there on the plus', () => {
        const { focus, pick, shown, wholes, settle } = heldSideways()
        settle()
        pick.frame = pickOf('pilfer', { x: 1500, y: 180, width: 120, height: 560 })
        const rest = settle().corner
        const placed = shown.length
        focus.showWhole()
        expect(wholes).toEqual([table])
        settle()
        expect(shown).toHaveLength(placed)
        expect(focus.showMap()).toBe(true)
        expect(distance(shown[shown.length - 1].corner, rest)).toBeLessThan(0.01)
        expect(focus.showMap()).toBe(false)
    })

    it('the next pick puts the map back at its size, from where it stood', () => {
        const middle = { x: TableArea.x + TableArea.width / 2, y: TableArea.y + 200 }
        const { focus, pick, settle } = heldSideways({
            held: { scale: Scale, actions: 1, pawns: [around(700, 400)], shows: () => middle }
        })
        const { corner } = settle()
        focus.handTouched()
        focus.showWhole()
        pick.frame = pickOf('move', around(corner.x + 300, corner.y + 200))
        expect(distance(settle().corner, corner)).toBeLessThan(0.01)
    })
})

describe('R-4.12 Contract, Phone layout: a dawn that begins with the whole table up', () => {
    const whole = { x: 0, y: 0, width: TableArea.width, height: TableArea.height, scale: 0.2 }
    const lookedAt = () => {
        const shows = heldSideways(
            {},
            {
                shown: () => whole,
                tableDrawn: () => ({ height: TableArea.height + CornerRowBand, middled: false })
            }
        )
        const { corner } = shows.settle()
        shows.focus.showWhole()
        return { ...shows, corner }
    }

    it('has the map back where it stood, and its steps slide from there at its one size', () => {
        const { focus, shown, corner } = lookedAt()
        focus.begin()
        expect(distance(shown[shown.length - 1].corner, corner)).toBeLessThan(0.01)
        expect(focus.shownScale()).toBeCloseTo(Scale)
        const along = focus.along()
        assertExists(along, 'its steps may slide it')
        expect(distance(along.stands, corner)).toBeLessThan(0.01)
        expect(along.bring([around(corner.x + 300, corner.y + 200)])).toBeUndefined()
        expect(
            along.bring([around(corner.x + Side.width / Scale + 300, corner.y + 200)])
        ).toBeDefined()
        focus.slideTo({ x: corner.x + 400, y: corner.y })
        expect(shown[shown.length - 1].corner.x).toBeCloseTo(corner.x + 400)
        expect(focus.showMap()).toBe(false)
    })

    it('leaves a map alone that is not looked at whole', () => {
        const { focus, shown, settle } = heldSideways()
        settle()
        const placed = shown.length
        focus.begin()
        expect(shown).toHaveLength(placed)
    })
})

describe('Contract, The board’s view: held sideways a map a hand moved keeps its head', () => {
    it('is placed where the hand let it stand, at its size, and only then', () => {
        const left = { x: 700, y: 150, width: Side.width / Scale, height: Side.height / Scale }
        const { focus, shown, settle } = heldSideways(
            {},
            { shown: () => ({ ...left, scale: Scale }) }
        )
        settle()
        const placed = shown.length
        focus.handRests()
        expect(shown).toHaveLength(placed)
        focus.handMoved()
        focus.handRests()
        expect(shown).toHaveLength(placed + 1)
        expect(shown[placed].animate).toBe(false)
        expect(distance(shown[placed].corner, left)).toBeLessThan(0.01)
    })
})

describe('Contract, The board’s view: held sideways a view that grows past the table’s foot', () => {
    const lowest = ({ height }: { height: number }) =>
        TableArea.y + TableArea.height + CornerRowBand / Scale - height / Scale

    function byTheFoot(setting: Partial<BoardFocusSetting> = {}) {
        const table = heldSideways({}, setting)
        const { state, pick, settle } = table
        settle()
        pick.frame = pickOf('a', around(1300, TableArea.y + TableArea.height - 60))
        const { corner } = settle()
        expect(corner.y).toBeGreaterThan(lowest(Tall))
        return {
            ...table,
            corner,
            passes: () => {
                pick.frame = undefined
                state.held = { ...state.held, actions: 2 }
                settle()
                state.view = Tall
                return settle()
            }
        }
    }

    it('has the map slide down to the zoom row’s room over its foot, once, and across not at all', () => {
        const { corner, passes, settle, shown } = byTheFoot()
        const moves = shown.length
        const slid = passes()
        expect(slid.corner.y).toBeCloseTo(lowest(Tall))
        expect(slid.corner.x).toBeCloseTo(corner.x)
        expect(slid.animate).toBe(true)
        settle()
        expect(shown).toHaveLength(moves + 1)
    })

    it('with reduced motion has it there at once', () => {
        const { corner, animate } = byTheFoot({ animate: () => false }).passes()
        expect(corner.y).toBeCloseTo(lowest(Tall))
        expect(animate).toBe(false)
    })

    it('has it back where it stood as the hand comes back, for an Undo and for the next turn', () => {
        const { corner, passes, settle, state } = byTheFoot()
        passes()
        state.view = Side
        state.held = { ...state.held, actions: 1 }
        expect(distance(settle().corner, corner)).toBeLessThan(0.01)

        const next = byTheFoot()
        const { x, y } = next.passes().corner
        const pawns = [around(x + 400, y + 300)]
        next.state.held = { ...next.state.held, actions: 7, turn: 7, pawns }
        next.settle()
        next.state.view = Side
        expect(distance(next.settle().corner, next.corner)).toBeLessThan(0.01)
    })

    it('leaves alone a map a hand has moved', () => {
        const { focus, pick, shown, state, settle } = byTheFoot()
        focus.handMoved()
        const moves = shown.length
        pick.frame = undefined
        state.view = Tall
        settle()
        expect(shown).toHaveLength(moves)
    })

    it('moves nothing while pieces fly, then slides once', () => {
        const { pick, passes, shown } = byTheFoot()
        const moves = shown.length
        pick.flying = true
        passes()
        expect(shown).toHaveLength(moves)
        pick.flying = false
        expect(passes().corner.y).toBeCloseTo(lowest(Tall))
        expect(shown).toHaveLength(moves + 1)
    })

    it('slides from there to what is asked next, which keeps the place it takes', () => {
        const { focus, passes, state, settle } = byTheFoot()
        state.held = { ...state.held, watches: true }
        const { corner } = passes()
        expect(focus.showAct([around(corner.x + 300, corner.y + 200)])).toBe(false)
        expect(focus.showAct([around(corner.x + 1500, corner.y + 200)])).toBe(true)
        const acted = settle().corner
        expect(acted.x).toBeGreaterThan(corner.x + 100)
        expect(acted.y).toBeCloseTo(corner.y)
        state.view = Side
        expect(distance(settle().corner, acted)).toBeLessThan(0.01)
    })

    it('a pick opened meanwhile keeps the place the map has for it', () => {
        const { passes, pick, state, settle } = byTheFoot()
        const { corner } = passes()
        pick.frame = pickOf('b', around(corner.x + 400, corner.y + 200))
        expect(distance(settle().corner, corner)).toBe(0)
        state.view = Side
        settle()
        pick.frame = undefined
        expect(distance(settle().corner, corner)).toBe(0)
    })

    it('holds still under the guild boards, and slides once they leave', () => {
        const { corner, pick, state, settle } = byTheFoot()
        state.sides = { west: true, east: true }
        pick.frame = pickOf('boards', TableArea)
        settle()
        state.view = Tall
        expect(distance(settle().corner, corner)).toBeLessThan(0.01)
        state.sides = undefined
        pick.frame = undefined
        expect(settle().corner.y).toBeCloseTo(lowest(Tall))
    })

    it('has the plus put the map back clear of it too, but where a hand had left it', () => {
        const { focus, pick, state, shown, settle } = byTheFoot()
        pick.frame = undefined
        settle()
        focus.showWhole()
        state.view = Tall
        focus.showMap()
        expect(shown[shown.length - 1].corner.y).toBeCloseTo(lowest(Tall))

        const hands = byTheFoot()
        hands.pick.frame = undefined
        hands.focus.handMoved()
        hands.focus.showWhole()
        hands.state.view = Tall
        hands.focus.showMap()
        const { corner } = hands.shown[hands.shown.length - 1]
        expect(distance(corner, hands.corner)).toBeLessThan(0.01)
    })
})

describe('Contract, Watching: held sideways the map goes where another seat acts', () => {
    const watching: HeldMap = { scale: Scale, actions: 1, pawns: [], watches: true }
    const far = around(1900, 400)

    it('slides once to what is out of view, and for nothing in view', () => {
        const { focus, shown, settle, drawn } = heldSideways({ held: watching })
        settle()
        expect(focus.showAct([far])).toBe(true)
        const { left, right } = drawn(far)
        expect(left).toBeGreaterThanOrEqual(0)
        expect(right).toBeLessThanOrEqual(Side.width)
        const slid = shown.length
        expect(focus.showAct([far])).toBe(false)
        settle()
        expect(shown).toHaveLength(slid)
    })

    it('is on its way until it stands there, though its view is sized anew meanwhile', () => {
        const { width, height } = Side
        const now = { corner: { x: 0, y: 0 } }
        const { focus, settle, shown } = heldSideways(
            { held: watching },
            {
                shown: () => ({
                    ...now.corner,
                    width: width / Scale,
                    height: height / Scale,
                    scale: Scale
                }),
                tableDrawn: () => ({ height: TableArea.height, middled: false })
            }
        )
        now.corner = settle().corner
        expect(focus.isComing()).toBe(false)
        expect(focus.showAct([far])).toBe(true)
        expect(focus.isComing()).toBe(true)
        focus.viewRefitted()
        expect(focus.isComing()).toBe(true)
        now.corner = shown[shown.length - 1].corner
        expect(focus.isComing()).toBe(false)
    })

    it('stays for a seat with a decision of its own, a map a hand has moved and the whole table', () => {
        const own = heldSideways({ held: { ...watching, watches: false } })
        own.settle()
        expect(own.focus.showAct([far])).toBe(false)

        const moved = heldSideways({ held: watching })
        moved.settle()
        moved.focus.handMoved()
        expect(moved.focus.showAct([far])).toBe(false)

        const whole = heldSideways({ held: watching })
        whole.settle()
        whole.focus.showWhole()
        expect(whole.focus.showAct([far])).toBe(false)
    })

    it('goes there again after the minus and the plus, but not on a map a hand had moved before them', () => {
        const { focus, settle } = heldSideways({ held: watching })
        settle()
        focus.showWhole()
        focus.showWhole()
        focus.showMap()
        expect(focus.showAct([far])).toBe(true)

        const moved = heldSideways({ held: watching })
        moved.settle()
        moved.focus.handMoved()
        moved.focus.showWhole()
        moved.focus.showMap()
        expect(moved.focus.showAct([far])).toBe(false)
    })
})
