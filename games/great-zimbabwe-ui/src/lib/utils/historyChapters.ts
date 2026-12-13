import type { GameAction } from '@tabletop/common'
import {
    isBid,
    isCollectRevenues,
    isCompareMythologies,
    isEndTurn,
    isPassBid,
    isPlaceFirstMonument
} from '@tabletop/great-zimbabwe'
import { actionStory, type Story } from './describe.js'

export enum HistoryPhase {
    Setup = 'setup',
    Generosity = 'generosity',
    Culture = 'culture',
    Revenues = 'revenues'
}

export type HistoryLine = { action: GameAction; story: Story }

export type HistoryBlock = {
    id: string
    playerId?: string
    lines: HistoryLine[]
}

export type HistoryChapter = {
    id: string
    phase: HistoryPhase
    blocks: HistoryBlock[]
}

export type HistoryRound = {
    id: string
    round: number
    chapters: HistoryChapter[]
}

function phaseOf(action: GameAction): HistoryPhase {
    if (isPlaceFirstMonument(action)) return HistoryPhase.Setup
    if (isBid(action) || isPassBid(action)) return HistoryPhase.Generosity
    if (isCollectRevenues(action) || isCompareMythologies(action)) return HistoryPhase.Revenues
    return HistoryPhase.Culture
}

export function historyChapters(actions: readonly GameAction[]): HistoryRound[] {
    const rounds: HistoryRound[] = []
    let turnEnded = false
    for (const action of actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0))) {
        const phase = phaseOf(action)
        let round = rounds.at(-1)
        const chapter = round?.chapters.at(-1)
        const opensRound = phase === HistoryPhase.Generosity && chapter?.phase !== phase
        if (!round || opensRound) {
            const number = phase === HistoryPhase.Setup ? 0 : (round?.round ?? 0) + 1
            round = { id: `round-${number}`, round: number, chapters: [] }
            rounds.push(round)
        }
        let current = round.chapters.at(-1)
        if (!current || current.phase !== phase) {
            current = { id: `${round.id}-${phase}`, phase, blocks: [] }
            round.chapters.push(current)
            turnEnded = false
        }
        if (isEndTurn(action)) {
            turnEnded = true
            continue
        }
        const story = actionStory(action)
        if (story === undefined) continue
        const block = current.blocks.at(-1)
        const playerId = phase === HistoryPhase.Revenues ? undefined : action.playerId
        if (block && block.playerId === playerId && !turnEnded) {
            block.lines.push({ action, story })
        } else {
            current.blocks.push({ id: action.id, playerId, lines: [{ action, story }] })
        }
        turnEnded = false
    }
    return rounds
}
