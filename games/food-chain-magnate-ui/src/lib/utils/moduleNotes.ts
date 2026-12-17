import {
    FoodChainGameConfigOptions,
    Module,
    Scenario,
    scenarioName
} from '@tabletop/food-chain-magnate'

export type ModuleNote = { module: Module; name: string; rules: string[] }
export type ScenarioNote = { name: string; rules: string[] }

const RULES: Record<Module, string[]> = {
    [Module.NewDistricts]: [
        'A campaign adds two of its item to an apartment building’s demand, with no limit. An apartment building never gets a garden.',
        'It eats in number order: π after house 3, 9¾ after house 9.'
    ],
    [Module.Lobbyists]: [
        'A lobbyist lays one road or one park within reach of your restaurants.',
        'A new road opens after dinner. Tonight, driving past its construction counts as one more tile border.',
        'A house beside a park pays double, or triple if it also has a garden.',
        'The first chain to use a lobbyist adds a map tile to the town.'
    ],
    [Module.NewMilestones]: [
        'Another set of milestones is in play: the Milestones tab shows them.',
        'The “First marketeer used”, “First trainer used” and “First recruiting girl used” milestones leave the game at the end of turn 2 if nobody has reached them.',
        'Anything a milestone lets you place must be placed right away or not at all, except pizza radios.'
    ],
    [Module.HardChoices]: [
        'The “First to train someone”, “First burger marketed”, “First pizza marketed” and “First drink marketed” milestones leave the game at the end of turn 2 if nobody has reached them; “First to hire 3 people in 1 turn” leaves at the end of turn 3.'
    ],
    [Module.Coffee]: [
        'Training someone into a barista opens a coffee shop within 2 tile borders by road of your restaurants and coffee shops; into a lead barista, one anywhere in town. Only one coffee shop per map tile.',
        'On the way to dinner a house buys one coffee at every restaurant and coffee shop with coffee that it passes, at that chain’s price. Gardens and parks multiply it.',
        'Coffee left over is poured out at clean-up.'
    ],
    [Module.Kimchi]: [
        'A kimchi master at work makes one kimchi at clean-up, after unsold food and drink are thrown away.',
        'A chain with kimchi adds one kimchi to every order it serves, and houses prefer that chain whatever the price.',
        'A freezer with kimchi in it cannot keep anything else.'
    ],
    [Module.Sushi]: [
        'A house with a garden prefers sushi to what it asked for: one sushi for each item.',
        'Sushi earns no milestone bonus and reaches no “first sold” milestone.'
    ],
    [Module.Noodles]: [
        'If no chain can serve a house what it asked for, it takes noodles instead, one for each item.',
        'Noodles earn no milestone bonus and reach no “first sold” milestone.'
    ],
    [Module.Ketchup]: [
        'When another chain sells to a house your marketeers advertised to, you take the ketchup milestone: from then on every house counts you one step nearer.'
    ],
    [Module.FryChefs]: [
        'A fry chef at work adds $10 for every house you sell to, once per house, even if it only stops for your coffee.'
    ],
    [Module.NightShift]: [
        'With a night shift manager at work, every card without a printed salary works twice: it acts twice, a waitress counts twice, a pricing manager cuts the price twice.'
    ],
    [Module.MassMarketeers]: [
        'Each mass marketeer at work, whoever employs them, makes every campaign run once more that turn.'
    ],
    [Module.RuralMarketeers]: [
        'A giant billboard stands in the rural area for good and adds two of its item to the rural area’s demand every turn.',
        'The rural area eats after every house. It is reached by an offramp, which the first chain to use a rural marketeer builds.'
    ],
    [Module.GourmetCritics]: [
        'A gourmet guide advertises to every house with a garden, wherever it stands. Apartment buildings are left out.'
    ],
    [Module.MovieStars]: [
        'A waitress can be trained into a movie star; a chain holds only one.',
        'The chain with the best star chooses first in the order of business and wins the ties waitresses would decide: B before C before D.'
    ],
    [Module.ReservePrices]: [
        'The bank reserve cards show a price instead of money. When the bank first breaks it gains $200 for each chain.',
        'From the next dinnertime on, food and drink cost the price shown on the most cards. If prices tie, $20 wins, then $5.'
    ]
}

function nameOf(module: Module): string {
    return FoodChainGameConfigOptions.find((option) => option.id === module)?.name ?? module
}

export function moduleNotes(modules: readonly Module[]): ModuleNote[] {
    return modules.map((module) => ({ module, name: nameOf(module), rules: RULES[module] }))
}

// What a scenario changes beyond its modules.
const SCENARIO_RULES: Partial<Record<Scenario, string[]>> = {
    [Scenario.KoreanCity]: ['The starting map includes at least one apartment building.'],
    [Scenario.UpmarketArea]: [
        'The starting map includes the two-park tile.',
        'A house beside a park pays double, or triple if it also has a garden.'
    ]
}

export function scenarioNote(scenario: Scenario): ScenarioNote | undefined {
    const rules = SCENARIO_RULES[scenario]
    return rules === undefined ? undefined : { name: scenarioName(scenario), rules }
}
