import type { GameAction } from '@tabletop/common'
import {
    ActionType,
    BANK_DRAIN,
    GOOD_NAMES,
    employeeDefinition,
    isCleanUp,
    isCollectDrinks,
    isEndTurn,
    isHire,
    isLayPark,
    isLayRoad,
    isOpenStructures,
    isPaySalaries,
    isPlaceCampaign,
    isPlaceGarden,
    isPlaceHouse,
    isPlaceRestaurant,
    isProduce,
    isRunCampaigns,
    isServeDinner,
    isTrain,
    houseLabel,
    milestoneDefinition,
    type DemandPlaced,
    type MilestoneGain,
    type ReserveOutcome
} from '@tabletop/food-chain-magnate'
import { goodsText, list } from './describe.js'
import { reserveNews } from './reserve.js'
import { money } from './staff.js'

export enum HistoryPhase {
    Opening = 'opening',
    Restructuring = 'restructuring',
    Order = 'order',
    Working = 'working',
    Dinnertime = 'dinnertime',
    Payday = 'payday',
    Marketing = 'marketing',
    CleanUp = 'cleanup'
}

export const HISTORY_PHASE_NAMES: Record<HistoryPhase, string> = {
    [HistoryPhase.Opening]: 'Opening',
    [HistoryPhase.Restructuring]: 'Restructuring',
    [HistoryPhase.Order]: 'Order of business',
    [HistoryPhase.Working]: 'Working 9–5',
    [HistoryPhase.Dinnertime]: 'Dinnertime',
    [HistoryPhase.Payday]: 'Payday',
    [HistoryPhase.Marketing]: 'Marketing campaigns',
    [HistoryPhase.CleanUp]: 'Clean-up'
}

const PHASE_OF: Record<string, HistoryPhase> = {
    [ActionType.PlaceFirstRestaurant]: HistoryPhase.Opening,
    [ActionType.PassFirstRestaurant]: HistoryPhase.Opening,
    [ActionType.ChooseReserve]: HistoryPhase.Opening,
    [ActionType.SubmitStructure]: HistoryPhase.Restructuring,
    [ActionType.OpenStructures]: HistoryPhase.Restructuring,
    [ActionType.ChooseOrder]: HistoryPhase.Order,
    [ActionType.ServeDinner]: HistoryPhase.Dinnertime,
    [ActionType.PaySalaries]: HistoryPhase.Payday,
    [ActionType.RunCampaigns]: HistoryPhase.Marketing,
    [ActionType.StoreGoods]: HistoryPhase.CleanUp,
    [ActionType.CleanUp]: HistoryPhase.CleanUp
}

export type HistoryBlock = { id: string; playerId?: string; actions: GameAction[] }
export type HistoryChapter = { id: string; phase: HistoryPhase; blocks: HistoryBlock[] }
export type HistoryRound = { id: string; round: number; chapters: HistoryChapter[] }

export function historyRounds(actions: readonly GameAction[]): HistoryRound[] {
    const rounds: HistoryRound[] = []
    let chapter: HistoryChapter | undefined
    let round: HistoryRound | undefined
    for (const action of actions) {
        const phase = PHASE_OF[action.type] ?? HistoryPhase.Working
        const startsRound =
            phase === HistoryPhase.Restructuring && chapter?.phase !== HistoryPhase.Restructuring
        if (!round || startsRound) {
            round = {
                id: action.id,
                round: phase === HistoryPhase.Opening ? 0 : (rounds.at(-1)?.round ?? 0) + 1,
                chapters: []
            }
            rounds.push(round)
            chapter = undefined
        }
        if (!chapter || chapter.phase !== phase) {
            chapter = { id: action.id, phase, blocks: [] }
            round.chapters.push(chapter)
        }
        const block = chapter.blocks.at(-1)
        const grouped = phase === HistoryPhase.Working
        if (grouped && block && block.playerId === action.playerId) {
            block.actions.push(action)
        } else {
            chapter.blocks.push({
                id: action.id,
                ...(grouped && action.playerId ? { playerId: action.playerId } : {}),
                actions: [action]
            })
        }
    }
    return rounds
}

// The bank running dry, which any payment out of it can bring about.
function bankLines(
    report: { bankBroke: number; reserveOpened?: ReserveOutcome } | undefined
): string[] {
    if (!report?.reserveOpened) return []
    return [`The bank breaks: the reserve adds ${reserveNews(report.reserveOpened)}`]
}

// Every chain in business has a line of earnings, the ones that then went bankrupt too.
function dinnerEnding(report: { earnings: unknown[]; bankrupt: string[] }): string {
    const left = report.earnings.length - report.bankrupt.length
    if (report.bankrupt.length === 0 || left > 1) return 'The bank breaks for good: the game ends'
    return left === 1
        ? 'Only one chain is left in business: the game ends'
        : 'Every chain is bankrupt: the game ends'
}

export function consequences(action: GameAction, nameOf: (playerId: string) => string): string[] {
    if (isOpenStructures(action)) {
        const lines = (action.metadata?.structures ?? []).flatMap((structure) => {
            const counts = new Map<string, number>()
            for (const type of structure.working) {
                const name = employeeDefinition(type).name
                counts.set(name, (counts.get(name) ?? 0) + 1)
            }
            const staff = [...counts.entries()].map(([name, count]) =>
                count > 1 ? `${count} × ${name}` : name
            )
            return [
                `${nameOf(structure.playerId)}: ${staff.length > 0 ? staff.join(', ') : 'the CEO alone'}`
            ]
        })
        const metadata = action.metadata
        const drained = (metadata?.drained ?? []).map(
            (playerId) =>
                `${nameOf(playerId)}’s discount takes ${money(BANK_DRAIN)} out of the bank`
        )
        return [...lines, ...drained, ...bankLines(metadata)]
    }
    if (isServeDinner(action)) {
        const report = action.metadata
        if (!report) return []
        const lines = report.earnings.map((earning) => {
            const total = earning.sales + earning.coffee + earning.tips + earning.cfoBonus
            const parts = [
                `${money(earning.sales)} in sales`,
                ...(earning.coffee > 0 ? [`${money(earning.coffee)} for coffee`] : []),
                ...(earning.tips > 0 ? [`${money(earning.tips)} from waitresses`] : []),
                ...(earning.cfoBonus !== 0 ? [`${money(earning.cfoBonus)} from the CFO`] : [])
            ]
            return `${nameOf(earning.playerId)} earns ${money(total)}${parts.length > 1 ? ` (${parts.join(', ')})` : ''}`
        })
        lines.push(...bankLines(report))
        for (const playerId of report.bankrupt) lines.push(`${nameOf(playerId)} goes bankrupt`)
        if (report.gameOver) lines.push(dinnerEnding(report))
        return lines
    }
    if (isRunCampaigns(action)) {
        const report = action.metadata
        if (!report) return []
        const lines = report.runs.map((run) => {
            const places = new Map<string, DemandPlaced[]>()
            for (const placed of run.placed) {
                const name = houseLabel(placed.house)
                places.set(name, [...(places.get(name) ?? []), placed])
            }
            const everyGood = new Set(run.placed.map((placed) => placed.good))
            const reach = [...places].map(([name, placed]) => {
                const count = placed.reduce((total, entry) => total + entry.count, 0)
                return count > 1 ? `${name} (×${count})` : name
            })
            const goods = list([...everyGood].map((good) => GOOD_NAMES[good]))
            const told =
                reach.length > 0
                    ? `${goods} to ${list(reach)}`
                    : `${GOOD_NAMES[run.good]} reaches nobody`
            const income = run.income > 0 ? `, earning ${money(run.income)}` : ''
            return `No. ${run.tile}, ${nameOf(run.playerId)}: ${told}${income}${run.ended ? ' — it ends' : ''}`
        })
        if (report.rounds > 1) {
            lines.unshift(`Mass marketing: every campaign runs ${report.rounds} times`)
        }
        for (const entry of report.cfoBonuses) {
            lines.push(`${nameOf(entry.playerId)}’s CFO adds ${money(entry.bonus)}`)
        }
        return [...lines, ...bankLines(report)]
    }
    if (isCleanUp(action)) {
        const lines = (action.metadata?.thrownAway ?? []).map(
            (entry) => `${nameOf(entry.playerId)} throws away ${entry.thrownAway}`
        )
        for (const entry of action.metadata?.preserved ?? []) {
            lines.push(`${nameOf(entry.playerId)} makes ${goodsText(entry.goods)}`)
        }
        const removed = action.metadata?.milestonesRemoved ?? []
        if (removed.length > 0) {
            lines.push(
                `Not reached in time: ${list(removed.map((id) => `“${milestoneDefinition(id).name}”`))}`
            )
        }
        const closed = (action.metadata?.milestonesClosed ?? []).filter(
            (id) => !removed.includes(id)
        )
        if (closed.length > 0) {
            lines.push(
                `No longer available: ${list(closed.map((id) => `“${milestoneDefinition(id).name}”`))}`
            )
        }
        return lines
    }
    return []
}

export function milestonesReached(action: GameAction): MilestoneGain[] {
    if (isOpenStructures(action)) {
        return (action.metadata?.structures ?? []).flatMap((structure) =>
            structure.milestones.map((milestone) => ({ playerId: structure.playerId, milestone }))
        )
    }
    if (isServeDinner(action) || isCleanUp(action)) return action.metadata?.milestones ?? []
    if (
        isHire(action) ||
        isTrain(action) ||
        isPlaceCampaign(action) ||
        isProduce(action) ||
        isCollectDrinks(action) ||
        isPlaceHouse(action) ||
        isPlaceGarden(action) ||
        isPlaceRestaurant(action) ||
        isLayRoad(action) ||
        isLayPark(action) ||
        isEndTurn(action) ||
        isPaySalaries(action)
    ) {
        const playerId = action.playerId
        return (action.metadata?.milestones ?? []).map((milestone) => ({ playerId, milestone }))
    }
    return []
}
