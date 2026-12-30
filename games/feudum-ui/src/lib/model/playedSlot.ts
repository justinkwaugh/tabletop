import type { GameAction } from '@tabletop/common'
import {
    cardTurnSeat,
    currentFollowUp,
    isAdvanceTurn,
    isMove,
    isPlaceDisc,
    MachineState,
    type ActionCardKind,
    type HydratedFeudumGameState
} from '@tabletop/feudum'
import type { BoardChip } from './boardOffer.js'
import type { ShovelsChip } from './keepWritsDraft.svelte.js'
import type { DejaVuChip, TurnPrimary } from './turnDraft.svelte.js'

export const SlotGap = 4
export const HandCardWidth = 77
/** R-3.10.2 */
export interface KeepChipSize {
    readonly size: number
    readonly iron: number
    readonly apart: number
}
export const KeepChips = {
    desk: { size: 34, iron: 26, apart: 24 },
    phone: { size: 44, iron: 26, apart: 27 },
    sideways: { size: 30, iron: 18, apart: 0 }
} as const satisfies Record<string, KeepChipSize>
/** R-4.4-H1 */
export const ShortChipIron = 0.55
export const SidewaysCardWidth = 48
export const AnswerCardInset = 8
/** In px past the card's edge. */
const AnswerRing = 7
export const AnswerCardRoom = SidewaysCardWidth + AnswerRing

/** R-3.2, R-1.1, R-3.10.2, R-3.7.1, R-4.6.3, R-3.15.2 */
export interface PlayedControls {
    readonly dejaVu?: DejaVuChip
    readonly forfeit?: string
    readonly send?: TurnPrimary
    readonly markers?: { readonly left: number }
    /** R-3.11 */
    readonly haul?: BoardChip
    readonly shovels?: ShovelsChip
    readonly steps?: { readonly allowance: number; readonly left: number }
    /** R-4.6.3 */
    readonly goods?: { readonly most: number; readonly bought: number }
    readonly done?: string
    readonly doneReady?: true
}

/** In px. */
export const CardPeek = 20

export const slotWidthOf = (cards: readonly { readonly over: boolean }[], lapped: boolean) =>
    cards
        .slice(1)
        .reduce(
            (width, { over }) => width + (over || lapped ? CardPeek : HandCardWidth + SlotGap * 2),
            HandCardWidth
        )

/** R-3.15 */
export interface PlayedFace {
    readonly kind: ActionCardKind
    readonly replayedKind?: ActionCardKind
}

export interface SlotCard {
    /** A replayed card may be the turn's first card again, so the kind alone names none. */
    readonly key: string
    readonly kind: ActionCardKind
    readonly done: boolean
    readonly active: boolean
    /** R-3.15 */
    readonly over: boolean
}

export interface TurnCards {
    /** R-3.3 */
    readonly finished?: PlayedFace
    readonly current?: PlayedFace
    /** R-3.7.5 */
    readonly moveDone?: true
}

function turnActionsOf(
    { turnManager, actionCount }: HydratedFeudumGameState,
    playerId: string,
    actions: readonly GameAction[]
): GameAction[] {
    const start = turnManager.currentTurn()?.start ?? actionCount
    return actions.filter(
        ({ playerId: by, index = -1 }) => by === playerId && index >= start && index < actionCount
    )
}

/** R-3.3 */
function declaredTwo(
    state: HydratedFeudumGameState,
    playerId: string,
    actions: readonly GameAction[]
): boolean {
    return turnActionsOf(state, playerId, actions).some(
        (action) => 'secondCard' in action && action.secondCard === true
    )
}

/** R-3.7.5 The seat's own, or the step the game takes unasked. */
export const answersVoyage = (action: GameAction): boolean =>
    isPlaceDisc(action) && action.metadata?.disc === 'voyage'

/** R-3.7.5 */
function voyageFollows(
    state: HydratedFeudumGameState,
    playerId: string,
    actions: readonly GameAction[]
): boolean {
    const turnActions = turnActionsOf(state, playerId, actions)
    return (
        currentFollowUp(state)?.kind === 'voyage' ||
        turnActions.findLastIndex(answersVoyage) > turnActions.findLastIndex(isMove)
    )
}

/**
 * Read from the state and the turn's Actions alone, so a reload and History View tell them as play
 * does.
 */
export function turnCardsOf(
    state: HydratedFeudumGameState,
    playerId: string,
    actions: readonly GameAction[],
    { played: justPlayed = false }: { readonly played?: boolean } = {}
): TurnCards {
    const { turn } = state.flow
    if (!turn || cardTurnSeat(state) !== playerId) {
        return {}
    }
    const { played } = state.getPlayerState(playerId)
    const last = played.at(-1)
    const opening = state.machineState === MachineState.PlayingCards && !justPlayed
    if (!last || (opening && !turn.secondCard)) {
        return {}
    }
    if (opening) {
        return { finished: last }
    }
    // R-3.3 The flag is down once the second card is played, so the turn's Actions tell of the
    // first.
    const first =
        !turn.secondCard && declaredTwo(state, playerId, actions) ? played.at(-2) : undefined
    const moves = (last.replayedKind ?? last.kind) === 'move'
    const moveDone = !justPlayed && moves && voyageFollows(state, playerId, actions)
    return {
        current: last,
        ...(first ? { finished: first } : {}),
        ...(moveDone ? { moveDone: true } : {})
    }
}

export function slotCardsOf(
    { finished, current, moveDone }: TurnCards,
    {
        picked,
        waiting,
        passing
    }: { picked?: PlayedFace; waiting?: ActionCardKind; passing: boolean }
): readonly SlotCard[] {
    const cardsOf = (card: PlayedFace | undefined, done: boolean, active: boolean): SlotCard[] => {
        if (!card) {
            return []
        }
        const { kind, replayedKind } = card
        return [
            { key: kind, kind, done, active: active && !replayedKind, over: false },
            ...(replayedKind
                ? [{ key: `replay:${replayedKind}`, kind: replayedKind, done, active, over: true }]
                : [])
        ]
    }
    return [
        ...cardsOf(finished, true, false),
        ...cardsOf(picked ?? current, passing || moveDone === true, true),
        ...cardsOf(waiting && { kind: waiting }, false, false)
    ]
}

export interface WatchedSlot {
    readonly playerId: string
    readonly cards: readonly SlotCard[]
}

export interface TableSlot extends WatchedSlot {
    readonly own: boolean
}

export interface PlayedStep {
    readonly from?: HydratedFeudumGameState
    readonly to: HydratedFeudumGameState
    readonly action: GameAction
}

const playedBy = (state: HydratedFeudumGameState | undefined, playerId: string): number =>
    state?.findPlayerState(playerId)?.played.length ?? 0

export function playsACard({ from, to }: PlayedStep): boolean {
    const seat = cardTurnSeat(to)
    return seat !== undefined && playedBy(to, seat) > playedBy(from, seat)
}

/**
 * R-X.1 From the state and the turn's Actions alone, so nothing picked and not sent is ever here.
 */
export function watchedSlotOf(
    state: HydratedFeudumGameState,
    viewerId: string | undefined,
    actions: readonly GameAction[]
): WatchedSlot | undefined {
    const playerId = cardTurnSeat(state)
    if (playerId === undefined || playerId === viewerId) {
        return undefined
    }
    return withCards(playerId, turnCardsOf(state, playerId, actions), false)
}

function withCards(
    playerId: string,
    turnCards: TurnCards,
    passing: boolean
): WatchedSlot | undefined {
    const cards = slotCardsOf(turnCards, { passing })
    return cards.length > 0 ? { playerId, cards } : undefined
}

/**
 * The turn's passing takes the round's last card, so the board's view has its room back before the
 * dawn's steps.
 */
export function watchedSlotAfter(
    step: PlayedStep,
    before: WatchedSlot | undefined,
    viewerId: string | undefined,
    actions: readonly GameAction[]
): WatchedSlot | undefined {
    const { to, action } = step
    const playerId = cardTurnSeat(to)
    if (isAdvanceTurn(action)) {
        return playerId === undefined || !before
            ? undefined
            : { ...before, cards: before.cards.map((card) => ({ ...card, done: true })) }
    }
    if (playerId === undefined || playerId === viewerId) {
        return before
    }
    if (playsACard(step)) {
        return withCards(playerId, turnCardsOf(to, playerId, actions, { played: true }), false)
    }
    return watchedSlotOf(to, viewerId, [...actions, action]) ?? before
}

/** R-3.3, R-3.15 */
export const twoCards = (cards: readonly SlotCard[]): boolean =>
    cards.filter(({ over }) => !over).length > 1
