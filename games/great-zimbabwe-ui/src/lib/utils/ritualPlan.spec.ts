import { describe, expect, it } from 'vitest'
import { ritualFixture } from './ritualFixture.js'
import { craftsmanPart, planRitual, resourcePart, ritualParts } from './ritualPlan.js'

const makers = (plan: ReturnType<typeof planRitual>) =>
    plan.offers?.map((offer) => offer.good.craftsmanId)

describe('planning a ritual from presses on the map', () => {
    it('starts with the cheapest goods', () => {
        const { rite, offers } = ritualFixture()
        expect(makers(planRitual(rite, offers, []))).toEqual(['woodCarver:1'])
    })

    it('leaves out a craftsman of the plan when it is pressed', () => {
        const { rite, offers } = ritualFixture()
        const plan = planRitual(rite, offers, [craftsmanPart('woodCarver:1')])
        expect(makers(plan)).toEqual(['potter:1'])
        expect(plan.avoided).toEqual([craftsmanPart('woodCarver:1')])
    })

    it('brings back a craftsman pressed a second time, and holds it', () => {
        const { rite, offers } = ritualFixture()
        const part = craftsmanPart('woodCarver:1')
        const plan = planRitual(rite, offers, [part, part])
        expect(makers(plan)).toEqual(['woodCarver:1'])
        expect(plan.avoided).toEqual([])
        expect(plan.chosen).toEqual([part])
    })

    it('brings in a resource the plan does not use', () => {
        const { rite, offers } = ritualFixture()
        const plan = planRitual(rite, offers, [resourcePart('2,3')])
        expect(makers(plan)).toEqual(['potter:1'])
        expect(plan.chosen).toEqual([resourcePart('2,3')])
    })

    it('meets the latest press and lets go of an earlier one it cannot keep', () => {
        const { rite, offers } = ritualFixture()
        const plan = planRitual(rite, offers, [resourcePart('2,3'), resourcePart('3,2')])
        expect(makers(plan)).toEqual(['woodCarver:1'])
        expect(plan.chosen).toEqual([resourcePart('3,2')])
        expect(plan.avoided).toEqual([])
    })

    it('keeps the plan when a press asks for what no ritual has', () => {
        const { rite, offers } = ritualFixture()
        const plan = planRitual(rite, offers, [resourcePart('9,9')])
        expect(makers(plan)).toEqual(['woodCarver:1'])
        expect(plan.chosen).toEqual([])
    })

    it('never loses the plan, whatever is pressed', () => {
        const { rite, offers } = ritualFixture()
        const parts = [
            craftsmanPart('woodCarver:1'),
            resourcePart('2,3'),
            craftsmanPart('potter:1'),
            resourcePart('3,2')
        ]
        const presses: string[] = []
        for (let step = 0; step < 24; step++) {
            presses.push(parts[(step * 7 + (step >> 2)) % parts.length])
            expect(planRitual(rite, offers, presses).offers).toHaveLength(1)
        }
    })

    it('names what a press can ask for and what it can leave out', () => {
        const { rite, offers } = ritualFixture()
        const all = [
            craftsmanPart('potter:1'),
            resourcePart('2,3'),
            craftsmanPart('woodCarver:1'),
            resourcePart('3,2')
        ]
        const parts = ritualParts(rite, offers)
        expect([...parts.usable].sort()).toEqual([...all].sort())
        expect([...parts.spare].sort()).toEqual([...all].sort())
    })
})
