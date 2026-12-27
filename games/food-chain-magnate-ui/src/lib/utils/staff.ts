import {
    CEO,
    CEO_HIRES,
    CampaignKind,
    Department,
    EMPLOYEES,
    EmployeeType,
    GOOD_NAMES,
    Good,
    MilestoneId,
    SALARY,
    employeeDefinition,
    isManager,
    isMarketeer,
    isSalaried,
    liesOffTheMap,
    routeBuyer,
    type Employee,
    type PriceRange
} from '@tabletop/food-chain-magnate'
import {
    CAMPAIGN_KIND_NAMES,
    CEO_CARD,
    CEO_PORTRAIT,
    EMPLOYEE_CARDS,
    EMPLOYEE_PORTRAITS
} from './art.js'

export type CardId = EmployeeType | typeof CEO

// Goods whose name stands for any number of them.
const UNCOUNTED: readonly Good[] = [Good.Coffee, Good.Kimchi, Good.Sushi, Good.Noodles]

export type DepartmentLook = { name: string; fill: string; ink: string }

const Ink = '#1d1a1b'
const Paper = '#f7edd6'

export const DEPARTMENTS: Record<Department, DepartmentLook> = {
    [Department.Management]: { name: 'Management', fill: '#1d1a1b', ink: Paper },
    [Department.Staffing]: { name: 'Recruiting and training', fill: '#b9b0ae', ink: Ink },
    [Department.Service]: { name: 'Service and finance', fill: '#b9a3d0', ink: Ink },
    [Department.Expansion]: { name: 'Expansion', fill: '#d9584c', ink: Ink },
    [Department.Pricing]: { name: 'Pricing', fill: '#f2a98f', ink: Ink },
    [Department.Buying]: { name: 'Buyers', fill: '#b5d99c', ink: Ink },
    [Department.Marketing]: { name: 'Marketing', fill: '#a6d4ea', ink: Ink },
    [Department.Kitchen]: { name: 'Kitchen', fill: '#a3ad4f', ink: Ink },
    [Department.Coffee]: { name: 'Coffee', fill: '#a2ceb4', ink: Ink }
}

export const DEPARTMENT_ORDER: readonly Department[] = [
    Department.Management,
    Department.Staffing,
    Department.Kitchen,
    Department.Coffee,
    Department.Buying,
    Department.Marketing,
    Department.Pricing,
    Department.Service,
    Department.Expansion
]

const SHORT_NAMES: Partial<Record<EmployeeType, string>> = {
    [EmployeeType.ManagementTrainee]: 'Mgmt Trainee',
    [EmployeeType.JuniorVicePresident]: 'Junior VP',
    [EmployeeType.VicePresident]: 'Vice President',
    [EmployeeType.SeniorVicePresident]: 'Senior VP',
    [EmployeeType.ExecutiveVicePresident]: 'Executive VP',
    [EmployeeType.NewBusinessDeveloper]: 'Business Developer',
    [EmployeeType.MarketingTrainee]: 'Mktg Trainee',
    [EmployeeType.NightShiftManager]: 'Night Shift Mgr',
    [EmployeeType.GourmetFoodCritic]: 'Food Critic'
}

export function cardName(card: CardId): string {
    return card === CEO ? 'CEO' : employeeDefinition(card).name
}

export function shortName(card: CardId): string {
    return card === CEO ? 'CEO' : (SHORT_NAMES[card] ?? employeeDefinition(card).name)
}

export function cardArt(card: CardId): string {
    return card === CEO ? CEO_CARD : EMPLOYEE_CARDS[card]
}

export function portraitOf(card: CardId): string {
    return card === CEO ? CEO_PORTRAIT : EMPLOYEE_PORTRAITS[card]
}

export function departmentOf(card: CardId): DepartmentLook {
    return DEPARTMENTS[card === CEO ? Department.Management : employeeDefinition(card).department]
}

function plural(count: number, one: string, many = `${one}s`): string {
    return `${count} ${count === 1 ? one : many}`
}

export type Payer = {
    has(milestone: MilestoneId): boolean
    employees: readonly Pick<Employee, 'type' | 'unpaid'>[]
}

// A card a milestone brought the chain that never draws a salary.
function joinedFree(card: EmployeeType, payer: Payer): boolean {
    return payer.employees.some((employee) => employee.type === card && employee.unpaid === true)
}

export function salaryWaived(card: CardId, payer: Payer | undefined): boolean {
    if (card === CEO || payer === undefined || !isSalaried(card)) return false
    return (isMarketeer(card) && payer.has(MilestoneId.FirstBillboard)) || joinedFree(card, payer)
}

export function cardFacts(card: CardId, ceoSlots: number, payer?: Payer): string[] {
    if (card === CEO) {
        return [
            `Heads the chain: ${plural(ceoSlots, 'employee')} report to the CEO.`,
            `Hires ${plural(CEO_HIRES, 'person', 'people')} a turn.`,
            'Always at work, and draws no salary.'
        ]
    }
    const definition = employeeDefinition(card)
    const facts: string[] = []
    if (definition.slots !== undefined) {
        facts.push(
            `A manager: ${plural(definition.slots, 'employee')} report to this card. Reports to the CEO, and to nobody else.`
        )
    }
    if (definition.hires !== undefined) {
        facts.push(
            definition.hires === 1
                ? 'Hires 1 person a turn.'
                : `Hires up to ${definition.hires} people a turn. Each hire left unused takes $5 off your salaries.`
        )
    }
    if (definition.trainings !== undefined) {
        facts.push(
            `Trains ${plural(definition.trainings, 'time')} a turn: an employee on the beach moves one step up the career ladder.`
        )
    }
    if (definition.produces) {
        const goods = definition.produces.goods.map((good) => GOOD_NAMES[good]).join(' or ')
        const { amount } = definition.produces
        facts.push(
            UNCOUNTED.includes(definition.produces.goods[0])
                ? `Makes ${amount} ${goods} a turn.`
                : `Makes ${plural(amount, goods)} a turn.`
        )
    }
    if (definition.opensCoffeeShop) {
        facts.push(
            definition.opensCoffeeShop.ranged
                ? 'Training someone into this card opens a coffee shop within 2 tile borders by road of your restaurants and coffee shops.'
                : 'Training someone into this card opens a coffee shop anywhere in town.'
        )
    }
    if (definition.preserves) {
        facts.push(
            `Makes ${definition.preserves.amount} ${GOOD_NAMES[definition.preserves.good]} at the end of every clean-up, after the unsold food and drink are thrown away.`
        )
    }
    const route = routeBuyer(definition.buys)
    if (route) {
        facts.push(
            route.byAir
                ? `Flies from a tile holding one of your restaurants over ${plural(route.range, 'more tile')}, turning where you like, and brings ${plural(route.perSource, 'drink')} from every source under the flight.`
                : `Drives from one of your restaurants across up to ${plural(route.range, 'tile border')} and brings ${plural(route.perSource, 'drink')} from every source the road passes.`
        )
    } else if (definition.buys && 'anyDrink' in definition.buys) {
        facts.push(`Brings ${plural(definition.buys.anyDrink, 'drink')} of any kind.`)
    }
    if (definition.marketing) {
        const { kinds, maxDuration, range } = definition.marketing
        facts.push(
            `Starts a campaign: ${kinds.map((kind) => CAMPAIGN_KIND_NAMES[kind].toLowerCase()).join(', ')}.`
        )
        if (kinds.includes(CampaignKind.GourmetGuide)) {
            facts.push(
                'A gourmet guide is placed beside the map and reaches every house with a garden.'
            )
        }
        if (kinds.includes(CampaignKind.GiantBillboard)) {
            facts.push(
                'A giant billboard stands in the rural area, and adds 2 of its item to the rural area’s demand every turn, without limit. The rural area eats last, and only chains joined to it by a highway offramp can serve it.'
            )
        }
        const where = liesOffTheMap(kinds[0])
            ? ''
            : range !== undefined
              ? `, within ${plural(range, 'tile border')} of one of your restaurants by road`
              : ', anywhere on the map'
        facts.push(
            maxDuration === undefined
                ? 'It never ends, and the marketeer stays busy with it.'
                : `It runs up to ${plural(maxDuration, 'turn')}${where}. The marketeer is busy until it ends.`
        )
    }
    if (definition.campaignRuns !== undefined) {
        facts.push(
            'While this card is at work, every campaign on the map runs once more in the marketing phase.'
        )
    }
    if (definition.lobbying) {
        facts.push(
            `Lays a new road or a park within ${plural(definition.lobbying.range, 'tile border')} of one of your restaurants by road. A new road opens after dinner. Tonight, driving past its construction counts as one more tile border.`
        )
        facts.push('A house beside a park pays double, or triple if it also has a garden.')
    }
    if (definition.houseBonus !== undefined) {
        facts.push(`Adds $${definition.houseBonus} for every house you sell to.`)
    }
    if (definition.nightShift) {
        facts.push(
            'While this card is at work, everyone at work whose card shows no salary works twice.'
        )
    }
    if (definition.billing !== undefined) {
        facts.push(
            'Wins a tied sale ahead of any number of waitresses. Against another star, the earlier letter wins.'
        )
    }
    if (definition.priceChange !== undefined) {
        facts.push(
            definition.priceChange > 0
                ? `Your prices are $${definition.priceChange} higher.`
                : `Your prices are $${-definition.priceChange} lower.`
        )
    }
    if (definition.restaurants) {
        facts.push(
            definition.restaurants.range !== undefined
                ? `Places a new restaurant within ${plural(definition.restaurants.range, 'tile border')} of one of yours by road. It opens at the end of the turn.`
                : 'Places a new restaurant anywhere, open right away, or moves one of yours.'
        )
        facts.push(
            'While this card is at work your restaurants are drive-ins: every corner is an entrance.'
        )
    }
    switch (card) {
        case EmployeeType.Waitress:
            facts.push(
                'Earns $3 at dinnertime. The chain with the most waitresses wins a tied sale.'
            )
            break
        case EmployeeType.NewBusinessDeveloper:
            facts.push(
                'Builds a new house with a garden, or plants a garden at a house without one.'
            )
            break
        case EmployeeType.Cfo:
            facts.push('Adds 50% to everything you earn at dinnertime.')
            break
    }
    if (definition.entry && definition.salaried) facts.push('Hired straight from the supply.')
    facts.push(
        !definition.salaried
            ? 'Draws no salary.'
            : payer !== undefined && joinedFree(card, payer)
              ? 'Yours draws no salary: it joined you through a milestone and works for free.'
              : salaryWaived(card, payer)
                ? `Yours draws no salary, thanks to your “First billboard placed” milestone. Other chains pay $${SALARY}.`
                : `Draws a salary of $${SALARY}.`
    )
    if (definition.billing !== undefined) facts.push('A chain holds only one movie star.')
    else if (definition.limited) facts.push('A chain holds only one.')
    return facts
}

export function cardMarks(card: CardId, payer?: Payer): { limited: boolean; salaried: boolean } {
    if (card === CEO) return { limited: false, salaried: false }
    const definition = employeeDefinition(card)
    return {
        limited: definition.limited,
        salaried: definition.salaried && !salaryWaived(card, payer)
    }
}

export function cardHint(card: EmployeeType): string {
    const definition = employeeDefinition(card)
    if (definition.nightShift) return 'Unsalaried\nwork twice'
    if (definition.slots !== undefined) return `${definition.slots} slots`
    if (definition.hires !== undefined) return `Hires ${definition.hires}`
    if (definition.trainings !== undefined) return `Trains ${definition.trainings}`
    if (definition.produces) {
        const [good, other] = definition.produces.goods.map((made) => GOOD_NAMES[made])
        const { amount } = definition.produces
        if (other) return `${amount} ${good}\nor ${other}`
        const made = UNCOUNTED.includes(definition.produces.goods[0])
            ? `${amount} ${good}`
            : plural(amount, good)
        return definition.opensCoffeeShop ? `${made}\nCoffee shop` : made
    }
    if (definition.preserves) {
        return `${definition.preserves.amount} ${GOOD_NAMES[definition.preserves.good]}\nat clean-up`
    }
    const route = routeBuyer(definition.buys)
    if (route) {
        return `${route.byAir ? 'Flies' : 'Drives'} ${route.range}\n${route.perSource} per stop`
    }
    if (definition.buys && 'anyDrink' in definition.buys) {
        return `${plural(definition.buys.anyDrink, 'drink')},\nany kind`
    }
    if (definition.marketing) {
        const highest = definition.marketing.kinds[definition.marketing.kinds.length - 1]
        const kind = CAMPAIGN_KIND_NAMES[highest]
        if (highest === CampaignKind.GourmetGuide) return 'Guide: all\ngarden houses'
        if (highest === CampaignKind.GiantBillboard) return 'Giant billboard\nRural area'
        return definition.marketing.kinds.length === 1 ? kind : `Up to\n${kind.toLowerCase()}`
    }
    if (definition.campaignRuns !== undefined) return 'Campaigns\nrun again'
    if (definition.lobbying) return `Road or park\nwithin ${definition.lobbying.range}`
    if (definition.houseBonus !== undefined) return `+$${definition.houseBonus}\nper house served`
    if (definition.billing !== undefined) return 'Wins ties\nover waitresses'
    if (definition.priceChange !== undefined) {
        return definition.priceChange > 0
            ? `Price +$${definition.priceChange}`
            : `Price −$${-definition.priceChange}`
    }
    if (definition.restaurants) {
        return definition.restaurants.range === undefined
            ? 'Restaurant\nanywhere'
            : `Restaurant\nwithin ${definition.restaurants.range}`
    }
    switch (card) {
        case EmployeeType.Waitress:
            return 'Earns $3\nwins ties'
        case EmployeeType.NewBusinessDeveloper:
            return 'New house\nor garden'
        case EmployeeType.Cfo:
            return '+50%\nearnings'
        default:
            return ''
    }
}

const TYPE_ORDER = new Map(EMPLOYEES.map((employee, index) => [employee.type, index]))

export type StaffGroup = { type: EmployeeType; employees: Employee[] }

export function groupStaff(employees: readonly Employee[]): StaffGroup[] {
    const groups = new Map<EmployeeType, Employee[]>()
    for (const employee of employees) {
        const group = groups.get(employee.type)
        if (group) group.push(employee)
        else groups.set(employee.type, [employee])
    }
    return [...groups.entries()]
        .map(([type, members]) => ({ type, employees: members }))
        .sort((a, b) => (TYPE_ORDER.get(a.type) ?? 0) - (TYPE_ORDER.get(b.type) ?? 0))
}

export type CardCount = { type: EmployeeType; count: number }

export function staffShelf(types: readonly EmployeeType[]): CardCount[] {
    const counts = new Map<EmployeeType, number>()
    for (const type of types) counts.set(type, (counts.get(type) ?? 0) + 1)
    const rank = (type: EmployeeType) => (isManager(type) ? 0 : 1)
    return [...counts.entries()]
        .map(([type, count]) => ({ type, count }))
        .sort(
            (a, b) =>
                rank(a.type) - rank(b.type) ||
                (TYPE_ORDER.get(a.type) ?? 0) - (TYPE_ORDER.get(b.type) ?? 0)
        )
}

export function newHiresNote(group: StaffGroup, hired: readonly string[]): string | undefined {
    const fresh = group.employees.filter((employee) => hired.includes(employee.id)).length
    if (fresh === 0) return undefined
    return group.employees.length === 1 ? 'New' : `${fresh} new`
}

export function campaignNote(tiles: readonly number[], turns: number | undefined): string {
    const runs = turns === undefined ? 'for good' : `${turns} ${turns === 1 ? 'turn' : 'turns'}`
    return `No. ${tiles.join(' & ')}\n${runs}`
}

export function money(amount: number): string {
    return amount < 0 ? `−$${-amount}` : `$${amount}`
}

export type Span = { low: number; high: number }

export function exactly(value: number): Span {
    return { low: value, high: value }
}

export function spanText(span: Span): string {
    return span.low === span.high ? String(span.low) : `${span.low}–${span.high}`
}

export function priceText(price: PriceRange): string {
    return price.low === price.high ? money(price.low) : `${money(price.low)}–${money(price.high)}`
}
