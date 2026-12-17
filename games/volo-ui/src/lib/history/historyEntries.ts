import {
    isCallGameAction,
    type AxialCoordinates,
    type CallGameAction,
    type GameAction
} from '@tabletop/common'
import {
    flightTargets,
    isAddBird,
    isFly,
    isKeepRegion,
    isPass,
    type BoardBird
} from '@tabletop/volo'

type Span = { id: string; firstIndex: number; lastIndex: number; playerId: string }

// What a move's region choice cleared, folded into the move that made the regions.
type Cleared = { cleared?: BoardBird[]; kept?: AxialCoordinates }
// The player this entry's end passed over, who could not act, so the mover goes again.
type Passed = { passedPlayerId?: string }

export type AddEntry = Span &
    Cleared &
    Passed & { kind: 'add'; birdId: number; coords: AxialCoordinates }

export type FlyEntry = Span &
    Cleared &
    Passed & {
        kind: 'fly'
        birdIds: number[]
        from: AxialCoordinates[]
        to: AxialCoordinates[]
        direction: number
    }

// A region choice whose move is not in the list (history may start between them).
export type KeepEntry = Span &
    Passed & { kind: 'keep'; cleared: BoardBird[]; kept: AxialCoordinates }

export type PassEntry = Span & Passed & { kind: 'pass' }

export type PlayerEntry = AddEntry | FlyEntry | KeepEntry | PassEntry

// A call, a concession or a stall ends the game with a system action of its own.
export type CallEntry = {
    kind: 'call'
    id: string
    firstIndex: number
    lastIndex: number
    action: CallGameAction
}

export type HistoryEntry = PlayerEntry | CallEntry

// A move and the region choice after it make one entry.
export function historyEntries(actions: readonly GameAction[]): HistoryEntry[] {
    const entries: HistoryEntry[] = []
    actions.forEach((action, index) => {
        const span = { id: action.id, firstIndex: index, lastIndex: index }
        if (isCallGameAction(action)) {
            entries.push({ kind: 'call', ...span, action })
            return
        }
        if (isAddBird(action)) {
            const metadata = action.metadata
            if (metadata === undefined) throw Error('An added bird records its number')
            entries.push({
                kind: 'add',
                ...span,
                playerId: action.playerId,
                birdId: metadata.birdId,
                coords: action.coords,
                passedPlayerId: metadata.passedPlayerId
            })
            return
        }
        if (isFly(action)) {
            const metadata = action.metadata
            if (metadata === undefined) throw Error('A flight records its birds')
            entries.push({
                kind: 'fly',
                ...span,
                playerId: action.playerId,
                birdIds: metadata.birdIds,
                from: action.line,
                to: flightTargets(action),
                direction: action.direction,
                passedPlayerId: metadata.passedPlayerId
            })
            return
        }
        if (isKeepRegion(action)) {
            const metadata = action.metadata
            if (metadata === undefined) throw Error('A kept region records the birds cleared')
            const last = entries.at(-1)
            if (
                (last?.kind === 'add' || last?.kind === 'fly') &&
                last.playerId === action.playerId &&
                last.cleared === undefined
            ) {
                entries[entries.length - 1] = {
                    ...last,
                    lastIndex: index,
                    cleared: metadata.removed,
                    kept: action.coords,
                    passedPlayerId: metadata.passedPlayerId
                }
                return
            }
            entries.push({
                kind: 'keep',
                ...span,
                playerId: action.playerId,
                cleared: metadata.removed,
                kept: action.coords,
                passedPlayerId: metadata.passedPlayerId
            })
            return
        }
        if (isPass(action)) {
            entries.push({
                kind: 'pass',
                ...span,
                playerId: action.playerId,
                passedPlayerId: action.metadata?.passedPlayerId
            })
        }
    })
    return entries
}
