import { assertExists } from '@tabletop/common'
import { Good, isDrink } from './goods.js'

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
    FirstToPayTwentyInSalaries = 'first-to-pay-twenty-in-salaries'
}

export type MilestoneDefinition = {
    id: MilestoneId
    name: string
    // What the milestone gives, in this implementation's own words.
    effect: string
}

function milestone(id: MilestoneId, name: string, effect: string): MilestoneDefinition {
    return { id, name, effect }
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
        'Two management trainees join you at once.'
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
        'A freezer that keeps up to 10 food and drink between turns.'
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
        'Your buyers travel one tile further.'
    ),
    milestone(
        MilestoneId.FirstToHaveTwenty,
        'First to have $20',
        'You may look at the bank reserve cards.'
    ),
    milestone(
        MilestoneId.FirstToHaveHundred,
        'First to have $100',
        'Your CEO does a CFO’s work: +50% on what you earn each turn. You may hold no CFO.'
    ),
    milestone(
        MilestoneId.FirstAirplane,
        'First airplane campaign',
        'Count 2 more open slots when the order of business is settled.'
    ),
    milestone(
        MilestoneId.FirstRadio,
        'First radio campaign',
        'Houses take 2 goods a turn from each of your radio campaigns, not 1.'
    ),
    milestone(MilestoneId.FirstToLowerPrices, 'First to lower prices', 'Your prices are $1 lower.'),
    milestone(
        MilestoneId.FirstToPayTwentyInSalaries,
        'First to pay $20 or more in salaries',
        'Several trainers may train the same person in one turn.'
    )
]

export const MILESTONE_IDS: readonly MilestoneId[] = MILESTONES.map((entry) => entry.id)

export function milestoneDefinition(id: MilestoneId): MilestoneDefinition {
    const definition = MILESTONES.find((candidate) => candidate.id === id)
    assertExists(definition, `No milestone ${id}`)
    return definition
}

export function marketedMilestone(good: Good): MilestoneId {
    if (isDrink(good)) return MilestoneId.FirstDrinkMarketed
    return good === Good.Burger ? MilestoneId.FirstBurgerMarketed : MilestoneId.FirstPizzaMarketed
}
