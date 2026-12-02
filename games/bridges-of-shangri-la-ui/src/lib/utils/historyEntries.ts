import { isCallGameAction, type GameAction } from '@tabletop/common'
import { isPlaceMaster } from '@tabletop/bridges-of-shangri-la'
import { describeAction, type ActionDescription, type NameOf } from './describeAction.js'

export type HistoryLine = { action: GameAction; line: ActionDescription }

export type HistoryTurn = {
    key: string
    playerId: string
    deployment: boolean
    lines: HistoryLine[]
    lastAt?: Date
}

export function historyTurns(
    actions: readonly GameAction[],
    deploymentPlacements: number,
    nameOf: NameOf
): HistoryTurn[] {
    const turns: HistoryTurn[] = []
    for (const action of actions) {
        const line = isCallGameAction(action) ? undefined : describeAction(action, nameOf)
        if (!line || !action.playerId) {
            continue
        }
        const deployment =
            action.index !== undefined &&
            action.index < deploymentPlacements &&
            isPlaceMaster(action)
        const latest = turns.at(-1)
        if (latest && latest.playerId === action.playerId && !latest.deployment) {
            latest.lines.push({ action, line })
            latest.lastAt = action.createdAt
        } else {
            turns.push({
                key: action.id,
                playerId: action.playerId,
                deployment,
                lines: [{ action, line }],
                lastAt: action.createdAt
            })
        }
    }
    return turns
}
