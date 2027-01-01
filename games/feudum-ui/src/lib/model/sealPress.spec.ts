import type { BoundingBox } from '@tabletop/common'
import type { StarveRole } from '@tabletop/feudum'
import { describe, expect, it } from 'vitest'
import { sealCentre, spaceGeometry } from '$lib/utils/boardGeometry.js'
import { NoBoardOffer, sealTarget, spaceTarget, type BoardOffer } from './boardOffer.js'
import { meets, squareAround } from './boxes.js'
import { chipSizesAt } from './chipSize.js'
import type { PressReach } from './pressRoom.js'
import { SealRing, sealPresses } from './sealPress.js'

const Space = 'space.forest.2'
const Seal = sealTarget(Space, 'serf')
/** An upright phone's scale at rest. */
const Phone = 0.5036
const Finger = 44 / Phone

const offered: BoardOffer = {
    ...NoBoardOffer,
    targets: new Map([[Seal, { role: 'lit', standing: true }]])
}

const ringOf = (role: StarveRole) => squareAround(sealCentre(spaceGeometry(Space)[role]), SealRing)
const ring = ringOf('serf')

const pressOf = ({ left, right, top, bottom }: PressReach, of = ring): BoundingBox => ({
    x: of.x - left,
    y: of.y - top,
    width: of.width + left + right,
    height: of.height + top + bottom
})

const reachOf = (pressBoxes: readonly BoundingBox[] = [], offer = offered) =>
    sealPresses(offer, chipSizesAt(Phone, true).pressed, pressBoxes).get(Seal)

describe('R-3.14.2 Contract, At-will actions: the press of a seal its seat may take back', () => {
    it('is a finger’s on a phone, about the seal', () => {
        const press = pressOf(reachOf() ?? expect.fail('A press'))
        expect(press.width).toBeCloseTo(Finger)
        expect(press.height).toBeCloseTo(Finger)
        expect(press.x + press.width / 2).toBeCloseTo(ring.x + ring.width / 2)
    })

    it('gives way to what is pressed beside it, and takes as much on its other side', () => {
        const above: BoundingBox = { x: ring.x - 20, y: ring.y - 42, width: 60, height: 30 }
        const press = pressOf(reachOf([above]) ?? expect.fail('A press'))
        expect(meets(press, above)).toBe(false)
        expect(press.width).toBeCloseTo(Finger)
        expect(press.height).toBeCloseTo(Finger)
    })

    it('covers nothing pressed on either side of it', () => {
        const beside = [-42, 38].map((y) => ({ x: ring.x, y: ring.y + y, width: 26, height: 30 }))
        const press = pressOf(reachOf(beside) ?? expect.fail('A press'))
        expect(beside.filter((other) => meets(press, other))).toEqual([])
    })

    it('of a subject’s and of a serf’s on one space, both lit, meet nowhere', () => {
        const Roles = ['subject', 'serf'] as const
        const offer: BoardOffer = {
            ...NoBoardOffer,
            targets: new Map(
                Roles.map((role) => [sealTarget(Space, role), { role: 'lit', standing: true }])
            )
        }
        const reaches = sealPresses(offer, chipSizesAt(Phone, true).pressed, [])
        const [subject, serf] = Roles.map((role) =>
            pressOf(reaches.get(sealTarget(Space, role)) ?? expect.fail('A press'), ringOf(role))
        )
        expect(meets(subject, serf)).toBe(false)
        for (const press of [subject, serf]) {
            expect(press.width).toBeGreaterThan(SealRing)
            expect(press.height).toBeGreaterThan(SealRing)
        }
    })

    it('is the ring’s own on a desk, and there is none where no seal is lit', () => {
        expect(sealPresses(offered, chipSizesAt(0.775, false).pressed, []).size).toBe(0)
        const lit: BoardOffer = {
            ...NoBoardOffer,
            targets: new Map([[spaceTarget(Space), { role: 'lit' }]])
        }
        expect(reachOf([], lit)).toBeUndefined()
    })
})
