import { assertExists, isCallGameAction, type GameAction } from '@tabletop/common'
import {
    houseColor,
    isDrawLine,
    isRemoveHouse,
    type Building,
    type Cell,
    type EdgeId,
    type HouseColor
} from '@tabletop/streetcar-suburb'

type Span = { id: string; firstIndex: number; lastIndex: number }

export type Step =
    | { kind: 'line'; edge: EdgeId }
    | { kind: 'house'; cell: Cell; color: HouseColor; built: Building[] }

// A turn's lines and the house taken, in the order played. A list can start partway through a
// turn, so an entry is whatever run of one player's actions it holds.
export type TurnEntry = Span & { kind: 'turn'; playerId: string; steps: Step[] }

export type CallEntry = Span & { kind: 'call'; action: GameAction }

export type HistoryEntry = TurnEntry | CallEntry

export function historyEntries(actions: readonly GameAction[]): HistoryEntry[] {
    const entries: HistoryEntry[] = []
    actions.forEach((action, index) => {
        let step: Step | undefined
        if (isDrawLine(action)) {
            step = { kind: 'line', edge: action.edge }
        } else if (isRemoveHouse(action)) {
            assertExists(action.metadata, 'A taken house records which it was')
            step = {
                kind: 'house',
                cell: action.cell,
                color: houseColor(action.metadata.houseId),
                built: action.metadata.built
            }
        } else if (isCallGameAction(action)) {
            entries.push({
                id: action.id,
                firstIndex: index,
                lastIndex: index,
                kind: 'call',
                action
            })
            return
        }
        if (step === undefined || action.playerId === undefined) return
        const last = entries.at(-1)
        if (
            last?.kind === 'turn' &&
            last.playerId === action.playerId &&
            last.lastIndex === index - 1
        ) {
            last.steps.push(step)
            last.lastIndex = index
            return
        }
        entries.push({
            id: action.id,
            firstIndex: index,
            lastIndex: index,
            kind: 'turn',
            playerId: action.playerId,
            steps: [step]
        })
    })
    return entries
}
