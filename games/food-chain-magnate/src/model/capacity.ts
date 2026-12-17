import { EmployeeType, employeeDefinition, isManager } from '../components/employees.js'
import { DRINKS, GOODS, noGoods, type Good, type Goods } from '../components/goods.js'
import { MilestoneId } from '../components/milestones.js'
import type { Rules } from '../definition/gameConfig.js'
import type { Board } from './board.js'
import type { HydratedFoodChainGameState } from './gameState.js'
import type { HydratedFoodChainPlayerState } from './playerState.js'
import { availableEmployees, staffCapacity } from './structure.js'
import { roadRouteOptions } from './roadRoutes.js'
import { flightOptions } from './supplies.js'

// So many goods in all, each of whichever of these kinds the chain chooses as it is made.
export type Choice = { goods: readonly Good[]; amount: number }

export type Capacity = {
    // What the cooks make whatever anyone chooses.
    sure: Goods
    choices: Choice[]
    // Each buyer's best trip for each drink; a buyer makes one trip, so not all can be had in full.
    trips: Goods
}

type BuyerMilestonePerks = { more: boolean; further: boolean; requiredAtWork: EmployeeType[] }

const BUYER_PERKS = [
    { perk: 'more', milestone: MilestoneId.FirstErrandBoy, card: EmployeeType.ErrandBoy },
    { perk: 'further', milestone: MilestoneId.FirstCartOperator, card: EmployeeType.CartOperator }
] as const

type MostSourcesOnOneTrip = (byAir: boolean, range: number) => Goods

function mostSourcesOnOneTrip(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string
): MostSourcesOnOneTrip {
    const known = new Map<string, Goods>()
    return (byAir, range) => {
        const key = `${byAir}/${range}`
        const found = known.get(key)
        if (found) return found
        const options = byAir
            ? flightOptions(state, board, playerId, range)
            : roadRouteOptions(state, board, playerId, range)
        const most = noGoods()
        for (const { sources } of options) {
            for (const drink of DRINKS) {
                const passed = sources.filter((source) => source.good === drink).length
                most[drink] = Math.max(most[drink], passed)
            }
        }
        known.set(key, most)
        return most
    }
}

function cardMost(
    type: EmployeeType,
    perks: BuyerMilestonePerks,
    sourcesOnOneTrip: MostSourcesOnOneTrip
): Goods {
    const { produces, buys } = employeeDefinition(type)
    const most = noGoods()
    if (produces) for (const good of produces.goods) most[good] = produces.amount
    if (!buys) return most
    const extra = perks.more ? 1 : 0
    if ('anyDrink' in buys) {
        for (const drink of DRINKS) most[drink] = buys.anyDrink + extra
        return most
    }
    const passed = sourcesOnOneTrip(buys.byAir, buys.range + (perks.further ? 1 : 0))
    for (const drink of DRINKS) most[drink] = passed[drink] * (buys.perSource + extra)
    return most
}

function holdsOrTakes(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    milestone: MilestoneId,
    card: EmployeeType,
    working: readonly EmployeeType[],
    rules: Rules
): boolean {
    return (
        player.has(milestone) ||
        (rules.milestones && state.milestoneOpen(milestone) && working.includes(card))
    )
}

function addChoice(choices: Choice[], goods: readonly Good[], amount: number) {
    const known = choices.find((choice) => choice.goods.join() === goods.join())
    if (known) known.amount += amount
    else choices.push({ goods, amount })
}

export function capacityOf(
    state: HydratedFoodChainGameState,
    board: Board,
    player: HydratedFoodChainPlayerState,
    working: readonly EmployeeType[],
    rules: Rules
): Capacity {
    const perks: BuyerMilestonePerks = { more: false, further: false, requiredAtWork: [] }
    for (const { perk, milestone, card } of BUYER_PERKS) {
        perks[perk] = holdsOrTakes(state, player, milestone, card, working, rules)
    }
    const sourcesOnOneTrip = mostSourcesOnOneTrip(state, board, player.playerId)
    const capacity: Capacity = { sure: noGoods(), choices: [], trips: noGoods() }
    for (const type of working) {
        const { produces, buys } = employeeDefinition(type)
        const most = cardMost(type, perks, sourcesOnOneTrip)
        if (produces && produces.goods.length === 1) {
            for (const good of produces.goods) capacity.sure[good] += most[good]
        } else if (produces) {
            addChoice(capacity.choices, produces.goods, produces.amount)
        } else if (buys && 'anyDrink' in buys) {
            addChoice(capacity.choices, DRINKS, most[DRINKS[0]])
        } else if (buys) {
            for (const drink of DRINKS) capacity.trips[drink] += most[drink]
        }
    }
    return capacity
}

function perkChoices(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    held: readonly EmployeeType[],
    rules: Rules
): BuyerMilestonePerks[] {
    let choices: BuyerMilestonePerks[] = [{ more: false, further: false, requiredAtWork: [] }]
    for (const { perk, milestone, card } of BUYER_PERKS) {
        if (player.has(milestone)) {
            choices = choices.map((choice) => ({ ...choice, [perk]: true }))
        } else if (holdsOrTakes(state, player, milestone, card, held, rules)) {
            choices = choices.flatMap((choice) => [
                choice,
                { ...choice, [perk]: true, requiredAtWork: [...choice.requiredAtWork, card] }
            ])
        }
    }
    return choices
}

export function capacityPossible(
    state: HydratedFoodChainGameState,
    board: Board,
    player: HydratedFoodChainPlayerState,
    rules: Rules
): Goods {
    const held = availableEmployees(state, player)
        .map((employee) => employee.type)
        .filter((type) => !isManager(type))
    const slots = staffCapacity(state, player)
    const sourcesOnOneTrip = mostSourcesOnOneTrip(state, board, player.playerId)
    const best = noGoods()
    for (const perks of perkChoices(state, player, held, rules)) {
        if (perks.requiredAtWork.length > slots) continue
        const others = [...held]
        for (const card of perks.requiredAtWork) others.splice(others.indexOf(card), 1)
        const played = perks.requiredAtWork.map((type) => cardMost(type, perks, sourcesOnOneTrip))
        const rest = others.map((type) => cardMost(type, perks, sourcesOnOneTrip))
        for (const good of GOODS) {
            const chosen = rest
                .map((most) => most[good])
                .sort((a, b) => b - a)
                .slice(0, slots - perks.requiredAtWork.length)
            const total = [...played.map((most) => most[good]), ...chosen].reduce(
                (sum, amount) => sum + amount,
                0
            )
            best[good] = Math.max(best[good], total)
        }
    }
    return best
}
