import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { Spaces, type SpaceId } from '@tabletop/feudum'
import { MarkerSize, SpaceRingFrame, TableArea, spaceGeometry } from '$lib/utils/boardGeometry.js'
import {
    markerTarget,
    militaryTarget,
    reeveTarget,
    spaceTarget,
    stackTarget,
    voyageNote,
    voyageTarget,
    type BoardOffer,
    type BoardTarget,
    type BoardTargetOffer,
    type MarkerPreview
} from './boardOffer.js'
import { DeclineRadius, chipSizesAt, sized } from './chipSize.js'
import { chipLayout } from './chipLayout.js'
import { markerChips, ownChipAt, ownChipBoxes, ownChipRing, previewCrossAt } from './ownChips.js'

const Roles = ['ruler', 'subject', 'serf'] as const
/** The px a board unit is drawn at: a desk's map, and a phone's, framed close and seen whole. */
const Scales = [
    { name: 'a desk', px: 0.62, phone: false },
    { name: 'a phone', px: 0.6, phone: true },
    { name: 'a phone, the whole map in view', px: 0.31, phone: true }
] as const

const preview = (
    spaceId: SpaceId,
    role: MarkerPreview['role'],
    size?: MarkerPreview['size']
): MarkerPreview => ({
    target: spaceTarget(spaceId),
    playerId: 'p1',
    spaceId,
    role,
    declines: true,
    ...(size ? { size } : {})
})

const crossOf = (one: MarkerPreview, previews: readonly MarkerPreview[]) => {
    const { [one.role]: at } = spaceGeometry(one.spaceId)
    const from = previewCrossAt(one, previews)
    return { x: at.x + from.x, y: at.y + from.y, radius: DeclineRadius * (one.size?.unit ?? 1) }
}

/** Below nothing, they overlap. */
const between = (
    one: { x: number; y: number; radius: number },
    other: { x: number; y: number; radius: number }
) => Math.hypot(one.x - other.x, one.y - other.y) - one.radius - other.radius

describe('Contract, Pick conventions: a previewed marker’s red cross', () => {
    it.each(Scales)(
        'R-3.8-H1 on $name it stands straight under its marker, clear of it',
        ({ px, phone }) => {
            const { pressed } = chipSizesAt(px, phone)
            for (const role of Roles) {
                const one = preview('space.forest.2', role, pressed)
                const from = previewCrossAt(one, [one])
                expect(from.x).toBe(0)
                expect(from.y - DeclineRadius * pressed.unit).toBeGreaterThan(MarkerSize / 2)
            }
        }
    )

    it.each(Scales)(
        'R-3.8-H1 on $name it covers no part of its space’s ring, on any space',
        ({ px, phone }) => {
            const { pressed } = chipSizesAt(px, phone)
            const covered = Spaces.flatMap(({ id }) =>
                Roles.flatMap((role) => {
                    const cross = crossOf(preview(id, role, pressed), [])
                    const { centre } = spaceGeometry(id)
                    return between(cross, { ...centre, radius: SpaceRingFrame / 2 }) < 0
                        ? [`${id} ${role}`]
                        : []
                })
            )
            expect(covered).toEqual([])
        }
    )

    it.each(Scales)(
        'on $name it stays on the table where a space stands at its foot',
        ({ px, phone }) => {
            const { pressed } = chipSizesAt(px, phone)
            for (const { id } of Spaces) {
                for (const role of Roles) {
                    const { y, radius } = crossOf(preview(id, role, pressed), [])
                    expect(y + radius).toBeLessThanOrEqual(TableArea.y + TableArea.height)
                }
            }
        }
    )

    it.each(Scales)(
        'on $name it meets neither another previewed marker nor its space, whichever two light',
        ({ px, phone }) => {
            const { pressed } = chipSizesAt(px, phone)
            const meeting = Spaces.flatMap(({ id }) =>
                Spaces.filter((other) => other.id !== id).flatMap((other) =>
                    Roles.flatMap((role) =>
                        Roles.flatMap((otherRole) => {
                            const own = preview(id, role, pressed)
                            const its = preview(other.id, otherRole, pressed)
                            const cross = crossOf(own, [own, its])
                            const { centre, [otherRole]: marker } = spaceGeometry(other.id)
                            const clear =
                                between(cross, { ...centre, radius: SpaceRingFrame / 2 }) >= 0 &&
                                between(cross, { ...marker, radius: MarkerSize / 2 }) >= 0
                            return clear ? [] : [`${id} ${role} by ${other.id} ${otherRole}`]
                        })
                    )
                )
            )
            expect(meeting).toEqual([])
        }
    )
})

describe('Contract, Pick conventions: the chips drawn beside markers', () => {
    const chip = { kind: 'cost', label: '1 food', tone: 'rose' } as const

    it.each(Roles)('R-4.1.2 a %s’s chip comes once, at the middle of its box', (role) => {
        const target = markerTarget('space.desert.2', 'p2', role)
        const offer: BoardOffer = {
            targets: new Map([[target, { role: 'lit', chip, declines: true }]]),
            dimsRest: true
        }
        const [box] = ownChipBoxes(offer, target)
        expect(markerChips(offer)).toEqual([
            {
                target,
                chip,
                at: {
                    x: expect.closeTo(box.x + box.width / 2, 6),
                    y: expect.closeTo(box.y + box.height / 2, 6)
                }
            }
        ])
    })

    it('leaves out what draws its own: a stack, a voyage space, a reeve’s spot, a bare marker', () => {
        const drawnBySelf = [
            stackTarget('desert'),
            voyageTarget(1),
            reeveTarget('guild.merchant.track.master')
        ]
        const offer: BoardOffer = {
            targets: new Map<BoardTarget, BoardTargetOffer>([
                ...drawnBySelf.map((target) => [target, { role: 'lit', chip }] as const),
                [markerTarget('space.desert.2', 'p2', 'serf'), { role: 'lit' }]
            ]),
            dimsRest: true
        }
        expect(drawnBySelf.map((target) => ownChipBoxes(offer, target).length)).toEqual([1, 1, 1])
        expect(markerChips(offer)).toEqual([])
    })
})

describe('R-3.7.5 Contract, Follow-ups: which side of its space a track’s chip stands', () => {
    function sideOf(
        target: BoardTarget,
        { px, phone, sideways }: { px: number; phone: boolean; sideways: boolean }
    ): 'over' | 'under' {
        const chip = sized(
            { ...voyageNote('track.voyage.1'), tone: 'amber' },
            chipSizesAt(px, phone, sideways).pressed
        )
        const offer: BoardOffer = {
            targets: new Map([[target, { role: 'lit', chip, declines: true }]]),
            dimsRest: true
        }
        const ring = ownChipRing(offer, target)
        assertExists(ring, 'A track space is ringed')
        return ownChipAt(ring, chipLayout(chip)).y < 0 ? 'over' : 'under'
    }

    it.each([
        { name: 'a desk', px: 0.7753, phone: false, sideways: false, side: 'over' },
        { name: 'an upright phone zoomed in', px: 1, phone: true, sideways: false, side: 'over' },
        { name: 'a phone sideways', px: 0.5036, phone: true, sideways: true, side: 'under' },
        { name: 'one zoomed in', px: 1, phone: true, sideways: true, side: 'under' }
    ] as const)('the voyage’s chip on $name stands $side', ({ side, ...held }) => {
        expect(sideOf(voyageTarget(1), held)).toBe(side)
    })

    it.each([0.5036, 1])(
        'R-4.9.1 a service space at the table’s foot keeps its chip over it, sideways at %f too',
        (px) => {
            expect(sideOf(militaryTarget(1), { px, phone: true, sideways: true })).toBe('over')
        }
    )
})
