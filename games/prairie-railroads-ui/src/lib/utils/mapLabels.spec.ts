import { describe, expect, it } from 'vitest'
import type { BoundingBox } from '@tabletop/common'
import { PRAIRIE_MAP } from '@tabletop/prairie-railroads'
import { boardLayout } from './boardLayout.js'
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

describe('city names', () => {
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
