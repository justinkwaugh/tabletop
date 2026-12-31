import type { GameAction } from '@tabletop/common'

// A colour's turn: every action from its first to its last, which grows as it is played.
export type TurnEntry = {
    kind: 'turn'
    id: string
    factionId: number
    // Positions in the action list, for replaying the turn.
    firstIndex: number
    lastIndex: number
    actions: GameAction[]
    ended: boolean
}

// Something outside any turn, such as the bids for turn order.
export type NoteEntry = { kind: 'note'; id: string; index: number; action: GameAction }

// The start of a round: each colour takes one turn a round.
export type RoundEntry = { kind: 'round'; id: string; round: number }

export type HistoryEntry = TurnEntry | NoteEntry | RoundEntry

// What a title tells its history: which actions make up a turn and for which colour, whether
// an action ends its turn (without it, a turn ends where the next colour acts, the last one once
// another colour is to play), and whether an action changed the board, so its turn, or its own
// line outside any turn, replays.
export type HistoryRules = {
    isTurnAction(action: GameAction): boolean
    factionOf(action: GameAction): number | undefined
    endsTurn?(action: GameAction): boolean
    toPlay?: number
    changesBoard(action: GameAction): boolean
}

// The history in order, oldest first: turns, each round opened by a divider, and the notes
// between. A round starts with the first turn and again whenever a colour that has already
// taken a turn this round starts another.
export function historyEntries(
    actions: readonly GameAction[],
    rules: HistoryRules
): HistoryEntry[] {
    const entries: HistoryEntry[] = []
    let open: TurnEntry | undefined
    let round = 0
    let playedThisRound = new Set<number>()
    actions.forEach((action, index) => {
        const factionId = rules.factionOf(action)
        if (factionId === undefined || !rules.isTurnAction(action)) {
            entries.push({ kind: 'note', id: action.id, index, action })
            return
        }
        if (open && open.factionId !== factionId) {
            if (!rules.endsTurn) open.ended = true
            open = undefined
        }
        if (!open) {
            if (round === 0 || playedThisRound.has(factionId)) {
                round += 1
                playedThisRound = new Set()
                entries.push({ kind: 'round', id: `round-${round}`, round })
            }
            playedThisRound.add(factionId)
            open = {
                kind: 'turn',
                id: action.id,
                factionId,
                firstIndex: index,
                lastIndex: index,
                actions: [],
                ended: false
            }
            entries.push(open)
        }
        open.actions.push(action)
        open.lastIndex = index
        if (rules.endsTurn?.(action)) {
            open.ended = true
            open = undefined
        }
    })
    if (open && !rules.endsTurn && open.factionId !== rules.toPlay) open.ended = true
    return entries
}

// Whether a turn did something on the board to replay.
export function changesBoard(entry: TurnEntry, rules: HistoryRules): boolean {
    return entry.actions.some((action) => rules.changesBoard(action))
}

// The history as the panel lists it, newest first: each round under its heading, its own
// entries newest first, and what came before the first turn (the bids for turn order, the
// first pyramids) under its own.
export type HistorySection = { id: string; title: string; entries: (TurnEntry | NoteEntry)[] }

export function historySections(entries: readonly HistoryEntry[]): HistorySection[] {
    const sections: HistorySection[] = []
    let current: HistorySection | undefined
    for (const entry of entries) {
        if (entry.kind === 'round') {
            current = { id: entry.id, title: `Round ${entry.round}`, entries: [] }
            sections.push(current)
            continue
        }
        if (!current) {
            current = { id: 'setup', title: 'Setting up', entries: [] }
            sections.push(current)
        }
        current.entries.push(entry)
    }
    return sections
        .map((section) => ({ ...section, entries: section.entries.toReversed() }))
        .toReversed()
}
