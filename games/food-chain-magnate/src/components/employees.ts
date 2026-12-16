import { assertExists } from '@tabletop/common'
import { CampaignKind } from './campaigns.js'
import { Good } from './goods.js'

export enum EmployeeType {
    ManagementTrainee = 'management-trainee',
    JuniorVicePresident = 'junior-vice-president',
    VicePresident = 'vice-president',
    SeniorVicePresident = 'senior-vice-president',
    ExecutiveVicePresident = 'executive-vice-president',
    RecruitingGirl = 'recruiting-girl',
    RecruitingManager = 'recruiting-manager',
    HrDirector = 'hr-director',
    Trainer = 'trainer',
    Coach = 'coach',
    Guru = 'guru',
    Waitress = 'waitress',
    NewBusinessDeveloper = 'new-business-developer',
    LocalManager = 'local-manager',
    RegionalManager = 'regional-manager',
    Cfo = 'cfo',
    PricingManager = 'pricing-manager',
    LuxuriesManager = 'luxuries-manager',
    DiscountManager = 'discount-manager',
    ErrandBoy = 'errand-boy',
    CartOperator = 'cart-operator',
    TruckDriver = 'truck-driver',
    ZeppelinPilot = 'zeppelin-pilot',
    MarketingTrainee = 'marketing-trainee',
    CampaignManager = 'campaign-manager',
    BrandManager = 'brand-manager',
    BrandDirector = 'brand-director',
    KitchenTrainee = 'kitchen-trainee',
    BurgerCook = 'burger-cook',
    BurgerChef = 'burger-chef',
    PizzaCook = 'pizza-cook',
    PizzaChef = 'pizza-chef'
}

export enum Department {
    Management = 'management',
    Staffing = 'staffing',
    Service = 'service',
    Expansion = 'expansion',
    Pricing = 'pricing',
    Buying = 'buying',
    Marketing = 'marketing',
    Kitchen = 'kitchen'
}

export type Marketing = {
    highest: CampaignKind
    maxDuration: number
    // Tile borders the marketeer may cross by road; none when the whole map is in reach.
    range?: number
}

export type Buying = { anyDrink: number } | { perSource: number; range: number; byAir: boolean }

export type RestaurantWork = {
    // Tile borders a new restaurant may lie from an existing one; none when anywhere will do.
    range?: number
    opensAtOnce: boolean
    mayMove: boolean
}

export type EmployeeDefinition = {
    type: EmployeeType
    name: string
    department: Department
    copies: number
    // Entry-level cards are the ones a recruiter may hire, and the only ones without a salary.
    entry: boolean
    // A top position: a company may hold one, and the stock shrinks with the player count.
    limited: boolean
    trainsTo: readonly EmployeeType[]
    slots?: number
    hires?: number
    trainings?: number
    marketing?: Marketing
    produces?: { amount: number; goods: readonly Good[] }
    buys?: Buying
    priceChange?: number
    restaurants?: RestaurantWork
}

type Extra = Omit<
    EmployeeDefinition,
    'type' | 'name' | 'department' | 'copies' | 'entry' | 'limited' | 'trainsTo'
>

function card(
    type: EmployeeType,
    name: string,
    department: Department,
    copies: number,
    trainsTo: readonly EmployeeType[],
    extra: Extra = {}
): EmployeeDefinition {
    return {
        type,
        name,
        department,
        copies,
        entry: false,
        limited: copies === 3,
        trainsTo,
        ...extra
    }
}

function entry(
    type: EmployeeType,
    name: string,
    department: Department,
    copies: number,
    trainsTo: readonly EmployeeType[],
    extra: Extra = {}
): EmployeeDefinition {
    return { ...card(type, name, department, copies, trainsTo, extra), entry: true }
}

const T = EmployeeType

export const EMPLOYEES: readonly EmployeeDefinition[] = [
    entry(
        T.ManagementTrainee,
        'Management Trainee',
        Department.Management,
        18,
        [T.JuniorVicePresident, T.LuxuriesManager, T.NewBusinessDeveloper],
        { slots: 2 }
    ),
    card(
        T.JuniorVicePresident,
        'Junior Vice President',
        Department.Management,
        12,
        [T.VicePresident, T.Coach, T.RecruitingManager, T.DiscountManager, T.LocalManager],
        { slots: 3 }
    ),
    card(
        T.VicePresident,
        'Vice President',
        Department.Management,
        6,
        [T.SeniorVicePresident, T.Guru, T.RegionalManager],
        { slots: 4 }
    ),
    card(
        T.SeniorVicePresident,
        'Senior Vice President',
        Department.Management,
        6,
        [T.ExecutiveVicePresident, T.Cfo, T.HrDirector],
        { slots: 5 }
    ),
    card(T.ExecutiveVicePresident, 'Executive Vice President', Department.Management, 3, [], {
        slots: 10
    }),
    entry(T.RecruitingGirl, 'Recruiting Girl', Department.Staffing, 12, [], { hires: 1 }),
    card(T.RecruitingManager, 'Recruiting Manager', Department.Staffing, 6, [], { hires: 2 }),
    card(T.HrDirector, 'HR Director', Department.Staffing, 3, [], { hires: 4 }),
    entry(T.Trainer, 'Trainer', Department.Staffing, 12, [], { trainings: 1 }),
    card(T.Coach, 'Coach', Department.Staffing, 6, [], { trainings: 2 }),
    card(T.Guru, 'Guru', Department.Staffing, 3, [], { trainings: 3 }),
    entry(T.Waitress, 'Waitress', Department.Service, 12, []),
    card(T.NewBusinessDeveloper, 'New Business Developer', Department.Service, 6, []),
    card(T.LocalManager, 'Local Manager', Department.Expansion, 6, [], {
        restaurants: { range: 3, opensAtOnce: false, mayMove: false }
    }),
    card(T.RegionalManager, 'Regional Manager', Department.Expansion, 3, [], {
        restaurants: { opensAtOnce: true, mayMove: true }
    }),
    card(T.Cfo, 'CFO', Department.Service, 3, []),
    entry(T.PricingManager, 'Pricing Manager', Department.Pricing, 12, [], { priceChange: -1 }),
    card(T.LuxuriesManager, 'Luxuries Manager', Department.Pricing, 3, [], { priceChange: 10 }),
    card(T.DiscountManager, 'Discount Manager', Department.Pricing, 6, [], { priceChange: -3 }),
    entry(T.ErrandBoy, 'Errand Boy', Department.Buying, 12, [T.CartOperator], {
        buys: { anyDrink: 1 }
    }),
    card(T.CartOperator, 'Cart Operator', Department.Buying, 6, [T.TruckDriver], {
        buys: { perSource: 2, range: 2, byAir: false }
    }),
    card(T.TruckDriver, 'Truck Driver', Department.Buying, 6, [T.ZeppelinPilot], {
        buys: { perSource: 3, range: 3, byAir: false }
    }),
    card(T.ZeppelinPilot, 'Zeppelin Pilot', Department.Buying, 3, [], {
        buys: { perSource: 2, range: 4, byAir: true }
    }),
    entry(T.MarketingTrainee, 'Marketing Trainee', Department.Marketing, 12, [T.CampaignManager], {
        marketing: { highest: CampaignKind.Billboard, maxDuration: 2, range: 2 }
    }),
    card(T.CampaignManager, 'Campaign Manager', Department.Marketing, 6, [T.BrandManager], {
        marketing: { highest: CampaignKind.Mailbox, maxDuration: 3, range: 3 }
    }),
    card(T.BrandManager, 'Brand Manager', Department.Marketing, 6, [T.BrandDirector], {
        marketing: { highest: CampaignKind.Airplane, maxDuration: 4 }
    }),
    card(T.BrandDirector, 'Brand Director', Department.Marketing, 3, [], {
        marketing: { highest: CampaignKind.Radio, maxDuration: 5 }
    }),
    entry(
        T.KitchenTrainee,
        'Kitchen Trainee',
        Department.Kitchen,
        12,
        [T.BurgerCook, T.PizzaCook],
        {
            produces: { amount: 1, goods: [Good.Burger, Good.Pizza] }
        }
    ),
    card(T.BurgerCook, 'Burger Cook', Department.Kitchen, 6, [T.BurgerChef], {
        produces: { amount: 3, goods: [Good.Burger] }
    }),
    card(T.BurgerChef, 'Burger Chef', Department.Kitchen, 3, [], {
        produces: { amount: 8, goods: [Good.Burger] }
    }),
    card(T.PizzaCook, 'Pizza Cook', Department.Kitchen, 6, [T.PizzaChef], {
        produces: { amount: 3, goods: [Good.Pizza] }
    }),
    card(T.PizzaChef, 'Pizza Chef', Department.Kitchen, 3, [], {
        produces: { amount: 8, goods: [Good.Pizza] }
    })
]

export const EMPLOYEE_TYPES: readonly EmployeeType[] = EMPLOYEES.map((employee) => employee.type)

const BY_TYPE = new Map(EMPLOYEES.map((employee) => [employee.type, employee]))

export function employeeDefinition(type: EmployeeType): EmployeeDefinition {
    const definition = BY_TYPE.get(type)
    assertExists(definition, `No employee card ${type}`)
    return definition
}

export function isManager(type: EmployeeType): boolean {
    return employeeDefinition(type).slots !== undefined
}

export function isSalaried(type: EmployeeType): boolean {
    return !employeeDefinition(type).entry
}

export function isMarketeer(type: EmployeeType): boolean {
    return employeeDefinition(type).marketing !== undefined
}

export function careerPaths(type: EmployeeType): { to: EmployeeType; path: EmployeeType[] }[] {
    const paths: { to: EmployeeType; path: EmployeeType[] }[] = []
    const visit = (from: EmployeeType, path: EmployeeType[]) => {
        for (const next of employeeDefinition(from).trainsTo) {
            const extended = [...path, next]
            paths.push({ to: next, path: extended })
            visit(next, extended)
        }
    }
    visit(type, [])
    return paths
}
