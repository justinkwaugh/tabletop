import { describe, expect, it } from 'vitest'
import type { BoundingBox } from '@tabletop/common'
import { holds, meets } from './boxes.js'
import { ViewAlong } from './dawnView.js'
import { edgeGlows } from './edgeGlows.js'
import { unionOfBoxes } from './packedChips.js'
import { placeInView, stageView, type SeenTab, type StageView } from './stageView.js'

const View = { width: 600, height: 400, scale: 0.5, inside: { x: 12, y: 12 }, pastFoot: 0 }
const Above = { left: 0, right: 0, head: 0, foot: 40, width: 276, height: 136 }
const Beside = { left: 112, right: 0, head: 0, foot: 0, width: 164, height: 176 }
const From = { x: 500, y: 300 }

const box = (x: number, y: number): BoundingBox => ({ x, y, width: 60, height: 40 })
const tab = (playerId: string, x: number, y = 400): SeenTab => ({
    playerId,
    box: box(x, y),
    seen: box(x, y)
})
const along = () => new ViewAlong(From, [[Above, Beside]], View)

/** A phone's, in board units, with no strip under it. */
const Foot = { zoomRow: { width: 224, height: 80 }, strip: 0 }
const stage = (tabs: readonly SeenTab[], viewer?: string) =>
    stageView(() => tabs, viewer, along(), Foot)
const namesWhole = (tabs: readonly SeenTab[], { table: { shown } }: StageView) =>
    tabs.filter(({ box: at }) => shown && holds(shown.view, at) && !meets(at, shown.zoomRow))

describe('Contract, Pick framing: the part of the map a stage of the final scores shows', () => {
    it('stands still where every tab is in view, one by the zoom row and one over it too', () => {
        const tabs = [tab('ana', 540), tab('bram', 1000), tab('cleo', 800, 620)]
        for (const all of [tabs, []]) {
            const { corner, table } = stage(all, 'ana')
            expect(corner).toBeUndefined()
            expect(table).toEqual({
                scale: 0.5,
                shown: {
                    view: { ...From, width: 600, height: 400 },
                    zoomRow: { x: 500, y: 620, width: 224, height: 80 },
                    scale: 0.5
                }
            })
        }
    })

    it('slides as little as brings them all in whole, 12 px inside the edge', () => {
        const { corner, table } = stage([tab('ana', 1100), tab('bram', 700)], 'ana')
        // 1160, and 24 board units for 12 px, less the view's 600.
        expect(corner).toEqual({ x: 584, y: 300 })
        expect(table.shown?.view).toMatchObject({ x: 584, y: 300 })
    })

    it('with too many for one view, shows most of the viewer’s own, then as many of the rest', () => {
        const tabs = [
            tab('ana', 300),
            tab('ana', 400),
            tab('ana', 500),
            tab('bram', 1500),
            tab('bram', 1300),
            tab('cleo', 1700),
            tab('cleo', 900)
        ]
        expect(namesWhole(tabs, stage(tabs, 'bram'))).toEqual(tabs.slice(3, 6))
        expect(namesWhole(tabs, stage(tabs, 'cleo'))).toEqual(tabs.slice(3, 6))
        expect(namesWhole(tabs, stage(tabs, 'ana'))).toEqual(tabs.slice(0, 3))
    })

    it('with no viewer, or none of its own, shows most of them, by the shorter slide', () => {
        const tabs = [tab('ana', 300), tab('ana', 1500), tab('bram', 1600), tab('ana', 1700)]
        for (const viewer of [undefined, 'dov']) {
            expect(namesWhole(tabs, stage(tabs, viewer))).toEqual(tabs.slice(1))
        }
        const even = [tab('ana', 200), tab('bram', 1700)]
        expect(namesWhole(even, stage(even))).toEqual([even[0]])
    })

    it('counts a tab under the zoom row as not shown, and goes where the view shows it', () => {
        const tabs = [tab('ana', 520, 640), tab('bram', 1700, 640)]
        const place = stage(tabs, 'ana')
        expect(place.corner).toBeDefined()
        expect(namesWhole(tabs, place)).toEqual([tabs[0]])
    })

    it('counts first the tabs whose places show by them', () => {
        const [far, near, last] = [tab('ana', 300), tab('ana', 1500), tab('ana', 1700)]
        const by = box(1780, 400)
        const beside = { ...last, by, seen: unionOfBoxes([last.box, by]) }
        const tabs = [far, near, beside]
        const place = stage(tabs, 'ana')
        expect(namesWhole(tabs, place)).toEqual([near, beside])
        // The shortest slide that holds both ends at 1764, short of its place's middle.
        expect(place.table.shown?.view.x).toBeGreaterThanOrEqual(1210)
    })

    it('goes where most are whole once each stands by what the view shows', () => {
        const [near, right, far] = [tab('ana', 520), tab('ana', 1500), tab('ana', 2100)]
        const moved = tab('ana', 2020)
        const place = stageView(
            ({ shown }) => [near, right, shown && shown.view.x > 1000 ? moved : far],
            'ana',
            along(),
            Foot
        )
        expect(namesWhole([near, right, moved], place)).toEqual([right, moved])
    })

    it('one tab too far: the edge it stands wholly past glows, and no other', () => {
        const inPx = ({ x, y, width, height }: BoundingBox) => ({
            x: (x - From.x) * View.scale,
            y: (y - From.y) * View.scale,
            width: width * View.scale,
            height: height * View.scale
        })
        const size = { width: 300, height: 200 }
        const edges = (tabs: readonly ReturnType<typeof tab>[]) =>
            edgeGlows(
                tabs.map(({ seen }) => inPx(seen)),
                size
            ).map(({ edge }) => edge)
        expect(edges([tab('ana', 600), tab('bram', 1500)])).toEqual(['right'])
        expect(edges([tab('ana', 600), tab('bram', 1070)])).toEqual([])
        expect(edges([tab('ana', 100), tab('bram', 1500)])).toEqual(['left', 'right'])
    })
})

describe('Contract, Game end: where a tab stands that the view would cut', () => {
    const shown = {
        view: { x: 0, y: 0, width: 600, height: 400 },
        zoomRow: { x: 0, y: 320, width: 224, height: 80 },
        scale: 0.5
    }
    const at = (x: number, y: number) => ({ box: box(x, y) })
    type Place = ReturnType<typeof at>
    const among =
        (...places: readonly Place[]) =>
        (passes: (place: Place) => boolean) =>
            places.find(passes)

    const by = box(300, 200)

    it('keeps its first place while that is whole, or while nothing is said of the view', () => {
        const others = among(at(200, 100))
        expect(placeInView(at(100, 100), shown, by, others)).toEqual(at(100, 100))
        expect(placeInView(at(580, 100), undefined, by, others)).toEqual(at(580, 100))
    })

    it('cut by an edge or under the zoom row, it goes where it is whole; else wholly past', () => {
        for (const first of [at(580, 100), at(300, 390), at(100, 330), at(200, 300)]) {
            const past = at(700, 100)
            const cut = at(570, 90)
            const whole = at(400, 200)
            expect(placeInView(first, shown, by, among(past, cut, whole))).toEqual(whole)
            expect(placeInView(first, shown, by, among(cut), among(cut, whole, past))).toEqual(past)
            expect(placeInView(first, shown, by, among(cut), among(cut, whole))).toEqual(whole)
            expect(placeInView(first, shown, by, among(cut))).toEqual(first)
        }
    })

    it('goes 12 px off the edge where a place by it has the room, else it keeps its own', () => {
        const close = at(530, 100)
        expect(placeInView(close, shown, by, among(at(532, 90), at(500, 90)))).toEqual(at(500, 90))
        expect(placeInView(close, shown, by, among(at(532, 90)))).toEqual(close)
    })

    it('with what earned it out of view it comes to no other place in view, but goes past', () => {
        const away = box(620, 100)
        const [cut, whole, past] = [at(580, 100), at(400, 200), at(700, 100)]
        expect(placeInView(cut, shown, away, among(whole), among(whole, past))).toEqual(past)
        expect(placeInView(cut, shown, away, among(whole), among(whole))).toEqual(whole)
        expect(placeInView(at(530, 100), shown, away, among(whole))).toEqual(at(530, 100))
    })
})
