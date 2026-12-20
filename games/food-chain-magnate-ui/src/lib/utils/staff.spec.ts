import { describe, expect, it } from 'vitest'
import {
    CEO,
    EMPLOYEES,
    EmployeeType,
    MilestoneId,
    type Employee
} from '@tabletop/food-chain-magnate'
import {
    campaignNote,
    cardArt,
    cardFacts,
    cardHint,
    cardMarks,
    cardName,
    departmentOf,
    groupStaff,
    money,
    newHiresNote,
    portraitOf,
    priceText,
    spanText,
    shortName,
    staffShelf
} from './staff.js'

const cards = EMPLOYEES.map((employee) => employee.type)

describe('the staff cards', () => {
    it.each(cards)('%s has a name, art, a department and what it does', (card) => {
        expect(cardName(card)).not.toBe('')
        expect(shortName(card).length).toBeLessThanOrEqual(cardName(card).length)
        expect(cardArt(card)).toMatch(/\.webp$/)
        expect(portraitOf(card)).toMatch(/\.webp$/)
        expect(departmentOf(card).fill).toMatch(/^#[0-9a-f]{6}$/)
        expect(cardFacts(card, 3).length).toBeGreaterThan(0)
        expect(cardHint(card)).not.toBe('')
    })

    it.each([
        [EmployeeType.KitchenTrainee, '1 burger\nor pizza'],
        [EmployeeType.BurgerChef, '8 burgers'],
        [EmployeeType.PizzaCook, '3 pizzas'],
        [EmployeeType.ErrandBoy, '1 drink,\nany kind'],
        [EmployeeType.TruckDriver, 'Drives 3\n3 per stop'],
        [EmployeeType.ZeppelinPilot, 'Flies 4\n2 per stop'],
        [EmployeeType.MarketingTrainee, 'Billboard'],
        [EmployeeType.BrandManager, 'Up to\nairplane'],
        [EmployeeType.DiscountManager, 'Price −$3'],
        [EmployeeType.LuxuriesManager, 'Price +$10'],
        [EmployeeType.LocalManager, 'Restaurant\nwithin 3'],
        [EmployeeType.RegionalManager, 'Restaurant\nanywhere']
    ])('%s says in a few words what it does', (card, hint) => {
        expect(cardHint(card)).toBe(hint)
    })

    it('says how many report to the CEO', () => {
        expect(cardFacts(CEO, 3)[0]).toContain('3 employees')
        expect(cardFacts(CEO, 4)[0]).toContain('4 employees')
        expect(cardArt(CEO)).not.toBe(portraitOf(CEO))
    })

    it('stands employees of a kind together, in the order of the card list', () => {
        const staff: Employee[] = [
            { id: 'a', type: EmployeeType.Waitress },
            { id: 'b', type: EmployeeType.ManagementTrainee },
            { id: 'c', type: EmployeeType.Waitress },
            { id: 'd', type: EmployeeType.KitchenTrainee }
        ]
        const groups = groupStaff(staff)
        const order = groups.map((group) => cards.indexOf(group.type))
        expect(order).toEqual([...order].sort((a, b) => a - b))
        expect(
            groups.find((group) => group.type === EmployeeType.Waitress)?.employees
        ).toHaveLength(2)
        expect(groups.flatMap((group) => group.employees)).toHaveLength(staff.length)
    })

    it('marks the cards hired this turn, counting them where several stand together', () => {
        const [waitresses, trainee] = groupStaff([
            { id: 'a', type: EmployeeType.Waitress },
            { id: 'b', type: EmployeeType.Waitress },
            { id: 'c', type: EmployeeType.KitchenTrainee }
        ]).sort((a, b) => b.employees.length - a.employees.length)
        expect(newHiresNote(trainee, ['c'])).toBe('New')
        expect(newHiresNote(waitresses, ['b'])).toBe('1 new')
        expect(newHiresNote(waitresses, ['a', 'b'])).toBe('2 new')
        expect(newHiresNote(waitresses, ['c'])).toBeUndefined()
    })

    it('says which tile a campaign is and how long it still runs', () => {
        expect(campaignNote([7], 3)).toBe('No. 7\n3 turns')
        expect(campaignNote([12], 1)).toBe('No. 12\n1 turn')
        expect(campaignNote([13], undefined)).toBe('No. 13\nfor good')
    })

    it('writes a loss with a true minus sign', () => {
        expect(money(12)).toBe('$12')
        expect(money(0)).toBe('$0')
        expect(money(-5)).toBe('−$5')
    })
})

describe('the marks on a card', () => {
    it('marks a salary on every card above entry level, and none on the CEO', () => {
        expect(cardMarks(EmployeeType.KitchenTrainee)).toEqual({ limited: false, salaried: false })
        expect(cardMarks(EmployeeType.BurgerCook)).toEqual({ limited: false, salaried: true })
        expect(cardMarks(CEO)).toEqual({ limited: false, salaried: false })
    })

    it('marks the top positions as one to a company', () => {
        expect(cardMarks(EmployeeType.Cfo)).toEqual({ limited: true, salaried: true })
        expect(cardMarks(EmployeeType.ExecutiveVicePresident).limited).toBe(true)
        expect(cardMarks(EmployeeType.Trainer).limited).toBe(false)
    })
    it('drops the salary mark on a card a milestone brought the chain for nothing', () => {
        const type = EmployeeType.ExecutiveVicePresident
        const holder = { has: () => false, employees: [{ type, unpaid: true }] }
        const other = { has: () => false, employees: [{ type }] }
        expect(cardMarks(type, holder).salaried).toBe(false)
        expect(cardMarks(type, other).salaried).toBe(true)
        expect(cardMarks(EmployeeType.SeniorVicePresident, holder).salaried).toBe(true)
        expect(cardFacts(type, 3, holder).join(' ')).toContain('Yours draws no salary')
        expect(cardFacts(type, 3, other)).toContain('Draws a salary of $5.')
    })
    it('drops the salary mark on the marketeers of a chain with the first billboard', () => {
        const holder = {
            has: (milestone: MilestoneId) => milestone === MilestoneId.FirstBillboard,
            employees: []
        }
        const other = { has: () => false, employees: [] }
        expect(cardMarks(EmployeeType.CampaignManager, holder).salaried).toBe(false)
        expect(cardMarks(EmployeeType.CampaignManager, other).salaried).toBe(true)
        expect(cardMarks(EmployeeType.BurgerCook, holder).salaried).toBe(true)
        expect(cardFacts(EmployeeType.CampaignManager, 3, holder).join(' ')).toContain(
            'Yours draws no salary'
        )
        expect(cardFacts(EmployeeType.CampaignManager, 3, other)).toContain('Draws a salary of $5.')
    })
})

describe('a price on the table', () => {
    it('is one figure when it is settled', () => {
        expect(priceText({ low: 9, high: 9 })).toBe('$9')
    })

    it('runs from the lowest to the highest while it is open', () => {
        expect(priceText({ low: 7, high: 20 })).toBe('$7–$20')
        expect(priceText({ low: -2, high: 10 })).toBe('−$2–$10')
    })
})

describe('a count that may still be open', () => {
    it('is one figure, or runs from the fewest to the most', () => {
        expect(spanText({ low: 2, high: 2 })).toBe('2')
        expect(spanText({ low: 0, high: 3 })).toBe('0–3')
    })
})

describe('the cards on a revealed org chart', () => {
    it('puts managers first and counts repeated cards', () => {
        const shelf = staffShelf([
            EmployeeType.Waitress,
            EmployeeType.ManagementTrainee,
            EmployeeType.Waitress,
            EmployeeType.ErrandBoy
        ])
        expect(shelf[0]).toEqual({ type: EmployeeType.ManagementTrainee, count: 1 })
        expect(shelf.slice(1)).toHaveLength(2)
        expect(shelf).toContainEqual({ type: EmployeeType.Waitress, count: 2 })
        expect(shelf).toContainEqual({ type: EmployeeType.ErrandBoy, count: 1 })
    })

    it('is empty for the CEO alone', () => {
        expect(staffShelf([])).toEqual([])
    })
})
