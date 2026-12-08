import { gameCallDescription, gameCallOf, type GameAction } from '@tabletop/common'
import {
    isBeginJourney,
    isPass,
    isPlaceMaster,
    isRecruitStudents,
    type BeginJourney,
    type Discipline
} from '@tabletop/bridges-of-shangri-la'
import { DisciplineNames } from './names.js'

export type ActionIcon = { playerId: string; discipline: Discipline; count: 1 | 2 }

export type ActionDescription =
    | { kind: 'text'; icon?: ActionIcon; text: string; note?: string }
    | { kind: 'migration'; action: BeginJourney }

export type NameOf = (playerId: string) => string

function articleFor(noun: string): string {
    return /^[AEIOU]/.test(noun) ? 'an' : 'a'
}

export function describeAction(action: GameAction, nameOf: NameOf): ActionDescription | undefined {
    const call = gameCallOf(action)
    if (call) {
        return { kind: 'text', text: gameCallDescription(call, nameOf) }
    }
    if (isPlaceMaster(action)) {
        const { masterType } = action.placement
        const name = DisciplineNames[masterType]
        return {
            kind: 'text',
            icon: {
                playerId: action.playerId,
                discipline: masterType,
                count: 1
            },
            text: `installed ${articleFor(name)} ${name} master`
        }
    }
    if (isRecruitStudents(action)) {
        const { masterType } = action.placement
        const name = DisciplineNames[masterType]
        return {
            kind: 'text',
            icon: {
                playerId: action.playerId,
                discipline: masterType,
                count: 2
            },
            text: `recruited ${articleFor(name)} ${name} student`,
            note: action.metadata?.forceSkip ? 'no other master can take one' : undefined
        }
    }
    if (isBeginJourney(action)) {
        return { kind: 'migration', action }
    }
    if (isPass(action)) {
        return {
            kind: 'text',
            text: action.metadata?.recruiting ? 'recruited only one student' : 'passed'
        }
    }
    return undefined
}
