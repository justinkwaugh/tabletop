import type { GameAction } from '@tabletop/common'
import {
    isBeginJourney,
    isPlaceMaster,
    isRecruitStudents,
    MigrationOutcome,
    type Placement
} from '@tabletop/bridges-of-shangri-la'

export type CrossingMark = { from: number; to: number; playerId: string }
export type BoardMarks = { slots: Placement[]; crossings: CrossingMark[] }

export function marksOf(actions: readonly GameAction[]): BoardMarks {
    const slots = new Map<string, Placement>()
    const crossings: CrossingMark[] = []
    const mark = (placement: Placement) =>
        slots.set(`${placement.village}-${placement.masterType}`, placement)
    for (const action of actions) {
        if (isPlaceMaster(action) || isRecruitStudents(action)) {
            mark(action.placement)
        } else if (isBeginJourney(action)) {
            crossings.push({ from: action.from, to: action.to, playerId: action.playerId })
            for (const migrant of action.metadata?.migrants ?? []) {
                if (migrant.outcome !== MigrationOutcome.Returns) {
                    mark({ village: action.to, masterType: migrant.discipline })
                }
            }
        }
    }
    return { slots: [...slots.values()], crossings }
}

export function actionsSinceOwn(
    actions: readonly GameAction[],
    playerId: string | undefined
): GameAction[] {
    if (!playerId) {
        return actions.slice(-1)
    }
    const own = actions.findLastIndex((action) => action.playerId === playerId)
    return actions.slice(own + 1)
}
