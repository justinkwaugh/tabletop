import { Prng } from '@tabletop/common'
import type { EmployeeType } from '../components/employees.js'
import { noGoods, type Goods } from '../components/goods.js'
import { MachineState } from '../definition/states.js'
import type { HydratedFoodChainGameState } from '../model/gameState.js'
import type { Employee } from '../model/playerState.js'
import { Table } from './table.js'

export function goods(wanted: Partial<Goods>): Goods {
    return { ...noGoods(), ...wanted }
}

export function opening(count = 2): HydratedFoodChainGameState {
    const table = new Table(count, 11)
    table.playBotUntil(MachineState.Working, new Prng({ seed: 3, invocations: 0 }))
    const state = table.hydrated
    state.demand = {}
    state.campaigns = []
    state.bank = 1000
    state.bankBreaks = 0
    for (const player of state.players) {
        player.employees = []
        player.working = []
        player.previousWorking = []
        player.milestones = []
        player.recruits = {}
        player.hired = []
        player.goods = noGoods()
        player.cash = 0
        player.earned = 0
    }
    return state
}

let made = 0

export function staff(
    state: HydratedFoodChainGameState,
    playerId: string,
    ...types: EmployeeType[]
): Employee[] {
    const player = state.getPlayerState(playerId)
    return types.map((type) => {
        const employee = { id: `staff-${made++}`, type }
        player.employees.push(employee)
        player.working.push(employee.id)
        return employee
    })
}
