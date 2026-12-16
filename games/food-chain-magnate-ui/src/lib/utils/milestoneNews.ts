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
    [MilestoneId.FirstToPayTwentyInSalaries]: Department.Staffing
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
    [MilestoneId.FirstErrandBoy]: 'Buyers bring +1 drink a source',
    [MilestoneId.FirstCartOperator]: 'Buyers go 1 further',
    [MilestoneId.FirstToHaveTwenty]: 'May look at the reserve',
    [MilestoneId.FirstToHaveHundred]: 'CEO earns as a CFO, +50%',
    [MilestoneId.FirstAirplane]: '+2 slots for the order of business',
    [MilestoneId.FirstRadio]: 'Radios advertise 2 goods',
    [MilestoneId.FirstToLowerPrices]: 'Price −$1',
    [MilestoneId.FirstToPayTwentyInSalaries]: 'Several trainers on one employee'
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
    [MilestoneId.FirstToPayTwentyInSalaries]: '1st to pay $20 salaries'
}

// Only where the rules' own wording says "you".
const EFFECTS_FOR_OTHERS: Partial<Record<MilestoneId, string>> = {
    [MilestoneId.FirstBillboard]:
        'Their marketeers draw no salary, and every campaign they place stays for good.',
    [MilestoneId.FirstToTrain]: '$15 off their salaries.',
    [MilestoneId.FirstToHireThree]: 'Two management trainees join them at once.',
    [MilestoneId.FirstBurgerMarketed]: '+$5 for each burger they sell.',
    [MilestoneId.FirstPizzaMarketed]: '+$5 for each pizza they sell.',
    [MilestoneId.FirstDrinkMarketed]: '+$5 for each drink they sell.',
    [MilestoneId.FirstBurgerProduced]: 'A burger cook joins them.',
    [MilestoneId.FirstPizzaProduced]: 'A pizza cook joins them.',
    [MilestoneId.FirstWaitress]: 'Each of their waitresses earns $5, not $3.',
    [MilestoneId.FirstErrandBoy]: 'Their buyers bring one more drink from every source.',
    [MilestoneId.FirstCartOperator]: 'Their buyers travel one tile further.',
    [MilestoneId.FirstToHaveTwenty]: 'They may look at the bank reserve cards.',
    [MilestoneId.FirstToHaveHundred]:
        'Their CEO does a CFO’s work: +50% on what they earn each turn. They may hold no CFO.',
    [MilestoneId.FirstAirplane]:
        'They count 2 more open slots when the order of business is settled.',
    [MilestoneId.FirstRadio]:
        'Houses take 2 goods a turn from each of their radio campaigns, not 1.',
    [MilestoneId.FirstToLowerPrices]: 'Their prices are $1 lower.',
    [MilestoneId.FirstToPayTwentyInSalaries]:
        'Several of their trainers may train the same person in one turn.'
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
