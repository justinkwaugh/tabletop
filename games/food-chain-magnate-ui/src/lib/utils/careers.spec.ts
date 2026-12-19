import { EMPLOYEES, EmployeeType, type InPlay } from '@tabletop/food-chain-magnate'
import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { armsOf, careerChart, type Career, type CareerChart, type CareerNode } from './careers.js'

const T = EmployeeType

function cardsOf(node: CareerNode): EmployeeType[] {
    return [node.type, ...node.next.flatMap(cardsOf)]
}

function shown(chart: CareerChart): EmployeeType[] {
    return [
        ...chart.careers.flatMap((career) => [
            ...cardsOf(career.tree),
            ...career.joined.map((entry) => entry.type)
        ]),
        ...chart.ends
    ]
}

const byRoot = (a: Career, b: Career) => a.tree.type.localeCompare(b.tree.type)

const BASE: InPlay = (type) =>
    EMPLOYEES.some((employee) => employee.type === type && employee.module === undefined)

describe('careerChart', () => {
    const chart = careerChart(BASE)

    it('shows every card of the game once', () => {
        expect(shown(chart).toSorted()).toEqual(
            EMPLOYEES.filter((employee) => BASE(employee.type))
                .map((employee) => employee.type)
                .toSorted()
        )
    })

    it('adds the cards of a module where they are trained from', () => {
        const everything = careerChart(() => true)
        const kitchen = everything.careers.find((career) => career.tree.type === T.KitchenTrainee)
        expect(kitchen?.tree.next.map((node) => node.type)).toEqual([
            T.BurgerCook,
            T.PizzaCook,
            T.SushiCook,
            T.NoodleCook
        ])
        expect(everything.careers.map((career) => career.tree.type)).toContain(T.BaristaTrainee)
        expect(everything.ends).toContain(T.Lobbyist)
        expect(everything.ends).not.toContain(T.FryChef)
    })

    it('shows once a card that several cards train into', () => {
        const everything = careerChart(() => true)
        expect(shown(everything).toSorted()).toEqual(
            EMPLOYEES.map((employee) => employee.type).toSorted()
        )
        const kitchen = everything.careers.find((career) => career.tree.type === T.KitchenTrainee)
        expect(kitchen?.joined).toEqual([
            { type: T.FryChef, from: [T.BurgerCook, T.PizzaCook, T.SushiCook, T.NoodleCook] }
        ])
    })

    it('forks to the movie stars rather than ranking them', () => {
        const everything = careerChart(() => true)
        const service = everything.careers.find((career) => career.tree.type === T.Waitress)
        assertExists(service)
        expect(service.ladder).toBeUndefined()
        expect(armsOf(service.tree)).toEqual({
            onward: [],
            last: [T.BMovieStar, T.CMovieStar, T.DMovieStar]
        })
    })

    it('forks marketing into the campaign line and a row of the marketeers who end there', () => {
        const everything = careerChart(() => true)
        const marketing = everything.careers.find(
            (career) => career.tree.type === T.MarketingTrainee
        )
        assertExists(marketing)
        expect(marketing.ladder).toBeUndefined()
        const arms = armsOf(marketing.tree)
        expect(arms.onward.map((node) => cardsOf(node))).toEqual([
            [T.CampaignManager, T.BrandManager, T.BrandDirector]
        ])
        expect(arms.last).toEqual([T.MassMarketeer, T.RuralMarketeer, T.GourmetFoodCritic])
    })

    it('deals the careers over two columns of about the same height', () => {
        const roots = (careers: readonly Career[]) => careers.map((career) => career.tree.type)
        expect(chart.columns.map(roots)).toEqual([
            [T.ManagementTrainee],
            [T.KitchenTrainee, T.ErrandBoy, T.MarketingTrainee]
        ])
        const everything = careerChart(() => true)
        expect(everything.columns.flat().toSorted(byRoot)).toEqual(
            everything.careers.toSorted(byRoot)
        )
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
