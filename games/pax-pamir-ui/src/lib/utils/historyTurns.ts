import type { GameAction } from '@tabletop/common'
import {
    isAnswerPlayer,
    isChooseLoyalty,
    isEndTurn,
    isPlaceUnit,
    isRefreshMarket,
    type Connection
} from '@tabletop/pax-pamir'
import { actionStory, listed, type Story } from './describe.js'

export type HistoryLine = { action: GameAction; story: Story }

export type HistoryBlock = {
    id: string
    // Whose turn it is; the game's own steps stand between turns.
    playerId?: string
    lines: HistoryLine[]
}

// Roads built one after another are told in one line.
function joined(previous: HistoryLine | undefined, action: GameAction): Story | undefined {
    if (!isPlaceUnit(action) || action.connection === undefined || action.moved) return undefined
    const before = previous?.action
    if (!previous || !isPlaceUnit(before) || before.moved) return undefined
    if (before.connection === undefined || before.playerId !== action.playerId) return undefined
    const built = previous.story.main.flatMap((part): Connection[] =>
        typeof part === 'object' && 'road' in part ? [part.road] : []
    )
    return {
        ...previous.story,
        main: ['Built roads, ', ...listed([...built, action.connection].map((road) => [{ road }]))]
    }
}

export function historyTurns(actions: readonly GameAction[]): HistoryBlock[] {
    const blocks: HistoryBlock[] = []
    let turnEnded = true
    for (const action of actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0))) {
        if (isChooseLoyalty(action)) continue
        const story = actionStory(action)
        // An answer belongs to the turn of the player who asked, as do choices others are put to.
        const block = blocks.at(-1)
        if (story) {
            const inTurn = block?.playerId !== undefined && !turnEnded
            const line = { action, story }
            const road = inTurn ? joined(block.lines.at(-1), action) : undefined
            if (inTurn && road) block.lines[block.lines.length - 1] = { action, story: road }
            else if (inTurn) block.lines.push(line)
            else if (action.playerId && !isAnswerPlayer(action) && !isEndTurn(action)) {
                blocks.push({ id: action.id, playerId: action.playerId, lines: [line] })
                turnEnded = false
            } else blocks.push({ id: action.id, lines: [line] })
        }
        // What a player gives up to their limits after End turn is still of that turn.
        if (isRefreshMarket(action)) turnEnded = true
    }
    return blocks
}
