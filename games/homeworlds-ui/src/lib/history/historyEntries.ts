import { assertExists, isCallGameAction, type GameAction } from '@tabletop/common'
import {
    isBuild,
    isCapture,
    isCatastrophe,
    isCreateHomeworld,
    isDiscover,
    isEndTurn,
    isMove,
    isSacrifice,
    isTrade,
    HOMEWORLD_SYSTEM_IDS,
    type PyramidColor,
    type Ship
} from '@tabletop/homeworlds'

type Span = { id: string; firstIndex: number; lastIndex: number }
type Played = Span & { playerId: string; turnEnded: boolean }

// A system named by its star, or as the homeworld of the player its action recorded.
export type SystemName = { kind: 'star'; piece: number } | { kind: 'homeworld'; playerId: string }

export type ActionDetail =
    | { kind: 'homeworld'; stars: number[]; ship: number }
    | { kind: 'build'; piece: number; at: SystemName }
    | { kind: 'move'; ship: number; from: SystemName; to: SystemName; abandoned: boolean }
    | { kind: 'discover'; ship: number; from: SystemName; star: number; abandoned: boolean }
    | { kind: 'capture'; ship: number; fromOwnerId: string; at: SystemName | undefined }
    | { kind: 'trade'; ship: number; piece: number; at: SystemName | undefined }
    | { kind: 'sacrifice'; ship: number; at: SystemName | undefined; abandoned: boolean }
    | {
          kind: 'catastrophe'
          at: SystemName
          color: PyramidColor
          stars: number[]
          ships: Ship[]
          emptied: boolean
          removed: boolean
      }
    | { kind: 'endTurn'; passed: boolean; unused: number }

export type ActionEntry = Played & ActionDetail

// A game called, conceded or ended as stalled.
export type CallEntry = Span & { kind: 'call'; action: GameAction }

export type HistoryEntry = ActionEntry | CallEntry

export function systemName(systemId: number, homeworldOf: string | undefined): SystemName {
    return homeworldOf === undefined
        ? { kind: 'star', piece: systemId }
        : { kind: 'homeworld', playerId: homeworldOf }
}

// Trades and captures recorded by earlier logic name no system, and sacrifices no homeworld owner.
function recordedSystemName(
    systemId: number | undefined,
    homeworldOf: string | undefined
): SystemName | undefined {
    if (systemId === undefined) return undefined
    if (homeworldOf === undefined && HOMEWORLD_SYSTEM_IDS.some((id) => id === systemId)) {
        return undefined
    }
    return systemName(systemId, homeworldOf)
}

// What the action did, and whether the turn ended with it.
function detailOf(action: GameAction): [ActionDetail, boolean] | undefined {
    if (isCreateHomeworld(action)) {
        assertExists(action.metadata, 'A built homeworld records its pieces')
        return [
            {
                kind: 'homeworld',
                stars: action.metadata.starPieces,
                ship: action.metadata.shipPiece
            },
            true
        ]
    }
    if (isBuild(action)) {
        assertExists(action.metadata, 'A build records its piece')
        return [
            {
                kind: 'build',
                piece: action.metadata.piece,
                at: systemName(action.systemId, action.metadata.homeworldOf)
            },
            action.metadata.turnEnded === true
        ]
    }
    if (isMove(action)) {
        assertExists(action.metadata, 'A move records where it left')
        return [
            {
                kind: 'move',
                ship: action.ship,
                from: systemName(action.metadata.fromSystemId, action.metadata.fromHomeworldOf),
                to: systemName(action.systemId, action.metadata.toHomeworldOf),
                abandoned: action.metadata.abandonedStars.length > 0
            },
            action.metadata.turnEnded === true
        ]
    }
    if (isDiscover(action)) {
        assertExists(action.metadata, 'A discovery records its star')
        return [
            {
                kind: 'discover',
                ship: action.ship,
                from: systemName(action.metadata.fromSystemId, action.metadata.fromHomeworldOf),
                star: action.metadata.starPiece,
                abandoned: action.metadata.abandonedStars.length > 0
            },
            action.metadata.turnEnded === true
        ]
    }
    if (isCapture(action)) {
        assertExists(action.metadata, 'A capture records the former owner')
        return [
            {
                kind: 'capture',
                ship: action.ship,
                fromOwnerId: action.metadata.fromOwnerId,
                at: recordedSystemName(action.metadata.systemId, action.metadata.homeworldOf)
            },
            action.metadata.turnEnded === true
        ]
    }
    if (isTrade(action)) {
        assertExists(action.metadata, 'A trade records the new piece')
        return [
            {
                kind: 'trade',
                ship: action.ship,
                piece: action.metadata.piece,
                at: recordedSystemName(action.metadata.systemId, action.metadata.homeworldOf)
            },
            action.metadata.turnEnded === true
        ]
    }
    if (isSacrifice(action)) {
        assertExists(action.metadata, 'A sacrifice records its system')
        return [
            {
                kind: 'sacrifice',
                ship: action.ship,
                at: recordedSystemName(action.metadata.systemId, action.metadata.homeworldOf),
                abandoned: action.metadata.abandonedStars.length > 0
            },
            action.metadata.turnEnded === true
        ]
    }
    if (isCatastrophe(action)) {
        assertExists(action.metadata, 'A catastrophe records what it destroyed')
        const { destroyed } = action.metadata
        return [
            {
                kind: 'catastrophe',
                at: systemName(action.systemId, action.metadata.homeworldOf),
                color: action.color,
                stars: destroyed.stars,
                ships: destroyed.ships,
                emptied: destroyed.systemRemoved && destroyed.stars.length === 0,
                removed: destroyed.systemRemoved
            },
            action.metadata.turnEnded === true
        ]
    }
    if (isEndTurn(action)) {
        assertExists(action.metadata, 'An ended turn records what was left')
        return [
            { kind: 'endTurn', passed: action.metadata.passed, unused: action.metadata.unused },
            true
        ]
    }
    return undefined
}

export function historyEntries(actions: readonly GameAction[]): HistoryEntry[] {
    return actions.flatMap((action, index): HistoryEntry[] => {
        const span = { id: action.id, firstIndex: index, lastIndex: index }
        if (isCallGameAction(action)) return [{ ...span, kind: 'call', action }]
        const described = detailOf(action)
        if (described === undefined || action.playerId === undefined) return []
        const [detail, turnEnded] = described
        return [{ ...span, ...detail, playerId: action.playerId, turnEnded }]
    })
}

// One player's turn: the actions they took, in order, until the turn ended.
export type TurnEntry = {
    id: string
    playerId: string
    firstIndex: number
    lastIndex: number
    steps: ActionEntry[]
    ended: boolean
}

export type TurnOrCall = (TurnEntry & { kind: 'turn' }) | CallEntry

// Whether the turn changed anything on the board to replay: a turn that only passed did not.
export function changesBoard(turn: TurnEntry): boolean {
    return turn.steps.some((step) => step.kind !== 'endTurn')
}

export function turnEntries(entries: readonly HistoryEntry[]): TurnOrCall[] {
    const turns: TurnOrCall[] = []
    for (const entry of entries) {
        if (entry.kind === 'call') {
            turns.push(entry)
            continue
        }
        const last = turns.at(-1)
        if (last && last.kind !== 'call' && !last.ended && last.playerId === entry.playerId) {
            last.steps.push(entry)
            last.lastIndex = entry.lastIndex
            last.ended = entry.turnEnded
        } else {
            turns.push({
                kind: 'turn',
                id: entry.id,
                playerId: entry.playerId,
                firstIndex: entry.firstIndex,
                lastIndex: entry.lastIndex,
                steps: [entry],
                ended: entry.turnEnded
            })
        }
    }
    return turns
}
