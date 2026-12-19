import { assertExists } from '@tabletop/common'
import { CampaignKind, kindsUpTo } from './campaigns.js'
import { Good } from './goods.js'
import { Module } from './modules.js'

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
    PizzaChef = 'pizza-chef',
    BaristaTrainee = 'barista-trainee',
    Barista = 'barista',
    LeadBarista = 'lead-barista',
    KimchiMaster = 'kimchi-master',
    SushiCook = 'sushi-cook',
    SushiChef = 'sushi-chef',
    NoodleCook = 'noodle-cook',
    NoodleChef = 'noodle-chef',
    FryChef = 'fry-chef',
    NightShiftManager = 'night-shift-manager',
    MassMarketeer = 'mass-marketeer',
    RuralMarketeer = 'rural-marketeer',
    GourmetFoodCritic = 'gourmet-food-critic',
    Lobbyist = 'lobbyist',
    BMovieStar = 'b-movie-star',
    CMovieStar = 'c-movie-star',
    DMovieStar = 'd-movie-star'
}

// One department for each color the cards are printed in.
export enum Department {
    Management = 'management',
    Staffing = 'staffing',
    Service = 'service',
    Expansion = 'expansion',
    Pricing = 'pricing',
    Buying = 'buying',
    Marketing = 'marketing',
    Kitchen = 'kitchen',
    Coffee = 'coffee'
}

export type Marketing = {
    // The kinds of campaign the marketeer may place, the most senior last.
    kinds: readonly CampaignKind[]
    // Turns a campaign may run at most; none for a marketeer whose campaigns never end.
    maxDuration?: number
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
    // The cards a recruiter may hire.
    entry: boolean
    salaried: boolean
    // A top position: a company may hold one, and the stock shrinks with the player count.
    limited: boolean
    // The only card of its kind in the box.
    unique?: boolean
    // The module of The Ketchup Mechanism that brings the card, for one not in the base game.
    module?: Module
    // Every card this one can be trained to; the ones not in play are no option.
    trainsTo: readonly EmployeeType[]
    slots?: number
    hires?: number
    trainings?: number
    marketing?: Marketing
    produces?: { amount: number; goods: readonly Good[] }
    buys?: Buying
    priceChange?: number
    restaurants?: RestaurantWork
    // Tile borders by road within which the card may have a road or a park laid out.
    lobbying?: { range: number }
    // Dollars added for every house the chain sells to.
    houseBonus?: number
    // What the card makes at the end of clean-up, after everything unsold is thrown away.
    preserves?: { amount: number; good: Good }
    // Everyone at work who draws no salary works a second time.
    nightShift?: boolean
    // Times more that every campaign on the map runs in the marketing phase.
    campaignRuns?: number
    // Training someone into the card lets the chain open a coffee shop: within reach of the
    // chain, or anywhere.
    opensCoffeeShop?: { ranged: boolean }
    // A movie star's billing, 1 for the B-movie star: the lower number goes first.
    billing?: number
    // The fewest players for the card to be in the game.
    fromPlayers?: number
}

type Extra = Omit<
    EmployeeDefinition,
    'type' | 'name' | 'department' | 'copies' | 'entry' | 'salaried' | 'limited' | 'trainsTo'
>

const LIMITED_COPIES_IN_BOX = 3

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
        salaried: true,
        limited: copies === LIMITED_COPIES_IN_BOX,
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
    return {
        ...card(type, name, department, copies, trainsTo, extra),
        entry: true,
        salaried: false
    }
}

// Hired like an entry-level card, but on a salary.
function specialist(
    type: EmployeeType,
    name: string,
    department: Department,
    copies: number,
    extra: Extra = {}
): EmployeeDefinition {
    return { ...card(type, name, department, copies, [], extra), entry: true }
}

const T = EmployeeType

// One star in the game with up to three players, two with four and all three with more (the
// designer on the forum, 2022).
function star(
    type: EmployeeType,
    name: string,
    billing: number,
    fromPlayers: number
): EmployeeDefinition {
    return {
        ...card(type, name, Department.Service, 1, [], {
            module: Module.MovieStars,
            billing,
            fromPlayers
        }),
        limited: true,
        unique: true
    }
}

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
    entry(T.Waitress, 'Waitress', Department.Service, 12, [
        T.BMovieStar,
        T.CMovieStar,
        T.DMovieStar
    ]),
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
    entry(
        T.MarketingTrainee,
        'Marketing Trainee',
        Department.Marketing,
        12,
        [T.CampaignManager, T.MassMarketeer, T.RuralMarketeer, T.GourmetFoodCritic],
        {
            marketing: { kinds: kindsUpTo(CampaignKind.Billboard), maxDuration: 2, range: 2 }
        }
    ),
    card(T.CampaignManager, 'Campaign Manager', Department.Marketing, 6, [T.BrandManager], {
        marketing: { kinds: kindsUpTo(CampaignKind.Mailbox), maxDuration: 3, range: 3 }
    }),
    card(T.BrandManager, 'Brand Manager', Department.Marketing, 6, [T.BrandDirector], {
        marketing: { kinds: kindsUpTo(CampaignKind.Airplane), maxDuration: 4 }
    }),
    card(T.BrandDirector, 'Brand Director', Department.Marketing, 3, [], {
        marketing: { kinds: kindsUpTo(CampaignKind.Radio), maxDuration: 5 }
    }),
    entry(
        T.KitchenTrainee,
        'Kitchen Trainee',
        Department.Kitchen,
        12,
        [T.BurgerCook, T.PizzaCook, T.SushiCook, T.NoodleCook],
        {
            produces: { amount: 1, goods: [Good.Burger, Good.Pizza] }
        }
    ),
    card(T.BurgerCook, 'Burger Cook', Department.Kitchen, 6, [T.BurgerChef, T.FryChef], {
        produces: { amount: 3, goods: [Good.Burger] }
    }),
    card(T.BurgerChef, 'Burger Chef', Department.Kitchen, 3, [], {
        produces: { amount: 8, goods: [Good.Burger] }
    }),
    card(T.PizzaCook, 'Pizza Cook', Department.Kitchen, 6, [T.PizzaChef, T.FryChef], {
        produces: { amount: 3, goods: [Good.Pizza] }
    }),
    card(T.PizzaChef, 'Pizza Chef', Department.Kitchen, 3, [], {
        produces: { amount: 8, goods: [Good.Pizza] }
    }),
    entry(T.BaristaTrainee, 'Barista Trainee', Department.Coffee, 12, [T.Barista], {
        module: Module.Coffee,
        produces: { amount: 1, goods: [Good.Coffee] }
    }),
    card(T.Barista, 'Barista', Department.Coffee, 6, [T.LeadBarista], {
        module: Module.Coffee,
        opensCoffeeShop: { ranged: true },
        produces: { amount: 2, goods: [Good.Coffee] }
    }),
    card(T.LeadBarista, 'Lead Barista', Department.Coffee, 3, [], {
        module: Module.Coffee,
        opensCoffeeShop: { ranged: false },
        produces: { amount: 5, goods: [Good.Coffee] }
    }),
    specialist(T.KimchiMaster, 'Kimchi Master', Department.Kitchen, 3, {
        module: Module.Kimchi,
        preserves: { amount: 1, good: Good.Kimchi }
    }),
    card(T.SushiCook, 'Sushi Cook', Department.Kitchen, 6, [T.SushiChef, T.FryChef], {
        module: Module.Sushi,
        produces: { amount: 2, goods: [Good.Sushi] }
    }),
    card(T.SushiChef, 'Sushi Chef', Department.Kitchen, 3, [], {
        module: Module.Sushi,
        produces: { amount: 5, goods: [Good.Sushi] }
    }),
    card(T.NoodleCook, 'Noodle Cook', Department.Kitchen, 6, [T.NoodleChef, T.FryChef], {
        module: Module.Noodles,
        produces: { amount: 6, goods: [Good.Noodles] }
    }),
    card(T.NoodleChef, 'Noodle Chef', Department.Kitchen, 3, [], {
        module: Module.Noodles,
        produces: { amount: 16, goods: [Good.Noodles] }
    }),
    card(T.FryChef, 'Fry Chef', Department.Kitchen, 6, [], {
        module: Module.FryChefs,
        houseBonus: 10
    }),
    specialist(T.NightShiftManager, 'Night Shift Manager', Department.Management, 3, {
        module: Module.NightShift,
        slots: 0,
        nightShift: true
    }),
    card(T.MassMarketeer, 'Mass Marketeer', Department.Marketing, 6, [], {
        module: Module.MassMarketeers,
        campaignRuns: 1
    }),
    card(T.RuralMarketeer, 'Rural Marketeer', Department.Marketing, 6, [], {
        module: Module.RuralMarketeers,
        marketing: { kinds: [CampaignKind.GiantBillboard] }
    }),
    card(T.GourmetFoodCritic, 'Gourmet Food Critic', Department.Marketing, 6, [], {
        module: Module.GourmetCritics,
        marketing: { kinds: [CampaignKind.GourmetGuide], maxDuration: 3 }
    }),
    specialist(T.Lobbyist, 'Lobbyist', Department.Service, 6, {
        module: Module.Lobbyists,
        lobbying: { range: 2 }
    }),
    star(T.BMovieStar, 'B-Movie Star', 1, 2),
    star(T.CMovieStar, 'C-Movie Star', 2, 4),
    star(T.DMovieStar, 'D-Movie Star', 3, 5)
]

export const EMPLOYEE_TYPES: readonly EmployeeType[] = EMPLOYEES.map((employee) => employee.type)

const BY_TYPE = new Map(EMPLOYEES.map((employee) => [employee.type, employee]))

export function employeeDefinition(type: EmployeeType): EmployeeDefinition {
    const definition = BY_TYPE.get(type)
    assertExists(definition, `No employee card ${type}`)
    return definition
}

// "an HR Director": the article follows the sound, not the letter.
export function withArticle(name: string): string {
    return /^([aeiou]|hr\b)/i.test(name) ? `an ${name}` : `a ${name}`
}

export function isManager(type: EmployeeType): boolean {
    return employeeDefinition(type).slots !== undefined
}

export function isSalaried(type: EmployeeType): boolean {
    return employeeDefinition(type).salaried
}

// The marketing staff, whether or not the card places campaigns itself.
export function isMarketeer(type: EmployeeType): boolean {
    return employeeDefinition(type).department === Department.Marketing
}

export type InPlay = (type: EmployeeType) => boolean

export function nextCards(type: EmployeeType, inPlay: InPlay): EmployeeType[] {
    return employeeDefinition(type).trainsTo.filter(inPlay)
}

export function careerPaths(
    type: EmployeeType,
    inPlay: InPlay
): { to: EmployeeType; path: EmployeeType[] }[] {
    const paths: { to: EmployeeType; path: EmployeeType[] }[] = []
    const visit = (from: EmployeeType, path: EmployeeType[]) => {
        for (const next of nextCards(from, inPlay)) {
            const extended = [...path, next]
            paths.push({ to: next, path: extended })
            visit(next, extended)
        }
    }
    visit(type, [])
    return paths
}
