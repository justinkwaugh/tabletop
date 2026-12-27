import type { GameAction } from '@tabletop/common'
import {
    BonusKind,
    FOODS,
    GOOD_NAMES,
    STOCK_GOODS,
    campaignTile,
    employeeDefinition,
    isChooseOrder,
    isChooseReserve,
    isCleanUp,
    isCollectDrinks,
    isEndTurn,
    isHire,
    isLayPark,
    isLayRoad,
    isMoveRestaurant,
    isOpenStructures,
    isPassCoffeeShop,
    isPassFirstRestaurant,
    isPaySalaries,
    isPlaceCampaign,
    isPlaceCoffeeShop,
    isPlaceFirstRestaurant,
    isPlaceFreeMailbox,
    isPlaceGarden,
    isPlaceHouse,
    isPlaceMapTile,
    isPlaceOfframp,
    isPlacePizzaRadio,
    isPlaceRestaurant,
    isProduce,
    isRunCampaigns,
    isServeDinner,
    isSkipBonus,
    isSkipPizzaRadio,
    isStoreGoods,
    isSubmitStructure,
    isTrain,
    goodsTotal,
    houseName,
    type EmployeeType,
    type TrainingRoom,
    type Good,
    type Goods,
    withArticle
} from '@tabletop/food-chain-magnate'
import { CAMPAIGN_KIND_NAMES } from './art.js'
import { money } from './staff.js'

export type Told = {
    playerId?: string
    text: string
    goods?: Goods
}

export function list(parts: readonly string[], joiner: 'and' | 'or' = 'and'): string {
    if (parts.length <= 1) return parts.join('')
    return `${parts.slice(0, -1).join(', ')} ${joiner} ${parts[parts.length - 1]}`
}

export function countOf(count: number, good: Good): string {
    const name = GOOD_NAMES[good]
    return `${count} ${count === 1 || !FOODS.includes(good) ? name : `${name}s`}`
}

export function goodsText(goods: Goods): string {
    return list(
        STOCK_GOODS.filter((good) => goods[good] > 0).map((good) => countOf(goods[good], good))
    )
}

const BONUS_NAMES: Record<BonusKind, string> = {
    [BonusKind.Offramp]: 'offramp',
    [BonusKind.Campaign]: 'second campaign',
    [BonusKind.Mailbox]: 'free mailbox',
    [BonusKind.MapTile]: 'new map tile'
}

export function idleTrainingText(room: TrainingRoom): string {
    const spare = room.trainings - room.taken
    if (room.taken === 0) {
        const trainer = room.trainings === 1 ? 'Your trainer has' : 'Your trainers have'
        return `${trainer} no one on the beach to train. Only someone you hire today could be trained.`
    }
    const rest = spare === 1 ? 'The other' : `The other ${spare}`
    return `You have ${room.trainings} trainings today, but the staff on the beach can use only ${room.taken}. ${rest} can go only to someone you hire today.`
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
        [...counts].map(([name, count]) => (count === 1 ? withArticle(name) : `${count} ${name}s`))
    )
    const those = types.length === 1 ? 'it' : 'them'
    return `You hired ${hired} with none left in the supply. Train ${those} today or you lose ${those}.`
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
        isLayRoad(action) ||
        isLayPark(action) ||
        isEndTurn(action)
    ) {
        return action.metadata?.untrained ?? []
    }
    return []
}

export function untrainedHiresText(types: readonly EmployeeType[]): string {
    const hires = list(types.map((type) => employeeDefinition(type).name.toLowerCase()))
    return `the ${hires} hired from an empty supply left untrained`
}

export function capitalised(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1)
}

export function tell(action: GameAction): Told | undefined {
    const told = tellAction(action)
    const untrained = untrainedHires(action)
    if (!told || untrained.length === 0) return told
    return { ...told, text: `${told.text}; ${untrainedHiresText(untrained)}` }
}

function tellAction(action: GameAction): Told | undefined {
    if (isPlaceFirstRestaurant(action)) {
        return { playerId: action.playerId, text: 'opened their first restaurant' }
    }
    if (isPassFirstRestaurant(action)) {
        return { playerId: action.playerId, text: 'waited before opening their first restaurant' }
    }
    if (isChooseReserve(action)) {
        return { playerId: action.playerId, text: 'slipped a card into the bank reserve' }
    }
    if (isSubmitStructure(action)) {
        return { playerId: action.playerId, text: 'chose who would go to work' }
    }
    if (isOpenStructures(action)) return { text: 'The org charts were revealed' }
    if (isChooseOrder(action)) {
        return {
            playerId: action.playerId,
            text: `went ${ORDINALS[action.position] ?? `in place ${action.position + 1}`}`
        }
    }
    if (isHire(action)) {
        return {
            playerId: action.playerId,
            text: `hired ${withArticle(employeeDefinition(action.employee).name)}`
        }
    }
    if (isTrain(action)) {
        const to = action.steps[action.steps.length - 1].to
        const from = action.metadata?.from
        return {
            playerId: action.playerId,
            text: from
                ? `trained ${withArticle(employeeDefinition(from).name)} into ${employeeDefinition(to).name}`
                : `trained someone into ${employeeDefinition(to).name}`
        }
    }
    if (isPlaceCampaign(action)) {
        const kind = CAMPAIGN_KIND_NAMES[campaignTile(action.tile).kind].toLowerCase()
        const length = action.metadata?.eternal
            ? 'for good'
            : `for ${action.duration} ${action.duration === 1 ? 'turn' : 'turns'}`
        const goods =
            action.secondGood === undefined
                ? GOOD_NAMES[action.good]
                : `${GOOD_NAMES[action.good]} and ${GOOD_NAMES[action.secondGood]}`
        const campaign = action.metadata?.second ? `a second ${kind}` : withArticle(kind)
        return {
            playerId: action.playerId,
            text: `started ${campaign} campaign for ${goods}, ${length}`
        }
    }
    if (isPlaceFreeMailbox(action)) {
        return {
            playerId: action.playerId,
            text: `started a free mailbox campaign for ${GOOD_NAMES[action.good]}, for good`
        }
    }
    if (isPlacePizzaRadio(action)) {
        const house = action.metadata?.house
        return {
            playerId: action.playerId,
            text:
                house === undefined
                    ? 'placed a pizza radio'
                    : `placed a pizza radio by ${houseName(house)}`
        }
    }
    if (isSkipPizzaRadio(action)) {
        return { playerId: action.playerId, text: 'had nowhere to place a pizza radio' }
    }
    if (isPlaceOfframp(action)) {
        return { playerId: action.playerId, text: 'built an offramp from the highway' }
    }
    if (isPlaceMapTile(action)) {
        return { playerId: action.playerId, text: 'added a map tile to the town' }
    }
    if (isSkipBonus(action)) {
        const kind = action.metadata?.kind
        return {
            playerId: action.playerId,
            text: `placed no ${kind ? BONUS_NAMES[kind] : 'milestone bonus'}`
        }
    }
    if (isLayRoad(action)) {
        return { playerId: action.playerId, text: 'laid a road: it opens after dinner' }
    }
    if (isLayPark(action)) return { playerId: action.playerId, text: 'laid a park' }
    if (isPlaceCoffeeShop(action)) {
        return {
            playerId: action.playerId,
            text: action.metadata?.from ? 'moved a coffee shop' : 'opened a coffee shop'
        }
    }
    if (isPassCoffeeShop(action)) {
        return { playerId: action.playerId, text: 'opened no coffee shop' }
    }
    if (isProduce(action)) {
        const gained = action.metadata?.gained
        return {
            playerId: action.playerId,
            text: gained ? `added ${goodsText(gained)} to stock` : 'stocked the kitchen',
            ...(gained ? { goods: gained } : {})
        }
    }
    if (isCollectDrinks(action)) {
        const gained = action.metadata?.gained
        const how = action.flight ? 'flew in' : 'drove back with'
        return {
            playerId: action.playerId,
            text:
                gained && goodsTotal(gained) > 0
                    ? `${how} ${goodsText(gained)}`
                    : 'sent a buyer out',
            ...(gained ? { goods: gained } : {})
        }
    }
    if (isPlaceHouse(action)) {
        return { playerId: action.playerId, text: `built house ${action.house} with a garden` }
    }
    if (isPlaceGarden(action)) {
        return { playerId: action.playerId, text: `planted a garden at house ${action.house}` }
    }
    if (isPlaceRestaurant(action)) return { playerId: action.playerId, text: 'placed a restaurant' }
    if (isMoveRestaurant(action)) return { playerId: action.playerId, text: 'moved a restaurant' }
    if (isEndTurn(action)) return { playerId: action.playerId, text: 'ended the working day' }
    if (isServeDinner(action)) {
        const sold =
            action.metadata?.sales.filter((sale) => sale.playerId !== undefined).length ?? 0
        return {
            text:
                sold === 0
                    ? 'Dinnertime: nobody was served'
                    : `Dinnertime: ${sold} ${sold === 1 ? 'house ate' : 'houses ate'} out`
        }
    }
    if (isPaySalaries(action)) {
        const paid = action.metadata?.paid
        const fired = action.metadata?.fired ?? []
        const lets =
            fired.length > 0
                ? ` and let ${list(fired.map((type) => withArticle(employeeDefinition(type).name)))} go`
                : ''
        const inKind = action.inKind && goodsTotal(action.inKind) > 0 ? action.inKind : undefined
        const due = action.metadata?.due ?? paid
        const pays =
            paid === undefined
                ? 'paid the salaries'
                : `paid ${money(paid)}${paid === due ? '' : ` of ${money(due ?? paid)}`} in salaries`
        return {
            playerId: action.playerId,
            text: `${pays}${inKind ? ` and ${goodsText(inKind)} in kind` : ''}${lets}`,
            ...(inKind ? { goods: inKind } : {})
        }
    }
    if (isRunCampaigns(action)) {
        const runs = action.metadata?.runs.length ?? 0
        return {
            text:
                runs === 0
                    ? 'No campaigns were running'
                    : `${runs} ${runs === 1 ? 'campaign ran' : 'campaigns ran'}`
        }
    }
    if (isStoreGoods(action)) {
        return {
            playerId: action.playerId,
            text: `kept ${goodsText(action.keep) || 'nothing'} in the freezer`,
            goods: action.keep
        }
    }
    if (isCleanUp(action)) return { text: 'The diners closed for the night' }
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
