import { isMarketeer, isSalaried } from '../components/employees.js'
import { MilestoneId } from '../components/milestones.js'
import { RECRUITING_DISCOUNT, SALARY, TRAINING_DISCOUNT } from '../components/setup.js'
import type { HydratedFoodChainGameState } from './gameState.js'
import type { Employee, HydratedFoodChainPlayerState } from './playerState.js'
import { unusedManagerHires } from './structure.js'

export function drawsSalary(player: HydratedFoodChainPlayerState, employee: Employee): boolean {
    if (!isSalaried(employee.type)) return false
    return !(isMarketeer(employee.type) && player.has(MilestoneId.FirstBillboard))
}

// A recruiter who is let go gives no discount for the hires left unused.
export function salaryDiscount(
    player: HydratedFoodChainPlayerState,
    fired: readonly string[] = []
): number {
    const trained = player.has(MilestoneId.FirstToTrain) ? TRAINING_DISCOUNT : 0
    return unusedManagerHires(player, fired) * RECRUITING_DISCOUNT + trained
}

export type SalaryBill = { salaried: number; gross: number; discount: number; due: number }

// Every discount is taken, and the bill never falls below nothing.
export function salaryBill(
    player: HydratedFoodChainPlayerState,
    fired: readonly string[]
): SalaryBill {
    const kept = player.employees.filter((employee) => !fired.includes(employee.id))
    const salaried = kept.filter((employee) => drawsSalary(player, employee)).length
    const gross = salaried * SALARY
    const discount = Math.min(gross, salaryDiscount(player, fired))
    return { salaried, gross, discount, due: gross - discount }
}

// A busy marketeer goes only when everyone else on a salary has gone and the rest is still
// more than the chain can pay.
export function paydayProblem(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    fired: readonly string[]
): string | undefined {
    if (new Set(fired).size !== fired.length) return 'An employee can be let go once'
    const owned = new Set(player.employees.map((employee) => employee.id))
    if (!fired.every((id) => owned.has(id))) return 'That employee is not yours'
    const busyFired = fired.filter((id) => state.isBusy(id))
    if (busyFired.length > 0) {
        if (busyFired.some((id) => state.campaignOf(id)?.turns === undefined)) {
            return 'A marketeer on an eternal campaign stays'
        }
        const others = player.employees.filter(
            (employee) => !state.isBusy(employee.id) && drawsSalary(player, employee)
        )
        if (!others.every((employee) => fired.includes(employee.id))) {
            return 'A busy marketeer goes only after everyone else on a salary'
        }
        const withoutLast = fired.filter((id) => id !== busyFired[busyFired.length - 1])
        if (salaryBill(player, withoutLast).due <= player.cash) {
            return 'A busy marketeer goes only when the salaries cannot be paid'
        }
    }
    return salaryBill(player, fired).due <= player.cash
        ? undefined
        : 'You cannot pay these salaries: let more employees go'
}

export function owesSalaries(player: HydratedFoodChainPlayerState): boolean {
    return player.employees.some((employee) => drawsSalary(player, employee))
}
