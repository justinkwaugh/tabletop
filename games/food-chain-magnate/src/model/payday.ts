import { employeeDefinition, isMarketeer, isSalaried } from '../components/employees.js'
import { Good, goodsCover, goodsTotal, noGoods, type Goods } from '../components/goods.js'
import { MilestoneId } from '../components/milestones.js'
import {
    RECRUITING_DISCOUNT,
    SALARY,
    SALARY_WITH_MILESTONE,
    TRAINING_DISCOUNT
} from '../components/setup.js'
import type { HydratedFoodChainGameState } from './gameState.js'
import type { Employee, HydratedFoodChainPlayerState } from './playerState.js'
import { unusedManagerHires } from './structure.js'

export function drawsSalary(player: HydratedFoodChainPlayerState, employee: Employee): boolean {
    if (!isSalaried(employee.type) || employee.unpaid) return false
    return !(isMarketeer(employee.type) && player.has(MilestoneId.FirstBillboard))
}

export function salaryOf(player: HydratedFoodChainPlayerState): number {
    return player.has(MilestoneId.FirstWaitressUsed) ? SALARY_WITH_MILESTONE : SALARY
}

// A recruiter who is let go gives no discount for the hires left unused.
export function salaryDiscount(
    player: HydratedFoodChainPlayerState,
    fired: readonly string[] = []
): number {
    const trained = player.has(MilestoneId.FirstToTrain) ? TRAINING_DISCOUNT : 0
    return unusedManagerHires(player, fired) * RECRUITING_DISCOUNT + trained
}

export type SalaryBill = {
    salaried: number
    // Salaries paid with a food or drink each, by a chain that sold the first beer.
    inKind: number
    gross: number
    discount: number
    due: number
}

// Every discount is taken, and the bill never falls below nothing. A salary paid with a food
// or a drink costs one of them whatever a salary is in money (rulebook, First beer sold).
export function salaryBill(
    player: HydratedFoodChainPlayerState,
    fired: readonly string[],
    inKind: Goods = noGoods()
): SalaryBill {
    const kept = player.employees.filter((employee) => !fired.includes(employee.id))
    const salaried = kept.filter((employee) => drawsSalary(player, employee)).length
    const tokens = Math.min(salaried, goodsTotal(inKind))
    const gross = (salaried - tokens) * salaryOf(player)
    const discount = Math.min(gross, salaryDiscount(player, fired))
    return { salaried, inKind: tokens, gross, discount, due: gross - discount }
}

// A chain that may keep staff it cannot pay hands over all its cash (rulebook, First trainer
// used).
export function salariesPaid(player: HydratedFoodChainPlayerState, bill: SalaryBill): number {
    return Math.min(player.cash, bill.due)
}

// Coffee is no food or drink to pay anyone with.
export function payableGoods(player: HydratedFoodChainPlayerState): Goods {
    return player.has(MilestoneId.FirstBeerSold) ? { ...player.goods, [Good.Coffee]: 0 } : noGoods()
}

// A marketeer busy with a campaign stays while anyone else can go, and so does a mass marketeer
// who was at work this turn (the designer on the forum, 2021).
export function staysToTheLast(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    employee: Employee
): boolean {
    const running = employeeDefinition(employee.type).campaignRuns !== undefined
    return state.isBusy(employee.id) || (running && player.isWorking(employee.id))
}

export function paydayProblem(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    fired: readonly string[],
    inKind: Goods = noGoods()
): string | undefined {
    if (new Set(fired).size !== fired.length) return 'That employee is already being let go'
    const owned = new Set(player.employees.map((employee) => employee.id))
    if (!fired.every((id) => owned.has(id))) return 'That employee is not yours'
    const paidInKind = goodsTotal(inKind)
    const payable = payableGoods(player)
    if (paidInKind > 0) {
        if (!player.has(MilestoneId.FirstBeerSold))
            return 'Only the “First beer sold” milestone lets you pay a salary with food or drink'
        if (!goodsCover(payable, inKind)) return 'You do not have that food or drink'
    }
    const bill = salaryBill(player, fired, inKind)
    if (paidInKind > bill.inKind)
        return 'You are paying with more food and drink than you have salaries to pay'
    const lastToGo = fired.filter((id) => staysToTheLast(state, player, player.employee(id)))
    if (lastToGo.length > 0) {
        // A marketeer whose campaign never ends goes like any other when there is a salary to
        // save by it; the campaign stays (the designer on the forum, 2023).
        const unpaid = lastToGo.some((id) => !drawsSalary(player, player.employee(id)))
        if (unpaid)
            return 'A marketeer on a permanent campaign who draws no salary cannot be let go'
        const others = player.employees.filter(
            (employee) => !staysToTheLast(state, player, employee) && drawsSalary(player, employee)
        )
        if (!others.every((employee) => fired.includes(employee.id))) {
            return 'A marketeer on a campaign can be let go only after everyone else who draws a salary'
        }
        const withoutLast = fired.filter((id) => id !== lastToGo[lastToGo.length - 1])
        if (salaryBill(player, withoutLast, inKind).due <= player.cash) {
            return 'A marketeer on a campaign can be let go only when the salaries cannot be paid'
        }
    }
    if (bill.due <= player.cash) return undefined
    if (!keepsUnpaidStaff(player)) {
        return 'You cannot pay these salaries: let more employees go'
    }
    return paidInKind < Math.min(bill.salaried, goodsTotal(payable))
        ? 'You are still short: pay more salaries with food or drink'
        : undefined
}

// The chain of the first trainer used keeps its staff, but pays all it can (rulebook, First
// trainer used).
export function keepsUnpaidStaff(player: HydratedFoodChainPlayerState): boolean {
    return player.has(MilestoneId.FirstTrainerUsed)
}

export function owesSalaries(player: HydratedFoodChainPlayerState): boolean {
    return player.employees.some((employee) => drawsSalary(player, employee))
}
