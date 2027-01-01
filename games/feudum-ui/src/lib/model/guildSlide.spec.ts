import { GuildIds } from '@tabletop/feudum'
import { describe, expect, it } from 'vitest'
import {
    GuildAreaHeight,
    GuildAreas,
    GuildAreaWidth,
    guildBoardOn,
    MapArea,
    TableArea,
    westGuild
} from '$lib/utils/boardGeometry.js'
import { guildTarget, reeveTarget, spaceTarget } from './boardOffer.js'
import { overlapOf } from './boxes.js'
import {
    betweenSides,
    columnsOf,
    guildSlideOf,
    guildStandOf,
    InPlace,
    MeetingShare,
    outOfSight,
    sameSlide,
    sidesFit,
    sideSlid,
    sidesIn,
    sizeAbreast,
    sizeClearOf,
    slideBetween,
    slidTo,
    smallSizeOf,
    smallSlideOf,
    type GuildSlide
} from './guildSlide.js'

const Both = { west: true, east: true }

describe('Contract, Guild and Feast: which sides a pick brings in', () => {
    it('R-3.16 the Guild card’s pick brings in both, whatever it lights', () => {
        expect(sidesIn('guild', [guildTarget('merchant')])).toEqual(Both)
        expect(sidesIn('grown', [])).toEqual(Both)
        expect(sidesIn('pair', [])).toEqual(Both)
    })

    it('R-4.6.3 a trade turned to the map lets them go', () => {
        expect(sidesIn('map', [spaceTarget('space.desert.1')])).toBeUndefined()
    })

    it('R-4.7 a reeve asked on a board brings in that side alone', () => {
        expect(sidesIn(undefined, [reeveTarget('guild.merchant.track.master')])).toEqual({
            west: true,
            east: false
        })
        expect(sidesIn(undefined, [reeveTarget('guild.monk.track.journeyman')])).toEqual({
            west: false,
            east: true
        })
        expect(sidesIn(undefined, [guildTarget('knight')])).toEqual({ west: false, east: true })
    })

    it('a pick of the map, or none, brings in neither', () => {
        expect(sidesIn(undefined, [])).toBeUndefined()
        expect(sidesIn(undefined, [spaceTarget('space.desert.1')])).toBeUndefined()
    })

    it('the same sides are the same value, so nothing settles the view again', () => {
        expect(sidesIn('guild', [])).toBe(sidesIn('grown', [guildTarget('monk')]))
    })
})

describe('Contract, Guild and Feast: how far each side slides', () => {
    it('each side’s outer edge meets the edge of what the view shows', () => {
        const shown = { x: 800, width: 900 }
        const slide = guildSlideOf(Both, shown)
        for (const guild of GuildIds) {
            const x = GuildAreas[guild].x + guildStandOf(slide, guild).x
            if (GuildAreas[guild].x < 1000) {
                expect(x).toBeCloseTo(shown.x)
            } else {
                expect(x + GuildAreaWidth).toBeCloseTo(shown.x + shown.width)
            }
        }
        expect(sideSlid(slide, 'west') || sideSlid(slide, 'east')).toBe(true)
    })

    it('a board already in view stays in its place', () => {
        expect(guildSlideOf(Both, TableArea)).toEqual(InPlace)
        expect(guildSlideOf(Both, { x: 0, width: 3000 })).toEqual(InPlace)
    })

    it('a side that is not asked keeps its place', () => {
        expect(guildSlideOf({ west: true, east: false }, { x: 800, width: 900 }).east).toBe(0)
    })
})

describe('Contract, Phone layout: on an upright phone both sides are drawn as large as the view holds', () => {
    /**
     * What each phone's view shows of the table at its rest: 330 px across and 343, 488 and 520
     * tall.
     */
    const Views = [
        { name: '375 x 812', across: 330, scale: 488 / 969, board: 161 },
        { name: '390 x 844', across: 343, scale: 520 / 969, board: 167.5 }
    ]

    it.each(Views)(
        'at $name six stand whole from the map’s top edge, 8 px of map between the sides, map under them',
        ({ across, scale, board }) => {
            const shown = { x: 900, width: across / scale }
            const size = sizeAbreast(Both, shown.width, 8 / scale)
            const slide = guildSlideOf(Both, shown, size)
            const boxes = GuildIds.map((guild) => ({
                guild,
                box: guildBoardOn(TableArea, guild, guildStandOf(slide, guild))
            }))
            for (const { guild, box } of boxes) {
                expect(box.width * scale, guild).toBeCloseTo(board)
                expect(box.height / box.width, guild).toBeCloseTo(GuildAreaHeight / GuildAreaWidth)
                if (westGuild(guild)) {
                    expect(box.x, guild).toBeCloseTo(shown.x)
                    expect((shown.x + shown.width - box.x - box.width) * scale).toBeCloseTo(
                        board + 8
                    )
                } else {
                    expect(box.x + box.width, guild).toBeCloseTo(shown.x + shown.width)
                }
            }
            const tops = boxes.map(({ box }) => box.y)
            const feet = boxes.map(({ box }) => box.y + box.height)
            expect(Math.min(...tops)).toBeCloseTo(MapArea.y)
            expect((MapArea.y + MapArea.height - Math.max(...feet)) * scale).toBeGreaterThan(40)
        }
    )

    it('one side alone keeps the map’s size where the view holds it, and slides as it does', () => {
        const west = { west: true, east: false }
        const shown = { x: 900, width: 655 }
        expect(sizeAbreast(west, shown.width, 16)).toBe(1)
        expect(guildSlideOf(west, shown, 1)).toEqual({ west: 900 - GuildAreas.merchant.x, east: 0 })
    })

    it('one side alone in a view narrower than its boards is drawn to its width', () => {
        const slide = guildSlideOf({ west: false, east: true }, { x: 900, width: 194 }, 0.5)
        expect(sizeAbreast({ west: false, east: true }, 194, 16)).toBe(0.5)
        expect(guildStandOf(slide, 'monk').size).toBe(0.5)
        expect(guildStandOf(slide, 'merchant')).toEqual({ x: 0, y: 0, size: 1 })
    })

    it('never larger than the map', () => {
        expect(sizeAbreast(Both, 2388, 16)).toBe(1)
    })
})

describe('Contract, Phone layout: held sideways the boards stand small at the view’s edges', () => {
    const Views = [
        {
            x: 700,
            y: 300,
            width: 468 / 0.5036,
            height: 210 / 0.5036,
            board: { width: 78, height: 55 }
        },
        {
            x: 1400,
            y: 56,
            width: 323 / 0.5036,
            height: 181 / 0.5036,
            board: { width: 64, height: 45 }
        }
    ]

    it.each(Views)(
        'six stand whole from the view’s head to over the zoom row, $board.width px wide',
        (shown) => {
            const size = smallSizeOf(shown.height - 44 / 0.5036)
            const slide = smallSlideOf(Both, shown, size)
            const boxes = GuildIds.map((guild) =>
                guildBoardOn(TableArea, guild, guildStandOf(slide, guild))
            )
            for (const [index, box] of boxes.entries()) {
                const guild = GuildIds[index]
                expect(Math.abs(box.width * 0.5036 - shown.board.width), guild).toBeLessThan(1)
                expect(Math.abs(box.height * 0.5036 - shown.board.height), guild).toBeLessThan(1)
                if (westGuild(guild)) {
                    expect(box.x, guild).toBeCloseTo(shown.x)
                } else {
                    expect(box.x + box.width, guild).toBeCloseTo(shown.x + shown.width)
                }
                expect(box.y, guild).toBeGreaterThanOrEqual(shown.y - 1e-6)
                expect(
                    (box.y + box.height - shown.y - shown.height) * 0.5036,
                    guild
                ).toBeLessThanOrEqual(-44 + 1e-6)
            }
            expect(sidesFit(Both, shown.width / size)).toBe(true)
            // At the map's own size the narrow view would hold one side alone.
            expect(sidesFit(Both, 323 / 0.5036)).toBe(false)
        }
    )

    it('one side comes in small alone, the other in its printed place at the map’s size', () => {
        const slide = smallSlideOf({ west: false, east: true }, Views[0], 0.4)
        expect(guildStandOf(slide, 'merchant')).toEqual({ x: 0, y: 0, size: 1 })
        expect(guildStandOf(slide, 'monk').size).toBe(0.4)
        expect(sideSlid(slide, 'west') || sideSlid(slide, 'east')).toBe(true)
        expect(sameSlide(slide, { ...slide, small: undefined })).toBe(false)
    })

    it('they shrink in the first half of their way in, grow in the last of it out, and stand as printed once back', () => {
        const slide = smallSlideOf(Both, Views[0], 0.4)
        const sizeAt = (from: GuildSlide, to: GuildSlide, part: number) =>
            guildStandOf(slideBetween(from, to, part), 'knight').size
        expect(sizeAt(InPlace, slide, 0.25)).toBeCloseTo(0.7)
        expect(sizeAt(InPlace, slide, 0.5)).toBeCloseTo(0.4)
        expect(sizeAt(InPlace, slide, 0.8)).toBeCloseTo(0.4)
        expect(sizeAt(slide, InPlace, 0.5)).toBeCloseTo(0.4)
        expect(sizeAt(slide, InPlace, 0.75)).toBeCloseTo(0.7)
        expect(guildStandOf(slideBetween(slide, InPlace, 1), 'knight')).toEqual({
            x: 0,
            y: 0,
            size: 1
        })
    })

    it('never larger than the map', () => {
        expect(smallSizeOf(5 * GuildAreaHeight)).toBe(1)
    })
})

describe('Contract, Guild and Feast: a view that holds both sides', () => {
    it('fits them while neither stands over the other', () => {
        expect(sidesFit(Both, 2 * GuildAreaWidth)).toBe(true)
        expect(sidesFit(Both, 2 * GuildAreaWidth - 1)).toBe(false)
        expect(sidesFit({ west: true, east: false }, GuildAreaWidth)).toBe(true)
    })
})

describe('R-3.16.3 Contract, Feast: the boards beside the meeting spaces', () => {
    /** In board units. */
    const shown = { x: 800, width: 742 }
    const middle = shown.x + shown.width / 2
    const limits = { most: MeetingShare, least: 0.34, apart: 9 }
    const boxAt = (x: number, y: number, width: number, height = 180) => ({
        x: x - width / 2,
        y,
        width,
        height
    })
    const boardsAt = (size: number) =>
        GuildIds.map((guild) =>
            guildBoardOn(TableArea, guild, guildStandOf(guildSlideOf(Both, shown, size), guild))
        )
    const near = (box: { x: number; y: number; width: number; height: number }, by: number) => ({
        x: box.x - by,
        y: box.y - by,
        width: box.width + 2 * by,
        height: box.height + 2 * by
    })

    it('stand no larger than their share, and that large over a space low on the map', () => {
        const low = boxAt(middle, MapArea.y + 0.7 * TableArea.height, 600)
        expect(sizeClearOf([low], shown, limits)).toBe(MeetingShare)
    })

    it.each([
        { what: 'one guest’s chip', width: 285, y: 200 },
        { what: 'two guests’', width: 360, y: 200 },
        { what: 'four guests’, halfway down', width: 430, y: 420 }
    ])('are as large as leaves $what whole, high on the map', ({ width, y }) => {
        const box = boxAt(middle, y, width)
        const size = sizeClearOf([box], shown, limits)
        expect(size).toBeGreaterThan(limits.least)
        expect(size).toBeLessThan(MeetingShare)
        expect(boardsAt(size).filter((board) => overlapOf(board, near(box, 8.9)) > 0)).toEqual([])
        expect(
            boardsAt(size * 1.02).filter((board) => overlapOf(board, near(box, 8.9)) > 0)
        ).not.toEqual([])
    })

    it('give way to a second space too, but for one that would leave them too small to press', () => {
        const first = boxAt(middle, 200, 120)
        const second = boxAt(middle + 60, 420, 220)
        const size = sizeClearOf([first, second], shown, limits)
        expect(size).toBeLessThan(sizeClearOf([first], shown, limits))
        expect(boardsAt(size).filter((board) => overlapOf(board, second) > 0)).toEqual([])
        const aside = boxAt(middle + 250, 200, 220)
        expect(sizeClearOf([first, aside], shown, limits)).toBe(sizeClearOf([first], shown, limits))
        const past = boxAt(shown.x + shown.width + 300, 200, 220)
        expect(sizeClearOf([first, past], shown, limits)).toBe(sizeClearOf([first], shown, limits))
    })

    it('a view slides no further than brings every space between them, else the first alone', () => {
        const side = 200
        const near = boxAt(middle + 40, 300, 100)
        expect(betweenSides([near], shown, side)).toBe(shown.x)
        const right = boxAt(middle + 220, 300, 100)
        const to = betweenSides([near, right], shown, side)
        expect(to).toBeGreaterThan(shown.x)
        expect(right.x + right.width).toBeCloseTo(to + shown.width - side)
        const far = boxAt(middle + 900, 300, 100)
        expect(betweenSides([near, far], shown, side)).toBe(shown.x)
        expect(betweenSides([boxAt(middle + 90, 300, 500)], shown, side)).toBeCloseTo(shown.x + 90)
        expect(betweenSides([], shown, side)).toBe(shown.x)
    })

    it('a hand slides the view to the nearest space that way, however little, else to none', () => {
        const [at, next, last] = [boxAt(1000, 200, 100), boxAt(1900, 300, 100), boxAt(2200, 90, 90)]
        const spaces = [at, next, last]
        const from = { x: 1000, y: 290 }
        expect(slidTo(spaces, 0, from, { x: 1100, y: 290 })).toBe(1)
        expect(slidTo(spaces, 0, from, { x: 2300, y: 290 })).toBe(2)
        expect(slidTo(spaces, 0, from, { x: 900, y: 290 })).toBe(0)
        expect(slidTo(spaces, 0, from, { x: 1003, y: 290 })).toBe(0)
        expect(slidTo(spaces, 1, { x: 1900, y: 390 }, { x: 1800, y: 390 })).toBe(0)
        expect(slidTo([], 0, from, { x: 1100, y: 290 })).toBe(0)
    })

    it('stand as columns at the sides of the view, each as wide and as deep as it shows', () => {
        const view = { ...shown, y: TableArea.y, scale: 0.5 }
        const side = GuildAreaWidth * 0.4 * 0.5
        const foot = Math.max(...boardsAt(0.4).map(({ y, height }) => y + height))
        const { left, right } = columnsOf(guildSlideOf(Both, shown, 0.4), view)
        for (const column of [left, right]) {
            expect(column?.wide).toBeCloseTo(side)
            expect(column?.foot).toBeCloseTo((foot - TableArea.y) * 0.5)
        }
        expect(columnsOf(InPlace, view)).toEqual({})
    })

    it('a space past the view, or under a board, glows at its side; one in sight nowhere', () => {
        const view = { ...shown, y: TableArea.y, height: 969 }
        const slide = guildSlideOf(Both, shown, 0.5)
        const seen = boxAt(middle, 400, 100)
        const past = boxAt(shown.x + shown.width + 300, 400, 100)
        const under = boxAt(shown.x + 100, 300, 100)
        const glows = outOfSight([seen, past, under], view, slide)
        expect(glows).toHaveLength(2)
        expect(glows).toEqual([
            { ...past, past: 'right' },
            { ...under, past: 'left' }
        ])
        const on = { ...view, x: view.x + 20 }
        expect(outOfSight([seen, past, under], on, guildSlideOf(Both, on, 0.5))).toEqual(glows)
        const low = { ...seen, y: view.y + view.height - 40 }
        expect(outOfSight([low], view, slide)).toEqual([{ ...low, drawn: low }])
    })
})
