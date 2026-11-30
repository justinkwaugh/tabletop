import { describe, expect, it } from 'vitest'
import type { BoundingBox } from '@tabletop/common'
import { PRAIRIE_MAP, RAILROADS } from '@tabletop/prairie-railroads'
import { CELL_HEIGHT, CELL_WIDTH, EAST_BAND, boardLayout, cityReach } from './boardLayout.js'
import { boxesOverlap, mapLabels, nameBox, segmentCrossesBox } from './mapLabels.js'

const layout = boardLayout(PRAIRIE_MAP)
const labels = mapLabels(PRAIRIE_MAP)
const names = PRAIRIE_MAP.cities.map((city) => ({
    id: city.id,
    box: nameBox(city.name, labels.cityLabels[city.id])
}))

function clashes(furniture: readonly { id: string; box: BoundingBox }[]): string[] {
    return names.flatMap((name) =>
        furniture
            .filter((piece) => piece.id !== name.id && boxesOverlap(name.box, piece.box))
            .map((piece) => `${name.id} on ${piece.id}`)
    )
}

describe('the board layout', () => {
    it('places every city, segment and Western Build box', () => {
        expect(Object.keys(layout.cities).toSorted()).toEqual(
            PRAIRIE_MAP.cities.map((city) => city.id).toSorted()
        )
        expect(Object.keys(layout.links).toSorted()).toEqual(
            PRAIRIE_MAP.links.map((trackLink) => trackLink.id).toSorted()
        )
        expect(layout.westernBoxes.map((box) => box.id).toSorted()).toEqual(
            PRAIRIE_MAP.westernBuildBoxes.map((box) => box.id).toSorted()
        )
    })

    it('keeps the Western Build boxes on the west edge, apart from one another', () => {
        const westmost = Math.min(...Object.values(layout.cities).map((city) => city.x))
        for (const box of layout.westernBoxes) {
            expect(box.x + box.width).toBeLessThan(westmost)
        }
        const overlaps = layout.westernBoxes.flatMap((box, index) =>
            layout.westernBoxes
                .slice(index + 1)
                .filter((other) => boxesOverlap(box, other, 4))
                .map((other) => `${box.id} on ${other.id}`)
        )
        expect(overlaps).toEqual([])
    })

    it('puts each Western Build box in the row its letter names', () => {
        expect(layout.westernBoxes.map((box) => [box.id, box.row])).toEqual(
            PRAIRIE_MAP.westernBuildBoxes.map((box) => [box.id, box.id.slice(-1).toUpperCase()])
        )
    })

    it('numbers the grid’s columns, not the start cities’ column east of it', () => {
        expect(layout.numberedColumns).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
        expect(layout.columns).toContain(10)
    })

    it('draws places that share a grid square apart, inside that square', () => {
        const cities = PRAIRIE_MAP.cities
        const close = cities.flatMap((city, index) =>
            cities
                .slice(index + 1)
                .filter(
                    (other) =>
                        Math.hypot(
                            layout.cities[city.id].x - layout.cities[other.id].x,
                            layout.cities[city.id].y - layout.cities[other.id].y
                        ) <
                        2 * (cityReach(city) + 2)
                )
                .map((other) => `${city.id} on ${other.id}`)
        )
        expect(close).toEqual([])
        const outside = cities.filter((city) => {
            const at = layout.cities[city.id]
            const centre = {
                x: layout.columnX(city.position.column),
                y: layout.rowY(city.position.row)
            }
            return (
                Math.abs(at.x - centre.x) > CELL_WIDTH / 2 ||
                Math.abs(at.y - centre.y) > CELL_HEIGHT / 2
            )
        })
        expect(outside.map((city) => city.id)).toEqual([])
    })

    it('keeps everything it draws on the board', () => {
        const outside = [
            ...Object.entries(layout.cities).map(([id, city]) => ({
                id,
                box: labels.cityIconBox(id),
                at: city
            })),
            ...layout.westernBoxes.map((box) => ({ id: box.id, box, at: box })),
            ...Object.entries(layout.incomeChips).map(([id, box]) => ({
                id: `${id} chip`,
                box,
                at: box
            })),
            ...Object.entries(layout.costChips).map(([id, box]) => ({
                id: `${id} chip`,
                box,
                at: box
            })),
            ...names.map((name) => ({ id: `${name.id} name`, box: name.box, at: name.box }))
        ].filter(
            ({ box }) =>
                box.x < 0 ||
                box.y < 0 ||
                box.x + box.width > layout.width ||
                box.y + box.height > layout.height
        )
        expect(outside.map(({ id }) => id)).toEqual([])
    })
})

describe('the start chips', () => {
    const chipBoxes = layout.startChips.map((chip) => ({
        id: `${chip.railroadId} at ${chip.cityId}`,
        box: chip
    }))

    it('stand a chip for every railroad at each start city its free first segment may leave', () => {
        const listed = RAILROADS.flatMap((railroad) =>
            PRAIRIE_MAP.freeFirstBuild(railroad.id).originIds.map(
                (cityId) => `${railroad.id} at ${cityId}`
            )
        )
        expect(chipBoxes.map((chip) => chip.id).toSorted()).toEqual(listed.toSorted())
    })

    it('add a band east of the land to the board, and stand in one column inside it', () => {
        expect(layout.width).toBe(layout.landWidth + EAST_BAND)
        expect(new Set(layout.startChips.map((chip) => chip.x)).size).toBe(1)
        for (const chip of layout.startChips) {
            expect(chip.x).toBeGreaterThan(layout.landWidth)
            expect(chip.x + chip.width).toBeLessThan(layout.width)
        }
    })

    it('stand level with their start city, in the railroads’ order, each city’s group apart', () => {
        const cityIds = [...new Set(layout.startChips.map((chip) => chip.cityId))]
        const groups = cityIds
            .map((cityId) => {
                const chips = layout.startChips.filter((chip) => chip.cityId === cityId)
                const top = Math.min(...chips.map((chip) => chip.y))
                const bottom = Math.max(...chips.map((chip) => chip.y + chip.height))
                return { cityId, chips, top, bottom }
            })
            .toSorted((a, b) => a.top - b.top)
        const order = RAILROADS.map((railroad) => railroad.id)
        for (const group of groups) {
            const y = layout.cities[group.cityId].y
            expect(Math.abs((group.top + group.bottom) / 2 - y)).toBeLessThan(CELL_HEIGHT / 4)
            const listed = group.chips.map((chip) => chip.railroadId)
            expect(listed).toEqual(order.filter((railroadId) => listed.includes(railroadId)))
            const ys = group.chips.map((chip) => chip.y)
            expect(ys).toEqual(ys.toSorted((a, b) => a - b))
        }
        const touching = groups
            .slice(1)
            .filter((group, index) => group.top - groups[index].bottom < 10)
            .map((group, index) => `${groups[index].cityId} on ${group.cityId}`)
        expect(touching).toEqual([])
    })

    it('stand clear of one another, every name and every icon, and on the board', () => {
        const overlaps = chipBoxes.flatMap((chip, index) =>
            chipBoxes
                .slice(index + 1)
                .filter((other) => boxesOverlap(chip.box, other.box))
                .map((other) => `${chip.id} on ${other.id}`)
        )
        expect(overlaps).toEqual([])
        expect(clashes(chipBoxes)).toEqual([])
        const onIcons = chipBoxes.flatMap((chip) =>
            PRAIRIE_MAP.cities
                .filter((city) => boxesOverlap(chip.box, labels.cityIconBox(city.id)))
                .map((city) => `${chip.id} on ${city.id}`)
        )
        expect(onIcons).toEqual([])
        const outside = layout.startChips.filter(
            (chip) => chip.y < 0 || chip.y + chip.height > layout.height
        )
        expect(outside).toEqual([])
    })
})

describe('city names', () => {
    it('keep to the land, out of the east band', () => {
        const east = names.filter((name) => name.box.x + name.box.width > layout.landWidth)
        expect(east.map((name) => name.id)).toEqual([])
    })

    it('names every city', () => {
        expect(names.map((name) => name.id).toSorted()).toEqual(
            PRAIRIE_MAP.cities.map((city) => city.id).toSorted()
        )
    })

    it('keep clear of every city icon', () => {
        expect(
            clashes(
                PRAIRIE_MAP.cities.map((city) => ({
                    id: city.id,
                    box: labels.cityIconBox(city.id)
                }))
            )
        ).toEqual([])
    })

    it('keep clear of every cube circle', () => {
        expect(
            clashes(
                PRAIRIE_MAP.links.map((trackLink) => ({
                    id: trackLink.id,
                    box: labels.cubeBox(trackLink.id)
                }))
            )
        ).toEqual([])
    })

    it('keep clear of every segment and Western Build leader', () => {
        const crossings = names.flatMap((name) =>
            labels.trackSegments
                .filter((segment) => segmentCrossesBox(segment, name.box))
                .map(([from, to]) => `${name.id} on ${from.x},${from.y}-${to.x},${to.y}`)
        )
        expect(crossings).toEqual([])
    })

    it('keep clear of every segment’s income chip', () => {
        expect(
            clashes(
                Object.entries(layout.incomeChips).map(([id, box]) => ({ id: `${id} chip`, box }))
            )
        ).toEqual([])
    })

    it('keep clear of every Western Build box’s cost chip', () => {
        expect(
            clashes(
                Object.entries(layout.costChips).map(([id, box]) => ({ id: `${id} chip`, box }))
            )
        ).toEqual([])
    })

    it('keep clear of the Western Build boxes', () => {
        expect(clashes(layout.westernBoxes.map((box) => ({ id: box.id, box })))).toEqual([])
    })

    it('keep clear of one another', () => {
        const overlaps = names.flatMap((name, index) =>
            names
                .slice(index + 1)
                .filter((other) => boxesOverlap(name.box, other.box))
                .map((other) => `${name.id} on ${other.id}`)
        )
        expect(overlaps).toEqual([])
    })
})

describe('the geometry checks', () => {
    it('find a segment through a box and miss one beside it', () => {
        const box = { x: 0, y: 0, width: 10, height: 10 }
        expect(
            segmentCrossesBox(
                [
                    { x: -5, y: 5 },
                    { x: 15, y: 5 }
                ],
                box
            )
        ).toBe(true)
        expect(
            segmentCrossesBox(
                [
                    { x: -5, y: 15 },
                    { x: 15, y: 15 }
                ],
                box
            )
        ).toBe(false)
    })

    it('find two boxes that overlap and two that do not', () => {
        const box = { x: 0, y: 0, width: 10, height: 10 }
        expect(boxesOverlap(box, { x: 5, y: 5, width: 10, height: 10 })).toBe(true)
        expect(boxesOverlap(box, { x: 11, y: 0, width: 10, height: 10 })).toBe(false)
    })
})
