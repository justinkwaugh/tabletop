import type { Phase } from '@tabletop/roads-and-boats'
import { gathered, type Deed } from './deeds.js'
import type { HistoryEntry } from './historyEntries.js'

// A reader goes through what happened phase by phase, or line by line. What stands alone in its
// entry is read either way.
export enum Reading {
    Phases = 'phases',
    Lines = 'lines'
}

// What the history tells that the map can show.
export type HistoryLine = {
    readonly key: string
    readonly turn?: number
    readonly phase?: Phase
    readonly entry: HistoryEntry
    readonly deed?: Deed
    readonly reading?: Reading
    readonly actionIds: readonly string[]
}

// The first action stays when a deed grows, so its line is known again.
export function deedKey({ kind, actionIds }: Deed): string {
    return `${kind} ${actionIds[0]}`
}

export function linesOf(entries: readonly HistoryEntry[]): HistoryLine[] {
    const lines: HistoryLine[] = []
    let turn: number | undefined
    for (const entry of entries) {
        if (entry.kind === 'turn') ({ turn } = entry)
        else if (entry.kind === 'work') {
            const { phase } = entry
            const deeds = gathered(entry.deeds)
            const isAlone = deeds.length === 1
            if (!isAlone) {
                const actionIds = deeds.flatMap((deed) => deed.actionIds)
                const reading = Reading.Phases
                lines.push({ key: entry.id, turn, phase, entry, reading, actionIds })
            }
            for (const deed of deeds) {
                lines.push({
                    key: deedKey(deed),
                    turn,
                    phase,
                    entry,
                    deed,
                    ...(isAlone ? {} : { reading: Reading.Lines }),
                    actionIds: deed.actionIds
                })
            }
        } else if (entry.actionIds) {
            lines.push({ key: entry.id, turn, entry, actionIds: entry.actionIds })
        }
    }
    return lines
}
