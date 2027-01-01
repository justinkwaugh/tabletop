import { RecordedHistory, type GameAction, type GameState } from '@tabletop/common'
import type { Space } from '@tabletop/card-territory'
import type { PieceRules, TableBoard, TablePyramid } from './tableBoard.js'

type Board = TableBoard
type Pyramid = TablePyramid

// What a title tells the marks of its turns: the colour an action is taken for, if any, and
// whether it ends a turn. A title without an action that ends turns has a turn end where the
// next colour acts, the last one once another colour is to play.
export type TurnRules = {
    factionOf(action: GameAction): number | undefined
    endsTurn?(action: GameAction): boolean
    toPlay?: number
}

// The colour an action was taken for: the one it names, where a player may have several, or its
// player's.
export function actionFaction(
    action: GameAction,
    factions: readonly { readonly id: number; readonly playerId: string }[]
): number | undefined {
    if ('factionId' in action && typeof action.factionId === 'number') return action.factionId
    return factions.find((faction) => faction.playerId === action.playerId)?.id
}

// A finished turn: the colour that took it, and the board before and after.
export type TurnChange = {
    factionId: number
    before: Board
    after: Board
    // Which of the turns marked it is, from 0 for the oldest.
    age: number
}

// A turn's actions, from the first to its End turn.
type TurnSpan = { factionId: number; first: number; last: number }

export function finishedTurns(actions: readonly GameAction[], rules: TurnRules): TurnSpan[] {
    const turns: TurnSpan[] = []
    let open: TurnSpan | undefined
    actions.forEach((action, index) => {
        const factionId = rules.factionOf(action)
        if (factionId === undefined) return
        if (open?.factionId !== factionId) {
            if (open && !rules.endsTurn) turns.push(open)
            open = { factionId, first: index, last: index }
        }
        open.last = index
        if (rules.endsTurn?.(action)) {
            turns.push(open)
            open = undefined
        }
    })
    if (open && !rules.endsTurn && open.factionId !== rules.toPlay) turns.push(open)
    return turns
}

// The finished turns to mark: every one since the viewer's own colours last took a turn (or, for
// a viewer with none, since the colour now to play last did), no more than `limit` of them.
export function recentTurns<T extends GameState>(
    state: T,
    actions: readonly GameAction[],
    mine: ReadonlySet<number>,
    limit: number,
    rules: TurnRules & { boardOf(state: T): Board }
): TurnChange[] {
    const turns = finishedTurns(actions, rules)
    const own = mine.size > 0 ? mine : new Set(rules.toPlay === undefined ? [] : [rules.toPlay])
    const lastOwn = turns.findLastIndex((turn) => own.has(turn.factionId))
    const chosen = turns.slice(lastOwn + 1).slice(-limit)
    const first = chosen[0]
    if (first === undefined) return []
    const transitions = new RecordedHistory(state, actions.slice(first.first)).select((recorded) =>
        rules.boardOf(recorded)
    )
    return chosen.flatMap((turn, age) => {
        const before = transitions.get(actions[turn.first]?.id ?? '')?.before
        const after = transitions.get(actions[turn.last]?.id ?? '')?.after
        return before && after ? [{ factionId: turn.factionId, before, after, age }] : []
    })
}

// What a mark is drawn round, and in whose colour.
export type PieceMark = {
    pieceId: number
    factionId: number
    age: number
    // A pyramid grown or shrunk where it stands: swapped for one of its colour's in another size.
    resized?: 'grown' | 'shrunk'
}
export type GhostMark = {
    pyramid: Pyramid
    board: Board
    factionId: number
    age: number
    // Taken off the board, rather than moved away.
    removed: boolean
}
export type SpaceMark = Space & { factionId: number; age: number }

export type LastTurnMarks = {
    // Pyramids a turn added, moved, turned or resized, where they still stand.
    pieces: PieceMark[]
    // Where a pyramid stood before a turn moved, resized or removed it, and nothing it left
    // in its place stands there now.
    ghosts: GhostMark[]
    // Territories a turn laid, changed or moved, where they still lie.
    laid: SpaceMark[]
    // Spaces a turn emptied of their territory, still empty.
    emptied: SpaceMark[]
    // How many turns are marked: the latest has age turns - 1.
    turns: number
}

export const NO_MARKS: LastTurnMarks = { pieces: [], ghosts: [], laid: [], emptied: [], turns: 0 }

function key(space: Space): string {
    return `${space.x},${space.y}`
}

function samePlace(a: Space, b: Space): boolean {
    return a.x === b.x && a.y === b.y
}

// The marks of the turns given, oldest first, on the board as it is now. A mark stays only
// while what it marks is as its turn left it:
// - a pyramid's mark goes once it moves, turns, changes size or leaves, the turn being played
//   included; a later turn that changes it marks it afresh;
// - a pyramid keeps one ghost, where it last left from, gone once it stands there again;
// - a territory's mark goes once its card changes or goes, and an emptied space's once a card
//   lies there again.
// Pyramid ids come back from the stash, so a pyramid is followed from turn to turn only while it
// stays on the board: one destroyed and another of the same size made later are two pyramids.
export function lastTurnMarks(
    turns: readonly TurnChange[],
    now: Board,
    pieces: PieceRules
): LastTurnMarks {
    const marked = new Map<number, PieceMark>()
    const ghosts = new Map<number, GhostMark>()
    const laid = new Map<string, SpaceMark>()
    const emptied = new Map<string, SpaceMark>()
    // Ghosts of pyramids no longer followed, which nothing can replace.
    const leftBehind: GhostMark[] = []
    const standing = new Map(now.pyramids.map((pyramid) => [pyramid.id, pyramid]))
    const lying = new Map(now.territories.map((territory) => [key(territory), territory]))

    for (const { factionId, before, after, age } of turns) {
        const was = new Map(before.pyramids.map((pyramid) => [pyramid.id, pyramid]))
        const is = new Map(after.pyramids.map((pyramid) => [pyramid.id, pyramid]))
        const arrivedAt = new Set<string>()
        // The pyramids the turn took off the board, by the space they left.
        const removedAt = new Map<string, Pyramid[]>()
        for (const pyramid of before.pyramids) {
            if (!is.has(pyramid.id)) {
                removedAt.set(key(pyramid), [...(removedAt.get(key(pyramid)) ?? []), pyramid])
            }
        }
        for (const pyramid of after.pyramids) {
            const old = was.get(pyramid.id)
            if (old && samePlace(old, pyramid) && old.facing === pyramid.facing) continue
            marked.delete(pyramid.id)
            const still = standing.get(pyramid.id)
            if (still && samePlace(still, pyramid) && still.facing === pyramid.facing) {
                const swapped = old
                    ? undefined
                    : removedAt
                          .get(key(pyramid))
                          ?.find(
                              (gone) =>
                                  pieces.factionOf(gone.id) === pieces.factionOf(pyramid.id) &&
                                  pieces.sizeOf(gone.id) !== pieces.sizeOf(pyramid.id)
                          )
                marked.set(pyramid.id, {
                    pieceId: pyramid.id,
                    factionId,
                    age,
                    ...(swapped && {
                        resized:
                            pieces.sizeOf(pyramid.id) > pieces.sizeOf(swapped.id)
                                ? 'grown'
                                : 'shrunk'
                    })
                })
            }
            if (!old) {
                // A new pyramid on a reused id: the ghost of the one before it stays.
                const earlier = ghosts.get(pyramid.id)
                if (earlier) leftBehind.push(earlier)
                ghosts.delete(pyramid.id)
            }
            if (!old || !samePlace(old, pyramid)) arrivedAt.add(key(pyramid))
        }
        for (const pyramid of before.pyramids) {
            const next = is.get(pyramid.id)
            if (next && samePlace(next, pyramid)) continue
            if (!next) marked.delete(pyramid.id)
            // A pyramid resized or replaced where it stood is marked where it stands now.
            if (!next && arrivedAt.has(key(pyramid))) {
                ghosts.delete(pyramid.id)
                continue
            }
            ghosts.set(pyramid.id, { pyramid, board: before, factionId, age, removed: !next })
        }

        const cardWas = new Map(before.territories.map((territory) => [key(territory), territory]))
        for (const territory of after.territories) {
            const old = cardWas.get(key(territory))
            if (old?.cardId === territory.cardId) continue
            if (lying.get(key(territory))?.cardId === territory.cardId) {
                laid.set(key(territory), { x: territory.x, y: territory.y, factionId, age })
                emptied.delete(key(territory))
            }
        }
        const cardIs = new Set(after.territories.map(key))
        for (const territory of before.territories) {
            if (cardIs.has(key(territory)) || lying.has(key(territory))) continue
            emptied.set(key(territory), { x: territory.x, y: territory.y, factionId, age })
            laid.delete(key(territory))
        }
    }

    // A ghost where the same pyramid stands again marks nothing.
    for (const [pieceId, ghost] of ghosts) {
        const still = standing.get(pieceId)
        if (still && samePlace(still, ghost.pyramid)) ghosts.delete(pieceId)
    }
    return {
        pieces: [...marked.values()],
        ghosts: [...leftBehind, ...ghosts.values()],
        laid: [...laid.values()],
        emptied: [...emptied.values()],
        turns: turns.length
    }
}
