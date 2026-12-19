import {
    EmployeeType,
    LOWER_PRICES_DISCOUNT,
    MachineState,
    MilestoneId,
    capacityOf,
    employeeDefinition,
    shiftsAmong,
    type Board,
    type Capacity,
    type Employee,
    type HydratedFoodChainGameState,
    type HydratedFoodChainPlayerState,
    type Rules
} from '@tabletop/food-chain-magnate'

export type Workday = 'ahead' | 'now' | 'done'

export function workdayOf(
    state: HydratedFoodChainGameState,
    playerId: string
): Workday | undefined {
    if (state.machineState === MachineState.OrderOfBusiness) return 'ahead'
    if (state.machineState !== MachineState.Working) return undefined
    const order = state.turnManager.turnOrder
    const current = state.activePlayerIds[0]
    if (current === playerId) return 'now'
    return order.indexOf(playerId) < order.indexOf(current) ? 'done' : 'ahead'
}

export type PriceNote = { label: string; amount: number }

const PRICE_LABELS: Partial<Record<EmployeeType, string>> = {
    [EmployeeType.PricingManager]: 'pricing',
    [EmployeeType.DiscountManager]: 'discount',
    [EmployeeType.LuxuriesManager]: 'luxury'
}

// What moves a chain's price off the base price, adding up to its unit price: a pricing manager
// on the night shift cuts twice.
export function priceNotes(player: HydratedFoodChainPlayerState): PriceNote[] {
    const notes: PriceNote[] = []
    const workers = player.workers()
    for (const employee of workers) {
        const each = employeeDefinition(employee.type).priceChange
        if (each === undefined) continue
        const change = each * shiftsAmong(workers, employee)
        const label = PRICE_LABELS[employee.type] ?? 'pricing'
        const note = notes.find((candidate) => candidate.label === label)
        if (note) note.amount += change
        else notes.push({ label, amount: change })
    }
    if (player.has(MilestoneId.FirstToLowerPrices)) {
        notes.push({ label: 'milestone', amount: -LOWER_PRICES_DISCOUNT })
    }
    return notes
}

function toAct(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    workday: Workday
): Employee[] {
    if (workday === 'done') return []
    const acted = workday === 'now' ? (state.turn?.acted ?? []) : []
    return player
        .workers()
        .filter((employee) => !acted.includes(employee.id) && !state.isBusy(employee.id))
}

export function capacityToday(
    state: HydratedFoodChainGameState,
    board: Board,
    player: HydratedFoodChainPlayerState,
    workday: Workday,
    rules: Rules
): Capacity {
    const working = toAct(state, player, workday).map((employee) => employee.type)
    return capacityOf(state, board, player, working, rules)
}
