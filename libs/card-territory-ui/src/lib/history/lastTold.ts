import type { GameAction } from '@tabletop/common'
import { type Phrase, wordsOf } from '../words/phrase.js'
import { historyEntries, type HistoryRules } from './historyEntries.js'

export type Teller = {
    playerName(playerId: string): string
    // An action by itself, from who did it; a turn's, as a line of that turn.
    action(action: GameAction): string | undefined
    step(action: GameAction, turn: readonly GameAction[]): Phrase | undefined
}

// A turn of more steps than this is told by its first and its last two.
const MOST_STEPS = 3

// The last thing that happened, in a line: a turn, over or under way, by every step of it, as its
// powers may each take several actions, or something outside any turn.
export function lastTold(
    actions: readonly GameAction[],
    rules: HistoryRules,
    teller: Teller
): string | undefined {
    for (const entry of historyEntries(actions, rules).toReversed()) {
        if (entry.kind === 'round') continue
        const told =
            entry.kind === 'note' ? teller.action(entry.action) : turnTold(entry.actions, teller)
        if (told) return told
    }
    return undefined
}

function turnTold(turn: readonly GameAction[], teller: Teller): string | undefined {
    const playerId = turn[0]?.playerId
    const steps = turn.flatMap((action) => {
        const step = teller.step(action, turn)
        return step === undefined ? [] : [wordsOf(step)]
    })
    const [first] = steps
    if (playerId === undefined || first === undefined) {
        return turn
            .toReversed()
            .map((action) => teller.action(action))
            .find((told) => told !== undefined)
    }
    const told =
        steps.length > MOST_STEPS
            ? `${first} … then ${steps.slice(-2).join(', then ')}`
            : steps.join(', then ')
    return `${teller.playerName(playerId)} ${told}`
}
