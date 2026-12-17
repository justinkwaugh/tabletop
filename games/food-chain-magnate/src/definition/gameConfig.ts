import * as Type from 'typebox'
import {
    ConfigOptionType,
    assertExists,
    type BooleanConfigOption,
    type GameConfig,
    type GameConfigOptions,
    type ListConfigOption
} from '@tabletop/common'
import { Module } from '../components/modules.js'

export enum GameLength {
    Full = 'full',
    Introductory = 'introductory',
    IntroductoryWithMilestones = 'introductoryMilestones'
}

// Not offered when a game is created: put it back in FoodChainGameConfigOptions to offer the
// introductory games again, which the rest of the title still plays.
export const lengthOption: ListConfigOption = {
    id: 'game',
    type: ConfigOptionType.List,
    name: 'Game',
    description:
        'The introductory games are the shorter ones the rulebook advises for a first play.',
    default: GameLength.Full,
    options: [
        {
            name: 'Food Chain Magnate',
            value: GameLength.Full,
            description: 'Milestones, salaries and a bank that breaks twice.'
        },
        {
            name: 'Introductory',
            value: GameLength.Introductory,
            description: 'No milestones, no salaries, and the game ends when the bank first breaks.'
        },
        {
            name: 'Introductory with milestones',
            value: GameLength.IntroductoryWithMilestones,
            description: 'The introductory game with the milestone cards added.'
        }
    ]
}

type ModuleOption = { module: Module; name: string; description: string }

const MODULE_OPTIONS: readonly ModuleOption[] = [
    {
        module: Module.NewMilestones,
        name: 'New milestones',
        description: 'A different set of milestones takes the place of the usual ones.'
    },
    {
        module: Module.HardChoices,
        name: 'Hard choices',
        description:
            'The usual milestones, but the early ones leave the game if nobody has reached them by the end of turn 2 or 3.'
    },
    {
        module: Module.Coffee,
        name: 'Coffee',
        description:
            'Baristas make coffee, and houses buy a cup at every coffee shop they pass on the way to dinner.'
    },
    {
        module: Module.NewDistricts,
        name: 'New districts',
        description:
            'More map tiles: apartment buildings, a house with a garden, two houses on a tile and three lemonade stands.'
    },
    {
        module: Module.Lobbyists,
        name: 'Lobbyists',
        description: 'Lobbyists lay new roads and parks; houses beside a park pay more.'
    },
    {
        module: Module.Kimchi,
        name: 'Kimchi',
        description:
            'A kimchi master makes one kimchi a turn; houses prefer a chain that serves kimchi with their order.'
    },
    {
        module: Module.Sushi,
        name: 'Sushi',
        description: 'Houses with a garden would rather have sushi than what was advertised.'
    },
    {
        module: Module.Noodles,
        name: 'Noodles',
        description: 'A house nobody can serve settles for noodles.'
    },
    {
        module: Module.Ketchup,
        name: 'Ketchup',
        description:
            'When another chain sells what you advertised, houses count you one step nearer from then on.'
    },
    {
        module: Module.FryChefs,
        name: 'Fry chefs',
        description: 'A fry chef adds $10 to every house you sell to.'
    },
    {
        module: Module.NightShift,
        name: 'Night shift managers',
        description: 'With a night shift manager, every card with no printed salary works twice.'
    },
    {
        module: Module.MassMarketeers,
        name: 'Mass marketeers',
        description: 'Each mass marketeer at work makes every campaign run once more that turn.'
    },
    {
        module: Module.RuralMarketeers,
        name: 'Rural marketeers',
        description:
            'Giant billboards stir up demand in the rural area, which eats last and is reached by a highway.'
    },
    {
        module: Module.GourmetCritics,
        name: 'Gourmet food critics',
        description: 'A gourmet guide advertises to every house with a garden.'
    },
    {
        module: Module.MovieStars,
        name: 'Movie stars',
        description:
            'A waitress may become a movie star, who chooses first in the order of business and wins ties.'
    },
    {
        module: Module.ReservePrices,
        name: 'Reserve prices',
        description:
            'The bank reserve cards set the base price of food and drink, instead of the number of CEO slots.'
    }
]

export const MODULES: readonly Module[] = MODULE_OPTIONS.map((option) => option.module)

export enum Scenario {
    Base = 'base',
    Custom = 'custom',
    NewMilestones = 'newMilestones',
    FirstCoffee = 'firstCoffee',
    KoreanCity = 'koreanCity',
    Nightlife = 'nightlife',
    Sustenance = 'sustenance',
    UpmarketArea = 'upmarketArea',
    CityBuilder = 'cityBuilder',
    AsianFusion = 'asianFusion',
    FirstMover = 'firstMover',
    Overtime = 'overtime',
    HenriLoMenu = 'henriLoMenu'
}

type ScenarioPlan = {
    scenario: Scenario
    name: string
    description: string
    modules: readonly Module[]
    // Modules the scenario is played with or without.
    optional?: readonly Module[]
}

// The base game, then the sets of modules the expansion's rulebook suggests, in its order.
const SCENARIO_PLANS: readonly ScenarioPlan[] = [
    {
        scenario: Scenario.Base,
        name: 'Base game',
        description: 'Food Chain Magnate with none of the expansion’s modules.',
        modules: []
    },
    {
        scenario: Scenario.NewMilestones,
        name: 'New milestones',
        description: 'Only the new milestones: the suggested first game with the expansion.',
        modules: [Module.NewMilestones]
    },
    {
        scenario: Scenario.FirstCoffee,
        name: 'Your first cup of coffee',
        description:
            'Coffee alone, the suggested second game. Turn on New milestones as well if you like.',
        modules: [Module.Coffee],
        optional: [Module.NewMilestones]
    },
    {
        scenario: Scenario.KoreanCity,
        name: 'Korean city',
        description:
            'New districts and Kimchi, with at least one apartment building in the starting map.',
        modules: [Module.NewDistricts, Module.Kimchi]
    },
    {
        scenario: Scenario.Nightlife,
        name: 'Nightlife',
        description: 'New milestones and Night shift managers.',
        modules: [Module.NewMilestones, Module.NightShift]
    },
    {
        scenario: Scenario.Sustenance,
        name: 'Sustenance',
        description: 'Coffee and Fry chefs.',
        modules: [Module.Coffee, Module.FryChefs]
    },
    {
        scenario: Scenario.UpmarketArea,
        name: 'Upmarket area',
        description:
            'New milestones, Gourmet food critics and Sushi, with the two-park tile in the starting map.',
        modules: [Module.NewMilestones, Module.GourmetCritics, Module.Sushi]
    },
    {
        scenario: Scenario.CityBuilder,
        name: 'City builder',
        description: 'Lobbyists, New districts and Rural marketeers.',
        modules: [Module.Lobbyists, Module.NewDistricts, Module.RuralMarketeers]
    },
    {
        scenario: Scenario.AsianFusion,
        name: 'Asian fusion',
        description: 'Sushi, Kimchi, Noodles and Ketchup.',
        modules: [Module.Sushi, Module.Kimchi, Module.Noodles, Module.Ketchup]
    },
    {
        scenario: Scenario.FirstMover,
        name: 'First mover',
        description: 'Hard choices, Ketchup, Movie stars, Lobbyists and Reserve prices.',
        modules: [
            Module.HardChoices,
            Module.Ketchup,
            Module.MovieStars,
            Module.Lobbyists,
            Module.ReservePrices
        ]
    },
    {
        scenario: Scenario.Overtime,
        name: 'Overtime',
        description:
            'Night shift managers, Mass marketeers, Rural marketeers, New districts, Noodles and Reserve prices.',
        modules: [
            Module.NightShift,
            Module.MassMarketeers,
            Module.RuralMarketeers,
            Module.NewDistricts,
            Module.Noodles,
            Module.ReservePrices
        ]
    },
    {
        scenario: Scenario.HenriLoMenu,
        name: 'Henri Lo menu',
        description: 'Every module but Hard choices.',
        modules: MODULES.filter((module) => module !== Module.HardChoices)
    }
]

export const SCENARIO_OPTION_ID = 'scenario'

const scenarioOption: ListConfigOption = {
    id: SCENARIO_OPTION_ID,
    type: ConfigOptionType.List,
    name: 'Scenario',
    description:
        'The base game, one of the sets of modules the expansion suggests, or a set of your own.',
    default: Scenario.Base,
    options: [
        ...SCENARIO_PLANS.map((plan) => ({
            name: plan.name,
            value: plan.scenario,
            description: plan.description
        })),
        {
            name: 'Your own choice',
            value: Scenario.Custom,
            description: 'The modules switched on below.'
        }
    ]
}

const moduleOptions: BooleanConfigOption[] = MODULE_OPTIONS.map((option) => ({
    id: option.module,
    type: ConfigOptionType.Boolean,
    name: option.name,
    description: option.description,
    default: false
}))

export type FoodChainGameConfig = Type.Static<typeof FoodChainGameConfig>
export const FoodChainGameConfig = Type.Object({
    game: Type.Optional(Type.Enum(GameLength)),
    scenario: Type.Optional(Type.Enum(Scenario)),
    ...Object.fromEntries(MODULES.map((module) => [module, Type.Optional(Type.Boolean())]))
})

export const FoodChainGameConfigOptions: GameConfigOptions = [scenarioOption, ...moduleOptions]

export type Rules = {
    milestones: boolean
    salaries: boolean
    reserve: boolean
    modules: readonly Module[]
    scenario: Scenario
}

export function gameLengthOf(config: GameConfig | undefined): GameLength {
    const chosen = config?.game ?? GameLength.Full
    const length = Object.values(GameLength).find((candidate) => candidate === chosen)
    assertExists(length, `No game length ${chosen}`)
    return length
}

// The modules are for the full game, and the two milestone sets cannot both be in play: the new
// milestones win over hard choices, which is played with the usual set.
export function moduleProblem(config: GameConfig | undefined, module: Module): string | undefined {
    if (gameLengthOf(config) !== GameLength.Full) return 'Modules can be used only in the full game'
    if (module === Module.HardChoices && config?.[Module.NewMilestones] === true) {
        return 'Hard choices cannot be combined with New milestones'
    }
    return undefined
}

export function modulesOf(config: GameConfig | undefined): Module[] {
    return MODULES.filter(
        (module) => config?.[module] === true && moduleProblem(config, module) === undefined
    )
}

function fits(config: GameConfig | undefined, plan: ScenarioPlan): boolean {
    const chosen = modulesOf(config)
    const allowed = [...plan.modules, ...(plan.optional ?? [])]
    return (
        plan.modules.every((module) => chosen.includes(module)) &&
        chosen.every((module) => allowed.includes(module))
    )
}

// The scenario a game is played as: the one chosen, for as long as its modules are the ones in
// play. With no module in play it is the base game, whatever was chosen.
export function scenarioOf(config: GameConfig | undefined): Scenario {
    const plan = SCENARIO_PLANS.find((candidate) => candidate.scenario === config?.scenario)
    if (plan !== undefined && fits(config, plan)) return plan.scenario
    return modulesOf(config).length === 0 ? Scenario.Base : Scenario.Custom
}

// Choosing a scenario sets every module switch, and a switch changed by hand leaves the scenario
// once the modules are no longer its own. New milestones turn hard choices off.
export function chooseOption(
    config: GameConfig,
    update: { id: string; value: GameConfig[string] }
) {
    config[update.id] = update.value
    if (update.id === SCENARIO_OPTION_ID) {
        const plan = SCENARIO_PLANS.find((candidate) => candidate.scenario === update.value)
        if (plan === undefined) return
        for (const module of MODULES) config[module] = plan.modules.includes(module)
        return
    }
    if (update.id === Module.NewMilestones && update.value === true) {
        config[Module.HardChoices] = false
    }
    config[SCENARIO_OPTION_ID] = scenarioOf(config)
}

export function scenarioName(scenario: Scenario): string {
    const choice = scenarioOption.options.find((candidate) => candidate.value === scenario)
    assertExists(choice, `No scenario ${scenario}`)
    return choice.name
}

export function rulesOf(config: GameConfig | undefined): Rules {
    const length = gameLengthOf(config)
    return {
        milestones: length !== GameLength.Introductory,
        salaries: length === GameLength.Full,
        reserve: length === GameLength.Full,
        modules: modulesOf(config),
        scenario: scenarioOf(config)
    }
}

export function uses(rules: Rules, module: Module): boolean {
    return rules.modules.includes(module)
}
