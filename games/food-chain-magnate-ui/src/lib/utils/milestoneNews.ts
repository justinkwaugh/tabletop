import { ActionSource, type GameAction } from '@tabletop/common'
import {
    Department,
    MilestoneId,
    isCleanUp,
    milestoneDefinition
} from '@tabletop/food-chain-magnate'
import { milestonesReached } from './history.js'
import { DEPARTMENTS } from './staff.js'

export type MilestoneNews = { milestone: MilestoneId; playerIds: string[]; fresh: boolean }

// The color each milestone card is printed in.
const MILESTONE_DEPARTMENTS: Record<MilestoneId, Department> = {
    [MilestoneId.FirstBillboard]: Department.Marketing,
    [MilestoneId.FirstToTrain]: Department.Staffing,
    [MilestoneId.FirstToHireThree]: Department.Service,
    [MilestoneId.FirstBurgerMarketed]: Department.Marketing,
    [MilestoneId.FirstPizzaMarketed]: Department.Marketing,
    [MilestoneId.FirstDrinkMarketed]: Department.Marketing,
    [MilestoneId.FirstBurgerProduced]: Department.Kitchen,
    [MilestoneId.FirstPizzaProduced]: Department.Kitchen,
    [MilestoneId.FirstToThrowAway]: Department.Service,
    [MilestoneId.FirstWaitress]: Department.Service,
    [MilestoneId.FirstErrandBoy]: Department.Buying,
    [MilestoneId.FirstCartOperator]: Department.Buying,
    [MilestoneId.FirstToHaveTwenty]: Department.Service,
    [MilestoneId.FirstToHaveHundred]: Department.Service,
    [MilestoneId.FirstAirplane]: Department.Marketing,
    [MilestoneId.FirstRadio]: Department.Marketing,
    [MilestoneId.FirstToLowerPrices]: Department.Pricing,
    [MilestoneId.FirstToPayTwentyInSalaries]: Department.Staffing,
    [MilestoneId.FirstMarketeerUsed]: Department.Marketing,
    [MilestoneId.FirstMarketingTraineeUsed]: Department.Marketing,
    [MilestoneId.FirstCampaignManagerUsed]: Department.Marketing,
    [MilestoneId.FirstBrandManagerUsed]: Department.Marketing,
    [MilestoneId.FirstBrandDirectorUsed]: Department.Marketing,
    [MilestoneId.FirstBurgerSold]: Department.Kitchen,
    [MilestoneId.FirstPizzaSold]: Department.Kitchen,
    [MilestoneId.FirstLemonadeSold]: Department.Buying,
    [MilestoneId.FirstBeerSold]: Department.Buying,
    [MilestoneId.FirstCokeSold]: Department.Buying,
    [MilestoneId.FirstNewRestaurant]: Department.Expansion,
    [MilestoneId.FirstHouseBuilt]: Department.Service,
    [MilestoneId.FirstWaitressUsed]: Department.Service,
    [MilestoneId.FirstCartOperatorUsed]: Department.Buying,
    [MilestoneId.FirstRecruitingGirlUsed]: Department.Staffing,
    [MilestoneId.FirstTrainerUsed]: Department.Staffing,
    [MilestoneId.FirstDiscountManagerUsed]: Department.Pricing,
    [MilestoneId.SomeoneSellsYourDemand]: Department.Marketing,
    [MilestoneId.FirstCoffeeSold]: Department.Kitchen,
    [MilestoneId.FirstRuralMarketeerUsed]: Department.Marketing,
    [MilestoneId.FirstLobbyistUsed]: Department.Expansion
}

export function milestoneFill(milestone: MilestoneId): string {
    return DEPARTMENTS[MILESTONE_DEPARTMENTS[milestone]].fill
}

export const MILESTONE_BRIEFS: Record<MilestoneId, string> = {
    [MilestoneId.FirstBillboard]: 'No marketeer salaries; campaigns stay for good',
    [MilestoneId.FirstToTrain]: '$15 off salaries',
    [MilestoneId.FirstToHireThree]: '+2 management trainees',
    [MilestoneId.FirstBurgerMarketed]: '+$5 per burger sold',
    [MilestoneId.FirstPizzaMarketed]: '+$5 per pizza sold',
    [MilestoneId.FirstDrinkMarketed]: '+$5 per drink sold',
    [MilestoneId.FirstBurgerProduced]: '+1 burger cook',
    [MilestoneId.FirstPizzaProduced]: '+1 pizza cook',
    [MilestoneId.FirstToThrowAway]: 'Freezer keeps 10 items',
    [MilestoneId.FirstWaitress]: 'Waitresses earn $5',
    [MilestoneId.FirstErrandBoy]: 'Buyers bring +1 drink per source',
    [MilestoneId.FirstCartOperator]: 'Buyers go 1 farther',
    [MilestoneId.FirstToHaveTwenty]: 'May look at the reserve',
    [MilestoneId.FirstToHaveHundred]: 'CEO earns as a CFO, +50%',
    [MilestoneId.FirstAirplane]: '+2 slots for the order of business',
    [MilestoneId.FirstRadio]: 'Radios add 2 demand',
    [MilestoneId.FirstToLowerPrices]: 'Price −$1',
    [MilestoneId.FirstToPayTwentyInSalaries]: 'Several trainers on one employee',
    [MilestoneId.FirstMarketeerUsed]: '$5 per demand placed; houses count you 2 nearer',
    [MilestoneId.FirstMarketingTraineeUsed]: '+1 kitchen trainee, +1 errand boy',
    [MilestoneId.FirstCampaignManagerUsed]: 'A second campaign this turn',
    [MilestoneId.FirstBrandManagerUsed]: 'An airplane for 2 items this turn',
    [MilestoneId.FirstBrandDirectorUsed]: 'Radios stay for good',
    [MilestoneId.FirstBurgerSold]: 'CEO has 4 slots',
    [MilestoneId.FirstPizzaSold]: 'Pizza radios at 3 houses',
    [MilestoneId.FirstLemonadeSold]: 'May train staff at work',
    [MilestoneId.FirstBeerSold]: 'Food or drink pays a salary',
    [MilestoneId.FirstCokeSold]: 'Freezer keeps 10 items',
    [MilestoneId.FirstNewRestaurant]: 'A free mailbox, for good',
    [MilestoneId.FirstHouseBuilt]: 'Several trainers on one employee',
    [MilestoneId.FirstWaitressUsed]: 'Salaries are $3',
    [MilestoneId.FirstCartOperatorUsed]: 'Route buyers bring double',
    [MilestoneId.FirstRecruitingGirlUsed]: '+1 executive VP, no salary',
    [MilestoneId.FirstTrainerUsed]: '+1 trainer; no one has to be let go at payday',
    [MilestoneId.FirstDiscountManagerUsed]: '$100 leaves the bank when you cut prices $3 or more',
    [MilestoneId.SomeoneSellsYourDemand]: 'Houses count you 1 nearer',
    [MilestoneId.FirstCoffeeSold]: 'Another coffee shop, anywhere',
    [MilestoneId.FirstRuralMarketeerUsed]: 'A highway offramp',
    [MilestoneId.FirstLobbyistUsed]: 'A new map tile'
}

export const MILESTONE_CHIP_NAMES: Record<MilestoneId, string> = {
    [MilestoneId.FirstBillboard]: '1st billboard',
    [MilestoneId.FirstToTrain]: '1st to train',
    [MilestoneId.FirstToHireThree]: '1st to hire 3',
    [MilestoneId.FirstBurgerMarketed]: '1st burger marketed',
    [MilestoneId.FirstPizzaMarketed]: '1st pizza marketed',
    [MilestoneId.FirstDrinkMarketed]: '1st drink marketed',
    [MilestoneId.FirstBurgerProduced]: '1st burger produced',
    [MilestoneId.FirstPizzaProduced]: '1st pizza produced',
    [MilestoneId.FirstToThrowAway]: '1st to throw away',
    [MilestoneId.FirstWaitress]: '1st waitress',
    [MilestoneId.FirstErrandBoy]: '1st errand boy',
    [MilestoneId.FirstCartOperator]: '1st cart operator',
    [MilestoneId.FirstToHaveTwenty]: '1st to have $20',
    [MilestoneId.FirstToHaveHundred]: '1st to have $100',
    [MilestoneId.FirstAirplane]: '1st airplane',
    [MilestoneId.FirstRadio]: '1st radio',
    [MilestoneId.FirstToLowerPrices]: '1st to lower prices',
    [MilestoneId.FirstToPayTwentyInSalaries]: '1st to pay $20 salaries',
    [MilestoneId.FirstMarketeerUsed]: '1st marketeer used',
    [MilestoneId.FirstMarketingTraineeUsed]: '1st marketing trainee used',
    [MilestoneId.FirstCampaignManagerUsed]: '1st campaign manager used',
    [MilestoneId.FirstBrandManagerUsed]: '1st brand manager used',
    [MilestoneId.FirstBrandDirectorUsed]: '1st brand director used',
    [MilestoneId.FirstBurgerSold]: '1st burger sold',
    [MilestoneId.FirstPizzaSold]: '1st pizza sold',
    [MilestoneId.FirstLemonadeSold]: '1st lemonade sold',
    [MilestoneId.FirstBeerSold]: '1st beer sold',
    [MilestoneId.FirstCokeSold]: '1st coke sold',
    [MilestoneId.FirstNewRestaurant]: '1st new restaurant',
    [MilestoneId.FirstHouseBuilt]: '1st house built',
    [MilestoneId.FirstWaitressUsed]: '1st waitress used',
    [MilestoneId.FirstCartOperatorUsed]: '1st cart operator used',
    [MilestoneId.FirstRecruitingGirlUsed]: '1st recruiting girl used',
    [MilestoneId.FirstTrainerUsed]: '1st trainer used',
    [MilestoneId.FirstDiscountManagerUsed]: '1st discount manager used',
    [MilestoneId.SomeoneSellsYourDemand]: 'Your demand sold',
    [MilestoneId.FirstCoffeeSold]: '1st coffee sold',
    [MilestoneId.FirstRuralMarketeerUsed]: '1st rural marketeer used',
    [MilestoneId.FirstLobbyistUsed]: '1st lobbyist used'
}

// Only where the rules' own wording says "you".
const EFFECTS_FOR_OTHERS: Partial<Record<MilestoneId, string>> = {
    [MilestoneId.FirstBillboard]:
        'Their marketeers draw no salary, and every campaign they place stays for good.',
    [MilestoneId.FirstToTrain]: '$15 off their salaries.',
    [MilestoneId.FirstToHireThree]: 'Two management trainees join them right away.',
    [MilestoneId.FirstBurgerMarketed]: '+$5 for each burger they sell.',
    [MilestoneId.FirstPizzaMarketed]: '+$5 for each pizza they sell.',
    [MilestoneId.FirstDrinkMarketed]: '+$5 for each drink they sell.',
    [MilestoneId.FirstBurgerProduced]: 'A burger cook joins them.',
    [MilestoneId.FirstPizzaProduced]: 'A pizza cook joins them.',
    [MilestoneId.FirstWaitress]: 'Each of their waitresses earns $5, not $3.',
    [MilestoneId.FirstErrandBoy]: 'Their buyers bring one more drink from every source.',
    [MilestoneId.FirstCartOperator]: 'Their buyers travel one tile farther.',
    [MilestoneId.FirstToHaveTwenty]: 'They may look at the bank reserve cards.',
    [MilestoneId.FirstToHaveHundred]:
        'Their CEO does a CFO’s work: +50% on what they earn each turn. They cannot have a CFO.',
    [MilestoneId.FirstAirplane]:
        'They count 2 more open slots when the order of business is settled.',
    [MilestoneId.FirstRadio]:
        'Each of their radio campaigns adds 2 demand to a house each turn, not 1.',
    [MilestoneId.FirstToLowerPrices]: 'Their prices are $1 lower.',
    [MilestoneId.FirstToPayTwentyInSalaries]:
        'Several of their trainers may train the same person in one turn.',
    [MilestoneId.FirstMarketeerUsed]:
        '$5 for every demand token their marketeers’ campaigns place, and houses count them 2 steps nearer at dinnertime.',
    [MilestoneId.FirstMarketingTraineeUsed]: 'A kitchen trainee and an errand boy join them.',
    [MilestoneId.FirstCampaignManagerUsed]:
        'This turn, their campaign manager places a second tile of the same kind, for the same item and length.',
    [MilestoneId.FirstBrandManagerUsed]:
        'This turn, the airplane their brand manager places advertises two items.',
    [MilestoneId.FirstBrandDirectorUsed]: 'Every radio campaign they place stays for good.',
    [MilestoneId.FirstBurgerSold]: 'Their CEO has 4 slots.',
    [MilestoneId.FirstLemonadeSold]:
        'They may train staff who are at work, as long as the new card is the same color.',
    [MilestoneId.FirstBeerSold]: 'They may pay a salary with one food or drink instead of cash.',
    [MilestoneId.FirstNewRestaurant]:
        'They place a free mailbox in their new restaurant’s block; it stays for good.',
    [MilestoneId.FirstHouseBuilt]:
        'Several of their trainers may train the same person in one turn.',
    [MilestoneId.FirstWaitressUsed]: 'Their salaries are $3, not $5.',
    [MilestoneId.FirstCartOperatorUsed]:
        'Their cart operators, truck drivers and zeppelin pilots bring twice as many drinks from every source.',
    [MilestoneId.FirstRecruitingGirlUsed]:
        'An executive vice president joins them and never draws a salary.',
    [MilestoneId.FirstTrainerUsed]:
        'Another trainer joins them, and no one has to be let go when they cannot pay.',
    [MilestoneId.FirstDiscountManagerUsed]:
        'Each turn they cut their price by $3 or more, $100 leaves the bank for good.',
    [MilestoneId.SomeoneSellsYourDemand]: 'Houses count them 1 step nearer at dinnertime.',
    [MilestoneId.FirstCoffeeSold]:
        'They open another coffee shop anywhere at this turn’s clean-up.',
    [MilestoneId.FirstRuralMarketeerUsed]: 'They place a highway offramp right away.',
    [MilestoneId.FirstLobbyistUsed]: 'They add a map tile to the town right away.'
}

export function milestoneEffect(milestone: MilestoneId, mine: boolean): string {
    const effect = milestoneDefinition(milestone).effect
    return mine ? effect : (EFFECTS_FOR_OTHERS[milestone] ?? effect)
}

function lastRunStart(actions: readonly GameAction[]): number {
    const last = actions.findLastIndex((action) => action.source === ActionSource.User)
    if (last < 0) return -1
    let start = last
    for (let index = last - 1; index >= 0; index--) {
        const action = actions[index]
        if (action.source !== ActionSource.User) continue
        if (action.playerId !== actions[last].playerId) break
        start = index
    }
    return start
}

// A chain's news is counted from its own last move, that move included. Where nobody sits at one
// seat (someone watching, or one person playing every seat in turn), it is what the last chain
// to move has brought since it began moving.
export function milestoneNews(
    actions: readonly GameAction[],
    turn: 'this' | 'last',
    seatId?: string
): MilestoneNews[] {
    const cleaned = actions.findLastIndex((action) => isCleanUp(action))
    const before = actions.slice(0, Math.max(cleaned, 0)).findLastIndex(isCleanUp)
    const from = (turn === 'last' ? before : cleaned) + 1
    const step =
        seatId === undefined
            ? lastRunStart(actions)
            : actions.findLastIndex(
                  (action) => action.source === ActionSource.User && action.playerId === seatId
              )
    const news: MilestoneNews[] = []
    actions.forEach((action, index) => {
        if (index < from) return
        for (const reached of milestonesReached(action)) {
            let entry = news.find((candidate) => candidate.milestone === reached.milestone)
            if (!entry) {
                entry = { milestone: reached.milestone, playerIds: [], fresh: false }
                news.push(entry)
            }
            if (!entry.playerIds.includes(reached.playerId)) entry.playerIds.push(reached.playerId)
            if (index >= step) entry.fresh = true
        }
    })
    return news
}
