import type { GameAction } from '@tabletop/common'
import {
    isAnswerRequest,
    isCollectHarvests,
    isUseHarvest,
    isDigCanal,
    isDissolveBarahshum,
    isEndSettlementTurn,
    isEndStateTurn,
    isFlowWater,
    isGrantPrimogeniture,
    isKeepBarahshum,
    isPassNations,
    isPassSettlement,
    isPayTribute,
    isRaisePrices,
    isRevolt,
    isSkipEridu,
    type KingdomId
} from '@tabletop/ur-1830-bc'
import { describeAction } from './describe.js'

// The record grouped as the rules run: rounds, their phases, and within a phase each player's
// or state's turn, so a turn reads as one entry rather than a run of loose lines.

export enum HistoryPhase {
    Division = 'division',
    Settlement = 'settlement',
    Development = 'development',
    Rain = 'rain'
}

export type HistoryLine = { action: GameAction; text: string }

export type HistoryBlock =
    // Something the rules did by themselves: tribute, the rains, the harvest, prices rising.
    | { kind: 'event'; id: string; lines: HistoryLine[] }
    // Players passing one after another, said once.
    | { kind: 'passes'; id: string; lines: HistoryLine[]; playerIds: string[] }
    // A player's turn, their name said once above what they did.
    | { kind: 'player'; id: string; playerId: string; lines: HistoryLine[] }
    // A state's turn in the development phase, under its monarch.
    | { kind: 'state'; id: string; kingdomId: KingdomId; monarchId?: string; lines: HistoryLine[] }
    // Eridu's diggers, before the states take their turns.
    | { kind: 'eridu'; id: string; lines: HistoryLine[] }
    // The harvest and what each state's monarch did with it, drawn as one table.
    | { kind: 'harvest'; id: string; actions: GameAction[] }

export type HistoryPhaseChapter = { id: string; phase: HistoryPhase; blocks: HistoryBlock[] }
export type HistoryRound = { id: string; round: number; phases: HistoryPhaseChapter[] }

type NameOf = (playerId: string) => string

type Draft =
    | { kind: 'event'; actions: GameAction[] }
    | { kind: 'passes'; actions: GameAction[] }
    | { kind: 'player'; playerId: string; actions: GameAction[]; closed: boolean }
    | { kind: 'state'; kingdomId: KingdomId; actions: GameAction[] }
    | { kind: 'eridu'; actions: GameAction[] }
    | { kind: 'harvest'; actions: GameAction[] }

type DraftPhase = { phase: HistoryPhase; drafts: Draft[] }
type DraftRound = { round: number; phases: DraftPhase[] }

// Steps a state's monarch does not take in its turn: another player answering a request, and
// the owner of Barahshum asked before the turn.
const notTheMonarch = (action: GameAction) =>
    isAnswerRequest(action) || isKeepBarahshum(action) || isDissolveBarahshum(action)

export function historyChapters(actions: readonly GameAction[], nameOf: NameOf): HistoryRound[] {
    const sorted = actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0))
    const rounds: DraftRound[] = [
        { round: 0, phases: [{ phase: HistoryPhase.Division, drafts: [] }] }
    ]
    let order: KingdomId[] = []
    let turn = 0

    const phase = () => rounds.at(-1)!.phases.at(-1)!
    const startPhase = (next: HistoryPhase) =>
        rounds.at(-1)!.phases.push({ phase: next, drafts: [] })
    const last = () => phase().drafts.at(-1)

    function addEvent(action: GameAction) {
        const previous = last()
        if (previous?.kind === 'event') previous.actions.push(action)
        else phase().drafts.push({ kind: 'event', actions: [action] })
    }

    function addPass(action: GameAction) {
        const previous = last()
        if (previous?.kind === 'passes') previous.actions.push(action)
        else phase().drafts.push({ kind: 'passes', actions: [action] })
    }

    function addForPlayer(action: GameAction, playerId: string) {
        const previous = last()
        if (previous?.kind === 'player' && previous.playerId === playerId && !previous.closed) {
            previous.actions.push(action)
        } else {
            phase().drafts.push({ kind: 'player', playerId, actions: [action], closed: false })
        }
    }

    function addForState(action: GameAction) {
        const kingdomId = order[turn]
        const previous = last()
        if (kingdomId === undefined) addEvent(action)
        else if (previous?.kind === 'state' && previous.kingdomId === kingdomId) {
            previous.actions.push(action)
        } else phase().drafts.push({ kind: 'state', kingdomId, actions: [action] })
        if (isEndStateTurn(action) || isRevolt(action)) turn += 1
    }

    for (const action of sorted) {
        if (isGrantPrimogeniture(action) || isRaisePrices(action)) {
            rounds.push({ round: rounds.length, phases: [] })
            startPhase(HistoryPhase.Settlement)
        } else if (isPayTribute(action)) {
            startPhase(HistoryPhase.Development)
            order = action.metadata?.order ?? []
            turn = 0
        } else if (isFlowWater(action) && action.metadata?.started) {
            startPhase(HistoryPhase.Rain)
        }

        const playerId = action.playerId
        const current = phase().phase
        const previous = last()
        // The rains are the phase's heading; the water's course is drawn on the board.
        if (isFlowWater(action)) continue
        if (isCollectHarvests(action)) phase().drafts.push({ kind: 'harvest', actions: [action] })
        else if (isUseHarvest(action) && previous?.kind === 'harvest') {
            previous.actions.push(action)
        } else if (isPassNations(action) || isPassSettlement(action)) addPass(action)
        else if (isEndSettlementTurn(action)) {
            if (previous?.kind === 'player') previous.closed = true
        } else if (current === HistoryPhase.Development && playerId) {
            const eridu = (isDigCanal(action) && action.crewId === undefined) || isSkipEridu(action)
            if (eridu) phase().drafts.push({ kind: 'eridu', actions: [action] })
            else addForState(action)
        } else if (playerId) addForPlayer(action, playerId)
        else addEvent(action)
    }

    return rounds
        .map((round) => ({
            id: `round-${round.round}`,
            round: round.round,
            phases: round.phases
                .map((chapter, index) => ({
                    id: `round-${round.round}-${index}-${chapter.phase}`,
                    phase: chapter.phase,
                    blocks: chapter.drafts
                        .map((draft) => written(draft, nameOf))
                        .filter((block) => block !== undefined)
                }))
                .filter((chapter) => chapter.blocks.length > 0)
        }))
        .filter((round) => round.phases.length > 0)
}

function written(draft: Draft, nameOf: NameOf): HistoryBlock | undefined {
    const [first] = draft.actions
    if (!first) return undefined
    const id = first.id
    const lines = (actor?: string) =>
        draft.actions.flatMap((action) => {
            const text = describeAction(action, nameOf, { actor })
            return text ? [{ action, text }] : []
        })

    switch (draft.kind) {
        case 'harvest':
            return { kind: 'harvest', id, actions: draft.actions }
        case 'event':
        case 'eridu': {
            const written = lines()
            return written.length > 0 ? { kind: draft.kind, id, lines: written } : undefined
        }
        case 'passes': {
            const playerIds = draft.actions.flatMap((action) =>
                action.playerId ? [action.playerId] : []
            )
            return { kind: 'passes', id, lines: lines(), playerIds }
        }
        case 'player': {
            const written = lines(draft.playerId)
            return written.length > 0
                ? { kind: 'player', id, playerId: draft.playerId, lines: written }
                : undefined
        }
        case 'state': {
            const monarchId = draft.actions.find(
                (action) => action.playerId && !notTheMonarch(action)
            )?.playerId
            const written = lines(monarchId)
            const ended = draft.actions.find(isEndStateTurn)
            // A turn in which the state did nothing still has its card, said so.
            if (written.length === 0 && ended) written.push({ action: ended, text: 'Did nothing' })
            return { kind: 'state', id, kingdomId: draft.kingdomId, monarchId, lines: written }
        }
    }
}
