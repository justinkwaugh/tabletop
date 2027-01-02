import type { GameAction } from '@tabletop/common'
import type { CoinFace } from '../board/icons.js'
import type { Phrase } from '../words/phrase.js'
import { historyEntries, type HistoryRules } from './historyEntries.js'

export type ToldStep = { step: Phrase; coins: readonly CoinFace[] }
// A turn by its steps, as the history lists them: all of them, or a long one's first and last two
// (`shortened`).
export type TurnTold = { factionId: number; steps: readonly ToldStep[]; shortened: boolean }

export type Teller = {
    // An action by itself, from who did it; a turn's, as a line of that turn, with its coins.
    action(action: GameAction): string | undefined
    step(action: GameAction, turn: readonly GameAction[]): Phrase | undefined
    coins(action: GameAction): readonly CoinFace[]
}

const MOST_STEPS = 3

// The last thing that happened: a turn, over or under way, by every step of it, as its powers may
// each take several actions, or something outside any turn, in words.
export function lastTold(
    actions: readonly GameAction[],
    rules: HistoryRules,
    teller: Teller
): string | TurnTold | undefined {
    for (const entry of historyEntries(actions, rules).toReversed()) {
        if (entry.kind === 'round') continue
        const told =
            entry.kind === 'note'
                ? teller.action(entry.action)
                : turnTold(entry.factionId, entry.actions, teller)
        if (told) return told
    }
    return undefined
}

function turnTold(
    factionId: number,
    turn: readonly GameAction[],
    teller: Teller
): string | TurnTold | undefined {
    const steps = turn.flatMap((action): ToldStep[] => {
        const step = teller.step(action, turn)
        return step === undefined ? [] : [{ step, coins: teller.coins(action) }]
    })
    if (steps.length === 0) {
        return turn
            .toReversed()
            .map((action) => teller.action(action))
            .find((told) => told !== undefined)
    }
    const shortened = steps.length > MOST_STEPS
    return {
        factionId,
        steps: shortened ? [...steps.slice(0, 1), ...steps.slice(-2)] : steps,
        shortened
    }
}
