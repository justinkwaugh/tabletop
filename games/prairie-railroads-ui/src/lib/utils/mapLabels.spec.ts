import { describe, expect, it } from 'vitest'
import type { BoundingBox } from '@tabletop/common'
import { PRAIRIE_MAP, RAILROADS } from '@tabletop/prairie-railroads'
import { CELL_HEIGHT, CELL_WIDTH, EAST_BAND, boardLayout, cityReach } from './boardLayout.js'
import {
    NAME_LINK_ROOM,
    NARROW_LINK_ROOM,
    NameKind,
    ground,
    namePolygon,
    overlaps
} from './ground.js'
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

describe('the geography names', () => {
    const drawn = ground(PRAIRIE_MAP)
    const names = drawn.names

    it('names the four neighbours, the strip that belonged to no state, ten rivers and the Flint Hills', () => {
        expect(names.map((name) => name.text).toSorted()).toEqual(
            [
                'NEBRASKA',
                'COLORADO',
                'MISSOURI',
                'INDIAN TERRITORY',
                'NO MAN’S LAND',
                'Missouri R.',
                'Kansas R.',
                'Smoky Hill R.',
                'Arkansas R.',
                'Republican R.',
                'Neosho R.',
                'Cimarron R.',
                'Verdigris R.',
                'Solomon R.',
                'Saline R.',
                'FLINT HILLS'
            ].toSorted()
        )
    })

    it('reads every place, place name, Western Build box, chip, the key and the grid numbers as in the way', () => {
        const kinds = new Map<string, number>()
        for (const obstacle of drawn.obstacles) {
            kinds.set(obstacle.kind, (kinds.get(obstacle.kind) ?? 0) + 1)
        }
        expect(Object.fromEntries(kinds)).toEqual({
            place: PRAIRIE_MAP.cities.length,
            name: PRAIRIE_MAP.cities.length,
            'W box': layout.westernBoxes.length,
            chip: layout.startChips.length,
            key: 1,
            'grid number': layout.numberedColumns.length
        })
    })

    it('puts no geography name under a place, a place name, a Western Build box, a chip, the key or a grid number', () => {
        const under = names.flatMap((name) =>
            drawn.obstacles
                .filter((obstacle) => overlaps(name.polygon, obstacle.polygon))
                .map((obstacle) => `${name.text} on ${obstacle.kind} ${obstacle.id}`)
        )
        expect(under).toEqual([])
    })

    it('finds a name laid over a place', () => {
        const topeka = layout.cities.topeka
        const probe = namePolygon({
            text: 'Kansas R.',
            x: topeka.x,
            y: topeka.y,
            rotation: 0,
            kind: NameKind.River
        })
        expect(drawn.obstacles.some((obstacle) => overlaps(probe, obstacle.polygon))).toBe(true)
    })

    it('keeps the names in Kansas a ring’s width clear of every segment, but FLINT HILLS and the Verdigris', () => {
        const inside = names.filter((name) => name.inside)
        expect(inside.length).toBe(10)
        // The two whose lines have no spot a ring's width clear.
        const narrow = ['FLINT HILLS', 'Verdigris R.']
        expect(Object.fromEntries(inside.map((name) => [name.text, name.linkRoom]))).toEqual(
            Object.fromEntries(
                inside.map((name) => [
                    name.text,
                    narrow.includes(name.text) ? NARROW_LINK_ROOM : NAME_LINK_ROOM
                ])
            )
        )
        const near = inside.flatMap((name) =>
            drawn.linkLines
                .filter((link) => overlaps(namePolygon(name, name.linkRoom), link))
                .map((link) => `${name.text} near ${link.join(' ')}`)
        )
        expect(near).toEqual([])
    })

    it('keeps the names apart and inside the frame’s neat line', () => {
        const touching = names.flatMap((name, index) =>
            names
                .slice(index + 1)
                .filter((other) => overlaps(name.polygon, other.polygon))
                .map((other) => `${name.text} on ${other.text}`)
        )
        expect(touching).toEqual([])
        const { extent } = drawn
        const outside = names.filter((name) =>
            name.polygon.some(
                ([x, y]) =>
                    x < extent.x + 9 ||
                    x > extent.x + extent.width - 9 ||
                    y < extent.y + 9 ||
                    y > extent.y + extent.height - 9
            )
        )
        expect(outside.map((name) => name.text)).toEqual([])
    })
})
