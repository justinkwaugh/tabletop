import type { GameAction } from '@tabletop/common'
import {
    GOODS,
    GOOD_NAMES,
    campaignTile,
    employeeDefinition,
    isChooseOrder,
    isChooseReserve,
    isCleanUp,
    isCollectDrinks,
    isEndTurn,
    isHire,
    isMoveRestaurant,
    isOpenStructures,
    isPassFirstRestaurant,
    isPaySalaries,
    isPlaceCampaign,
    isPlaceFirstRestaurant,
    isPlaceGarden,
    isPlaceHouse,
    isPlaceRestaurant,
    isProduce,
    isRunCampaigns,
    isServeDinner,
    isStoreGoods,
    isSubmitStructure,
    isTrain,
    goodsTotal,
    type EmployeeType,
    type TrainingRoom,
    type Good,
    type Goods
} from '@tabletop/food-chain-magnate'
import { CAMPAIGN_KIND_NAMES } from './art.js'
import { money } from './staff.js'

export type Told = {
    playerId?: string
    text: string
    goods?: Goods
}

export function list(parts: readonly string[]): string {
    if (parts.length <= 1) return parts.join('')
    return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

export function countOf(count: number, good: Good): string {
    const name = GOOD_NAMES[good]
    return `${count} ${count === 1 || name === 'beer' || name === 'lemonade' || name === 'soda' ? name : `${name}s`}`
}

export function goodsText(goods: Goods): string {
    return list(GOODS.filter((good) => goods[good] > 0).map((good) => countOf(goods[good], good)))
}

function article(name: string): string {
    return /^[aeiou]/i.test(name) ? `an ${name}` : `a ${name}`
}

export function idleTrainingText(room: TrainingRoom): string {
    const spare = room.trainings - room.taken
    if (room.taken === 0) {
        const trainer = room.trainings === 1 ? 'Your trainer has' : 'Your trainers have'
        return `${trainer} no one on the beach to train. Only someone you hire today could be trained.`
    }
    const rest = spare === 1 ? 'The other' : `The other ${spare}`
    return `You can train ${room.trainings} times today and those on the beach can take only ${room.taken}. ${rest} could only go to someone you hire today.`
}

export function hireToTrainText(spare: number): string {
    return spare === 1
        ? 'A trainer has no one on the beach to train. Hire someone who can be trained.'
        : `${spare} trainings have no one on the beach to take them. Hire people who can be trained.`
}

export function borrowedHiresText(types: readonly EmployeeType[]): string {
    const counts = new Map<string, number>()
    for (const type of types) {
        const name = employeeDefinition(type).name.toLowerCase()
        counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    const hired = list(
        [...counts].map(([name, count]) => (count === 1 ? article(name) : `${count} ${name}s`))
    )
    const those = types.length === 1 ? 'it' : 'them'
    return `You hired ${hired} with none left in the stock. Train ${those} today or you lose ${those}.`
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth']

// Rulings, choice 8: a card hired from an empty stock leaves when the player moves past the
// Train step without training it; the action that moved on records it.
function untrainedHires(action: GameAction): EmployeeType[] {
    if (
        isPlaceCampaign(action) ||
        isProduce(action) ||
        isCollectDrinks(action) ||
        isPlaceHouse(action) ||
        isPlaceGarden(action) ||
        isPlaceRestaurant(action) ||
        isMoveRestaurant(action) ||
        isEndTurn(action)
    ) {
        return action.metadata?.untrained ?? []
    }
    return []
}

export function untrainedHiresText(types: readonly EmployeeType[]): string {
    const hires = list(types.map((type) => employeeDefinition(type).name.toLowerCase()))
    return types.length === 1
        ? `the ${hires} hired from an empty stock leaves untrained`
        : `the ${hires} hired from an empty stock leave untrained`
}

export function tell(action: GameAction): Told | undefined {
    const told = tellAction(action)
    const untrained = untrainedHires(action)
    if (!told || untrained.length === 0) return told
    return { ...told, text: `${told.text}; ${untrainedHiresText(untrained)}` }
}

function tellAction(action: GameAction): Told | undefined {
    if (isPlaceFirstRestaurant(action)) {
        return { playerId: action.playerId, text: 'opens a first restaurant' }
    }
    if (isPassFirstRestaurant(action)) {
        return { playerId: action.playerId, text: 'waits before opening a first restaurant' }
    }
    if (isChooseReserve(action)) {
        return { playerId: action.playerId, text: 'slips a card into the bank reserve' }
    }
    if (isSubmitStructure(action)) {
        return { playerId: action.playerId, text: 'has chosen who goes to work' }
    }
    if (isOpenStructures(action)) return { text: 'The company structures are opened' }
    if (isChooseOrder(action)) {
        return {
            playerId: action.playerId,
            text: `goes ${ORDINALS[action.position] ?? `in place ${action.position + 1}`}`
        }
    }
    if (isHire(action)) {
        return {
            playerId: action.playerId,
            text: `hires ${article(employeeDefinition(action.employee).name)}`
        }
    }
    if (isTrain(action)) {
        const to = action.steps[action.steps.length - 1].to
        const from = action.metadata?.from
        return {
            playerId: action.playerId,
            text: from
                ? `trains ${article(employeeDefinition(from).name)} to ${employeeDefinition(to).name}`
                : `trains someone to ${employeeDefinition(to).name}`
        }
    }
    if (isPlaceCampaign(action)) {
        const kind = CAMPAIGN_KIND_NAMES[campaignTile(action.tile).kind].toLowerCase()
        const length = action.metadata?.eternal
            ? 'for good'
            : `for ${action.duration} ${action.duration === 1 ? 'turn' : 'turns'}`
        return {
            playerId: action.playerId,
            text: `starts ${article(kind)} campaign for ${GOOD_NAMES[action.good]}, ${length}`
        }
    }
    if (isProduce(action)) {
        const gained = action.metadata?.gained
        return {
            playerId: action.playerId,
            text: gained ? `adds ${goodsText(gained)} to stock` : 'stocks the kitchen',
            ...(gained ? { goods: gained } : {})
        }
    }
    if (isCollectDrinks(action)) {
        const gained = action.metadata?.gained
        const how = action.flight ? 'flies in' : 'drives back with'
        return {
            playerId: action.playerId,
            text:
                gained && goodsTotal(gained) > 0
                    ? `${how} ${goodsText(gained)}`
                    : 'sends a buyer out',
            ...(gained ? { goods: gained } : {})
        }
    }
    if (isPlaceHouse(action)) {
        return { playerId: action.playerId, text: `builds house ${action.house} with a garden` }
    }
    if (isPlaceGarden(action)) {
        return { playerId: action.playerId, text: `plants a garden at house ${action.house}` }
    }
    if (isPlaceRestaurant(action)) return { playerId: action.playerId, text: 'places a restaurant' }
    if (isMoveRestaurant(action)) return { playerId: action.playerId, text: 'moves a restaurant' }
    if (isEndTurn(action)) return { playerId: action.playerId, text: 'ends the working day' }
    if (isServeDinner(action)) {
        const sold =
            action.metadata?.sales.filter((sale) => sale.playerId !== undefined).length ?? 0
        return {
            text:
                sold === 0
                    ? 'Dinnertime: nobody is served'
                    : `Dinnertime: ${sold} ${sold === 1 ? 'house eats' : 'houses eat'} out`
        }
    }
    if (isPaySalaries(action)) {
        const paid = action.metadata?.paid
        const fired = action.metadata?.fired ?? []
        const lets =
            fired.length > 0
                ? ` and lets go of ${list(fired.map((type) => article(employeeDefinition(type).name)))}`
                : ''
        return {
            playerId: action.playerId,
            text: `${paid === undefined ? 'pays the salaries' : `pays ${money(paid)} in salaries`}${lets}`
        }
    }
    if (isRunCampaigns(action)) {
        const runs = action.metadata?.campaigns.length ?? 0
        return {
            text:
                runs === 0
                    ? 'No campaigns are running'
                    : `${runs} ${runs === 1 ? 'campaign runs' : 'campaigns run'}`
        }
    }
    if (isStoreGoods(action)) {
        return {
            playerId: action.playerId,
            text: `keeps ${goodsText(action.keep) || 'nothing'} in the freezer`,
            goods: action.keep
        }
    }
    if (isCleanUp(action)) return { text: 'The diners close for the night' }
    return undefined
}

const TURNED_PROBLEMS: Record<string, string> = {
    'That is off the map': 'it would leave the map',
    'A campaign needs empty squares': 'it would cover squares that are taken',
    'A campaign must lie beside a road': 'it would touch no road',
    'No road leads there from your restaurants': 'no road would lead to it from your restaurants',
    'That is out of this marketeer’s range': 'it would be out of this marketeer’s range'
}

export function oneWayText(problem: string): string {
    const why = TURNED_PROBLEMS[problem]
    return why
        ? `It fits only this way on this square: turned, ${why}.`
        : 'It fits only this way on this square.'
}
