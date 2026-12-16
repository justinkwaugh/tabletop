import { EMPLOYEES, EmployeeType } from '@tabletop/food-chain-magnate'
import { describe, expect, it } from 'vitest'
import { careerChart, type CareerNode } from './careers.js'

const T = EmployeeType

function cardsOf(node: CareerNode): EmployeeType[] {
    return [node.type, ...node.next.flatMap(cardsOf)]
}

describe('careerChart', () => {
    const chart = careerChart()

    it('shows every card once', () => {
        const shown = [...chart.careers.flatMap((career) => cardsOf(career.tree)), ...chart.ends]
        expect(shown.toSorted()).toEqual(EMPLOYEES.map((employee) => employee.type).toSorted())
    })

    it('draws management as a ladder with the other positions beside each rung', () => {
        const management = chart.careers.find((career) => career.tree.type === T.ManagementTrainee)
        expect(management?.ladder).toEqual([
            { type: T.ManagementTrainee, sides: [T.LuxuriesManager, T.NewBusinessDeveloper] },
            {
                type: T.JuniorVicePresident,
                sides: [T.Coach, T.RecruitingManager, T.DiscountManager, T.LocalManager]
            },
            { type: T.VicePresident, sides: [T.Guru, T.RegionalManager] },
            { type: T.SeniorVicePresident, sides: [T.Cfo, T.HrDirector] },
            { type: T.ExecutiveVicePresident, sides: [] }
        ])
    })

    it('leaves a plain line and a fork as trees', () => {
        const others = chart.careers.filter((career) => career.ladder === undefined)
        expect(others.map((career) => career.tree.type)).toEqual([
            T.KitchenTrainee,
            T.ErrandBoy,
            T.MarketingTrainee
        ])
    })

    it('sets apart the cards that are never trained', () => {
        expect(chart.ends.toSorted()).toEqual(
            [T.RecruitingGirl, T.Trainer, T.Waitress, T.PricingManager].toSorted()
        )
    })
})
