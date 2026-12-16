import type { GameAction } from '@tabletop/common'
import {
    ActionType,
    GOOD_NAMES,
    employeeDefinition,
    isCleanUp,
    isHire,
    isOpenStructures,
    isPaySalaries,
    isPlaceCampaign,
    isProduce,
    isRunCampaigns,
    isServeDinner,
    isTrain,
    milestoneDefinition,
    type MilestoneGain
} from '@tabletop/food-chain-magnate'
import { list } from './describe.js'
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
    [HistoryPhase.CleanUp]: 'Clean up'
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

export function consequences(action: GameAction, nameOf: (playerId: string) => string): string[] {
    if (isOpenStructures(action)) {
        return (action.metadata?.structures ?? []).flatMap((structure) => {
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
    }
    if (isServeDinner(action)) {
        const report = action.metadata
        if (!report) return []
        const lines = report.earnings.map((earning) => {
            const total = earning.sales + earning.tips + earning.cfoBonus
            const parts = [
                `${money(earning.sales)} in sales`,
                ...(earning.tips > 0 ? [`${money(earning.tips)} from waitresses`] : []),
                ...(earning.cfoBonus !== 0 ? [`${money(earning.cfoBonus)} from the CFO`] : [])
            ]
            return `${nameOf(earning.playerId)} earns ${money(total)}${parts.length > 1 ? ` (${parts.join(', ')})` : ''}`
        })
        if (report.reserveOpened) {
            lines.push(
                `The bank breaks: the reserve adds ${money(
                    report.reserveOpened.cards.reduce((total, amount) => total + amount, 0)
                )}, and every CEO has ${report.reserveOpened.ceoSlots} slots`
            )
        }
        for (const playerId of report.bankrupt) lines.push(`${nameOf(playerId)} goes bankrupt`)
        if (report.gameOver) lines.push('The bank breaks for good: the game ends')
        return lines
    }
    if (isRunCampaigns(action)) {
        return (action.metadata?.campaigns ?? []).map((run) => {
            const houses = run.placed.map((placed) =>
                placed.count > 1 ? `${placed.house} (×${placed.count})` : `${placed.house}`
            )
            const reach =
                houses.length > 0
                    ? `${GOOD_NAMES[run.good]} to ${houses.length === 1 ? 'house' : 'houses'} ${list(houses)}`
                    : `${GOOD_NAMES[run.good]} reaches nobody`
            return `No. ${run.tile}, ${nameOf(run.playerId)}: ${reach}${run.ended ? ' — it ends' : ''}`
        })
    }
    if (isCleanUp(action)) {
        const lines = (action.metadata?.thrownAway ?? []).map(
            (entry) => `${nameOf(entry.playerId)} throws away ${entry.thrownAway}`
        )
        const closed = action.metadata?.milestonesClosed ?? []
        if (closed.length > 0) {
            lines.push(
                `No longer to be had: ${list(closed.map((id) => `“${milestoneDefinition(id).name}”`))}`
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
        isPaySalaries(action)
    ) {
        const playerId = action.playerId
        return (action.metadata?.milestones ?? []).map((milestone) => ({ playerId, milestone }))
    }
    return []
}
