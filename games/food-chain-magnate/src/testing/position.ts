import { Prng, type GameConfig, type Point } from '@tabletop/common'
import type { EmployeeType } from '../components/employees.js'
import { noGoods, type Goods } from '../components/goods.js'
import { MachineState } from '../definition/states.js'
import type { HydratedFoodChainGameState } from '../model/gameState.js'
import type { Employee } from '../model/playerState.js'
import { Table } from './table.js'

export function goods(wanted: Partial<Goods>): Goods {
    return { ...noGoods(), ...wanted }
}

export function opening(count = 2, config: GameConfig = {}): HydratedFoodChainGameState {
    const table = new Table(count, 11, undefined, config)
    table.playBotUntil(MachineState.Working, new Prng({ seed: 3, invocations: 0 }))
    const state = table.hydrated
    strip(state)
    return state
}

// Takes what the chains hold and what the houses want off the table; the map stays as it is.
export function strip(state: HydratedFoodChainGameState) {
    state.demand = {}
    state.marketedBy = {}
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

// Lays the map out afresh from rows of tile ids, each as printed, with nothing built on it.
export function town(state: HydratedFoodChainGameState, rows: readonly (readonly number[])[]) {
    state.tiles = rows.flatMap((tiles, row) =>
        tiles.map((tileId, column) => ({ tileId, rotation: 0 as const, column, row }))
    )
    state.restaurants = []
    state.houses = []
    state.gardens = []
    state.campaigns = []
    state.coffeeShops = []
    state.parks = []
    state.roads = []
    state.roadworks = []
    state.spareTiles = []
    state.offramps = []
    state.pizzaRadios = []
    state.demand = {}
    state.marketedBy = {}
}

export function restaurant(
    state: HydratedFoodChainGameState,
    playerId: string,
    cell: Point,
    entrance: Point
) {
    const count = state.restaurantsOf(playerId).length
    state.restaurants.push({
        id: `${playerId}/${count + 1}`,
        playerId,
        cell,
        entrance,
        open: true
    })
}

export function coffeeShop(state: HydratedFoodChainGameState, playerId: string, cell: Point) {
    const count = state.coffeeShopsOf(playerId).length
    state.coffeeShops.push({ id: `${playerId}/coffee/${count + 1}`, playerId, cell })
}
