import {
    CEO,
    CEO_HIRES,
    CampaignKind,
    Department,
    EMPLOYEES,
    EmployeeType,
    GOOD_NAMES,
    MilestoneId,
    SALARY,
    employeeDefinition,
    isMarketeer,
    isSalaried,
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
    [Department.Kitchen]: { name: 'Kitchen', fill: '#a3ad4f', ink: Ink }
}

export const DEPARTMENT_ORDER: readonly Department[] = [
    Department.Management,
    Department.Staffing,
    Department.Kitchen,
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
    [EmployeeType.MarketingTrainee]: 'Mktg Trainee'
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

export type Payer = { has(milestone: MilestoneId): boolean }

export function salaryWaived(card: CardId, payer: Payer | undefined): boolean {
    if (card === CEO || payer === undefined) return false
    return isSalaried(card) && isMarketeer(card) && payer.has(MilestoneId.FirstBillboard)
}

export function cardFacts(card: CardId, ceoSlots: number, payer?: Payer): string[] {
    if (card === CEO) {
        return [
            `Heads the company: ${plural(ceoSlots, 'employee')} report to the CEO.`,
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
            `Trains ${plural(definition.trainings, 'time')} a turn: an employee on the beach moves a step up their career.`
        )
    }
    if (definition.produces) {
        const goods = definition.produces.goods.map((good) => GOOD_NAMES[good]).join(' or ')
        facts.push(`Makes ${plural(definition.produces.amount, goods)} a turn.`)
    }
    const route = routeBuyer(definition.buys)
    if (route) {
        facts.push(
            route.byAir
                ? `Flies from a tile with one of your restaurants on to up to ${plural(route.range, 'more tile')}, turning where you like, and brings ${plural(route.perSource, 'drink')} from every source under the flight.`
                : `Drives from one of your restaurants across up to ${plural(route.range, 'tile border')} and brings ${plural(route.perSource, 'drink')} from every source the road passes.`
        )
    } else if (definition.buys && 'anyDrink' in definition.buys) {
        facts.push(`Brings ${plural(definition.buys.anyDrink, 'drink')} of any kind.`)
    }
    if (definition.marketing) {
        const kinds = [
            CampaignKind.Billboard,
            CampaignKind.Mailbox,
            CampaignKind.Airplane,
            CampaignKind.Radio
        ]
        const upTo = kinds.slice(0, kinds.indexOf(definition.marketing.highest) + 1)
        facts.push(
            `Starts a campaign: ${upTo.map((kind) => CAMPAIGN_KIND_NAMES[kind].toLowerCase()).join(', ')}.`
        )
        facts.push(
            `It runs up to ${plural(definition.marketing.maxDuration, 'turn')}${
                definition.marketing.range !== undefined
                    ? `, within ${plural(definition.marketing.range, 'tile border')} of one of your restaurants by road`
                    : ', anywhere on the map'
            }. The marketeer is busy until it ends.`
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
                : 'Places a new restaurant anywhere, open at once, or moves one of yours.'
        )
        facts.push(
            'While this card is at work your restaurants are drive-ins: every corner is an entrance.'
        )
    }
    switch (card) {
        case EmployeeType.Waitress:
            facts.push('Earns $3 at dinnertime, and wins ties for a house.')
            break
        case EmployeeType.NewBusinessDeveloper:
            facts.push(
                'Builds a new house with a garden, or plants a garden at a house without one.'
            )
            break
        case EmployeeType.Cfo:
            facts.push('Adds half again to everything you earn at dinnertime.')
            break
    }
    facts.push(
        definition.entry
            ? 'Draws no salary.'
            : salaryWaived(card, payer)
              ? `Draws no salary from you: your first billboard pays your marketeers. Other chains pay $${SALARY}.`
              : `Draws a salary of $${SALARY}.`
    )
    if (definition.limited) facts.push('A company holds only one.')
    return facts
}

export function cardMarks(card: CardId, payer?: Payer): { limited: boolean; salaried: boolean } {
    if (card === CEO) return { limited: false, salaried: false }
    const definition = employeeDefinition(card)
    return {
        limited: definition.limited,
        salaried: !definition.entry && !salaryWaived(card, payer)
    }
}

export function cardHint(card: EmployeeType): string {
    const definition = employeeDefinition(card)
    if (definition.slots !== undefined) return `${definition.slots} slots`
    if (definition.hires !== undefined) return `Hires ${definition.hires}`
    if (definition.trainings !== undefined) return `Trains ${definition.trainings}`
    if (definition.produces) {
        const [good, other] = definition.produces.goods.map((made) => GOOD_NAMES[made])
        return other
            ? `${definition.produces.amount} ${good}\nor ${other}`
            : plural(definition.produces.amount, good)
    }
    const route = routeBuyer(definition.buys)
    if (route) {
        return `${route.byAir ? 'Flies' : 'Drives'} ${route.range}\n${route.perSource} per stop`
    }
    if (definition.buys && 'anyDrink' in definition.buys) {
        return `${plural(definition.buys.anyDrink, 'drink')},\nany kind`
    }
    if (definition.marketing) {
        const kind = CAMPAIGN_KIND_NAMES[definition.marketing.highest]
        return definition.marketing.highest === CampaignKind.Billboard
            ? kind
            : `Up to\n${kind.toLowerCase()}`
    }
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

export function newHiresNote(group: StaffGroup, hired: readonly string[]): string | undefined {
    const fresh = group.employees.filter((employee) => hired.includes(employee.id)).length
    if (fresh === 0) return undefined
    return group.employees.length === 1 ? 'New' : `${fresh} new`
}

export function campaignNote(tile: number, turns: number | undefined): string {
    const runs = turns === undefined ? 'for good' : `${turns} ${turns === 1 ? 'turn' : 'turns'}`
    return `No. ${tile}\n${runs}`
}

export function money(amount: number): string {
    return amount < 0 ? `−$${-amount}` : `$${amount}`
}

export type Span = { low: number; high: number }

export function spanText(span: Span): string {
    return span.low === span.high ? String(span.low) : `${span.low}–${span.high}`
}

export function priceText(price: PriceRange): string {
    return price.low === price.high ? money(price.low) : `${money(price.low)}–${money(price.high)}`
}
