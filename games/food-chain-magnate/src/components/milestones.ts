import { assertExists } from '@tabletop/common'
import { Good, isDrink } from './goods.js'
import { Module } from './modules.js'

export enum MilestoneId {
    FirstBillboard = 'first-billboard',
    FirstToTrain = 'first-to-train',
    FirstToHireThree = 'first-to-hire-three',
    FirstBurgerMarketed = 'first-burger-marketed',
    FirstPizzaMarketed = 'first-pizza-marketed',
    FirstDrinkMarketed = 'first-drink-marketed',
    FirstBurgerProduced = 'first-burger-produced',
    FirstPizzaProduced = 'first-pizza-produced',
    FirstToThrowAway = 'first-to-throw-away',
    FirstWaitress = 'first-waitress',
    FirstErrandBoy = 'first-errand-boy',
    FirstCartOperator = 'first-cart-operator',
    FirstToHaveTwenty = 'first-to-have-twenty',
    FirstToHaveHundred = 'first-to-have-hundred',
    FirstAirplane = 'first-airplane',
    FirstRadio = 'first-radio',
    FirstToLowerPrices = 'first-to-lower-prices',
    FirstToPayTwentyInSalaries = 'first-to-pay-twenty-in-salaries',
    FirstMarketeerUsed = 'first-marketeer-used',
    FirstMarketingTraineeUsed = 'first-marketing-trainee-used',
    FirstCampaignManagerUsed = 'first-campaign-manager-used',
    FirstBrandManagerUsed = 'first-brand-manager-used',
    FirstBrandDirectorUsed = 'first-brand-director-used',
    FirstBurgerSold = 'first-burger-sold',
    FirstPizzaSold = 'first-pizza-sold',
    FirstLemonadeSold = 'first-lemonade-sold',
    FirstBeerSold = 'first-beer-sold',
    FirstCokeSold = 'first-coke-sold',
    FirstNewRestaurant = 'first-new-restaurant',
    FirstHouseBuilt = 'first-house-built',
    FirstWaitressUsed = 'first-waitress-used',
    FirstCartOperatorUsed = 'first-cart-operator-used',
    FirstRecruitingGirlUsed = 'first-recruiting-girl-used',
    FirstTrainerUsed = 'first-trainer-used',
    FirstDiscountManagerUsed = 'first-discount-manager-used',
    SomeoneSellsYourDemand = 'someone-sells-your-demand',
    FirstCoffeeSold = 'first-coffee-sold',
    FirstRuralMarketeerUsed = 'first-rural-marketeer-used',
    FirstLobbyistUsed = 'first-lobbyist-used'
}

export enum MilestoneSet {
    Base = 'base',
    New = 'new'
}

export type MilestoneDefinition = {
    id: MilestoneId
    name: string
    // What the milestone gives, in this implementation's own words.
    effect: string
    // The set the card belongs to, or the module that brings it whichever set is played.
    from: MilestoneSet | Module
}

function milestone(
    id: MilestoneId,
    name: string,
    effect: string,
    from: MilestoneSet | Module = MilestoneSet.Base
): MilestoneDefinition {
    return { id, name, effect, from }
}

function fresh(id: MilestoneId, name: string, effect: string): MilestoneDefinition {
    return milestone(id, name, effect, MilestoneSet.New)
}

export const MILESTONES: readonly MilestoneDefinition[] = [
    milestone(
        MilestoneId.FirstBillboard,
        'First billboard placed',
        'Marketeers draw no salary, and every campaign you place stays for good.'
    ),
    milestone(MilestoneId.FirstToTrain, 'First to train someone', '$15 off your salaries.'),
    milestone(
        MilestoneId.FirstToHireThree,
        'First to hire 3 people in 1 turn',
        'Two management trainees join you right away.'
    ),
    milestone(
        MilestoneId.FirstBurgerMarketed,
        'First burger marketed',
        '+$5 for each burger sold.'
    ),
    milestone(MilestoneId.FirstPizzaMarketed, 'First pizza marketed', '+$5 for each pizza sold.'),
    milestone(MilestoneId.FirstDrinkMarketed, 'First drink marketed', '+$5 for each drink sold.'),
    milestone(MilestoneId.FirstBurgerProduced, 'First burger produced', 'A burger cook joins you.'),
    milestone(MilestoneId.FirstPizzaProduced, 'First pizza produced', 'A pizza cook joins you.'),
    milestone(
        MilestoneId.FirstToThrowAway,
        'First to throw away drink/food',
        'A freezer that keeps up to 10 items between turns.'
    ),
    milestone(
        MilestoneId.FirstWaitress,
        'First waitress played',
        'Each waitress earns $5, not $3.'
    ),
    milestone(
        MilestoneId.FirstErrandBoy,
        'First errand boy played',
        'Your buyers bring one more drink from every source.'
    ),
    milestone(
        MilestoneId.FirstCartOperator,
        'First cart operator played',
        'Your buyers travel one tile farther.'
    ),
    milestone(
        MilestoneId.FirstToHaveTwenty,
        'First to have $20',
        'You may look at the bank reserve cards.'
    ),
    milestone(
        MilestoneId.FirstToHaveHundred,
        'First to have $100',
        'Your CEO does a CFO’s work: +50% on what you earn each turn. You cannot have a CFO.'
    ),
    milestone(
        MilestoneId.FirstAirplane,
        'First airplane campaign',
        'You count 2 more open slots when the order of business is settled.'
    ),
    milestone(
        MilestoneId.FirstRadio,
        'First radio campaign',
        'Each of your radio campaigns adds 2 demand to a house each turn, not 1.'
    ),
    milestone(MilestoneId.FirstToLowerPrices, 'First to lower prices', 'Your prices are $1 lower.'),
    milestone(
        MilestoneId.FirstToPayTwentyInSalaries,
        'First to pay $20 or more in salaries',
        'Several trainers may train the same person in one turn.'
    ),
    fresh(
        MilestoneId.FirstMarketeerUsed,
        'First marketeer used',
        '$5 for every demand token your marketeers’ campaigns place, and houses count you 2 steps nearer at dinnertime.'
    ),
    fresh(
        MilestoneId.FirstMarketingTraineeUsed,
        'First marketing trainee used',
        'A kitchen trainee and an errand boy join you.'
    ),
    fresh(
        MilestoneId.FirstCampaignManagerUsed,
        'First campaign manager used',
        'This turn, your campaign manager places a second tile of the same kind, for the same item and length.'
    ),
    fresh(
        MilestoneId.FirstBrandManagerUsed,
        'First brand manager used',
        'This turn, the airplane your brand manager places advertises two items.'
    ),
    fresh(
        MilestoneId.FirstBrandDirectorUsed,
        'First brand director used',
        'Every radio campaign you place stays for good.'
    ),
    fresh(MilestoneId.FirstBurgerSold, 'First burger sold', 'Your CEO has 4 slots.'),
    fresh(
        MilestoneId.FirstPizzaSold,
        'First pizza sold',
        'This turn, whoever sells pizza to one of the first three houses to buy it puts a 2-turn pizza radio on that house’s tile.'
    ),
    fresh(
        MilestoneId.FirstLemonadeSold,
        'First lemonade sold',
        'You may train staff who are at work, as long as the new card is the same color.'
    ),
    fresh(
        MilestoneId.FirstBeerSold,
        'First beer sold',
        'You may pay a salary with one food or drink instead of cash.'
    ),
    fresh(
        MilestoneId.FirstCokeSold,
        'First coke sold',
        'A freezer that keeps up to 10 items between turns.'
    ),
    fresh(
        MilestoneId.FirstNewRestaurant,
        'First new restaurant',
        'You place a free mailbox in your new restaurant’s block; it stays for good.'
    ),
    fresh(
        MilestoneId.FirstHouseBuilt,
        'First house built',
        'Several trainers may train the same person in one turn.'
    ),
    fresh(MilestoneId.FirstWaitressUsed, 'First waitress used', 'Your salaries are $3, not $5.'),
    fresh(
        MilestoneId.FirstCartOperatorUsed,
        'First cart operator used',
        'Your cart operators, truck drivers and zeppelin pilots bring twice as many drinks from every source.'
    ),
    fresh(
        MilestoneId.FirstRecruitingGirlUsed,
        'First recruiting girl used',
        'An executive vice president joins you and never draws a salary.'
    ),
    fresh(
        MilestoneId.FirstTrainerUsed,
        'First trainer used',
        'Another trainer joins you, and no one has to be let go when you cannot pay.'
    ),
    fresh(
        MilestoneId.FirstDiscountManagerUsed,
        'First discount manager used',
        'Each turn you cut your price by $3 or more, $100 leaves the bank for good.'
    ),
    milestone(
        MilestoneId.SomeoneSellsYourDemand,
        'Someone sells your demand',
        'Houses count you 1 step nearer at dinnertime.',
        Module.Ketchup
    ),
    milestone(
        MilestoneId.FirstCoffeeSold,
        'First coffee sold',
        'You open another coffee shop anywhere at this turn’s clean-up.',
        Module.Coffee
    ),
    milestone(
        MilestoneId.FirstRuralMarketeerUsed,
        'First rural marketeer used',
        'You place a highway offramp right away.',
        Module.RuralMarketeers
    ),
    milestone(
        MilestoneId.FirstLobbyistUsed,
        'First lobbyist used',
        'You add a map tile to the town right away.',
        Module.Lobbyists
    )
]

export const MILESTONE_IDS: readonly MilestoneId[] = MILESTONES.map((entry) => entry.id)

export function milestoneDefinition(id: MilestoneId): MilestoneDefinition {
    const definition = MILESTONES.find((candidate) => candidate.id === id)
    assertExists(definition, `No milestone ${id}`)
    return definition
}

// Milestones that leave the game in the clean-up of this turn when nobody has reached them.
const REMOVED_AFTER: Partial<Record<MilestoneId, { round: number; module: Module }>> = {
    [MilestoneId.FirstBurgerMarketed]: { round: 2, module: Module.HardChoices },
    [MilestoneId.FirstPizzaMarketed]: { round: 2, module: Module.HardChoices },
    [MilestoneId.FirstDrinkMarketed]: { round: 2, module: Module.HardChoices },
    [MilestoneId.FirstToTrain]: { round: 2, module: Module.HardChoices },
    [MilestoneId.FirstToHireThree]: { round: 3, module: Module.HardChoices },
    [MilestoneId.FirstMarketeerUsed]: { round: 2, module: Module.NewMilestones },
    [MilestoneId.FirstTrainerUsed]: { round: 2, module: Module.NewMilestones },
    [MilestoneId.FirstRecruitingGirlUsed]: { round: 2, module: Module.NewMilestones }
}

export function removedAfterRound(id: MilestoneId, modules: readonly Module[]): number | undefined {
    const removal = REMOVED_AFTER[id]
    return removal && modules.includes(removal.module) ? removal.round : undefined
}

export function milestonesInPlay(modules: readonly Module[]): MilestoneDefinition[] {
    const set = modules.includes(Module.NewMilestones) ? MilestoneSet.New : MilestoneSet.Base
    return MILESTONES.filter(
        (entry) =>
            entry.from === set ||
            (entry.from !== MilestoneSet.Base &&
                entry.from !== MilestoneSet.New &&
                modules.includes(entry.from))
    )
}

export function marketedMilestone(good: Good): MilestoneId {
    if (isDrink(good)) return MilestoneId.FirstDrinkMarketed
    return good === Good.Burger ? MilestoneId.FirstBurgerMarketed : MilestoneId.FirstPizzaMarketed
}
