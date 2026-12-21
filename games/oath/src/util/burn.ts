import { assertExists } from '@tabletop/common'
import { HydratedOathGameState } from '../model/gameState.js'
import type { Suit } from '../model/oathEnums.js'
import type { BurnedFavorRecord, BurnedFavorTaken } from '../model/burnedFavor.js'
import { receiveFavor, removeFavorFromBoard } from './favor.js'
import { persistentsInPlay } from './persistent.js'

/** Vow of Renewal — who takes a burned favor instead of the bank, if anyone. */
export function burnedFavorTaker(state: HydratedOathGameState): string | undefined {
    for (const { ctx, hooks } of persistentsInPlay(state)) {
        const taker = hooks.takesBurnedFavor?.(ctx)
        if (taker) return taker
    }
    return undefined
}

/**
 * Vow of Renewal — the burned favor taken while an action's rules run, by taker. Held beside the
 * state only for that run, never in it: the record is the action's metadata.
 */
const takenWhileApplying = new WeakMap<HydratedOathGameState, Map<string, number>>()

/**
 * Vow of Renewal — runs an action's rules and returns who took the favor they burned, and how
 * much, summed per player; undefined when nobody took any.
 */
export function burnedFavorTakenDuring(
    state: HydratedOathGameState,
    applyRules: () => void
): BurnedFavorTaken[] | undefined {
    const outer = takenWhileApplying.get(state)
    const taken = new Map<string, number>()
    takenWhileApplying.set(state, taken)
    try {
        applyRules()
    } finally {
        if (outer) takenWhileApplying.set(state, outer)
        else takenWhileApplying.delete(state)
    }
    if (taken.size === 0) return undefined
    return [...taken].map(([playerId, count]) => ({ playerId, count }))
}

/**
 * Vow of Renewal — runs an action's rules, then records in its metadata who took the favor they
 * burned. Every action whose rules can burn favor applies through here.
 */
export function applyRecordingBurnedFavor(
    state: HydratedOathGameState,
    applyRules: () => void,
    metadataOf: () => BurnedFavorRecord | undefined
): void {
    const taken = burnedFavorTakenDuring(state, applyRules)
    if (!taken) return
    const metadata = metadataOf()
    assertExists(metadata, 'An action whose rules burned favor records its outcome')
    metadata.burnedFavorTaken = taken
}

/** R-10.4 — every burn a player makes routes through here so Vow of Renewal can claim it. */
export function burnFavor(state: HydratedOathGameState, count: number): string | undefined {
    if (count <= 0) return undefined
    const taker = burnedFavorTaker(state)
    if (taker) {
        receiveFavor(state, taker, count)
        const taken = takenWhileApplying.get(state)
        taken?.set(taker, (taken.get(taker) ?? 0) + count)
        return taker
    }
    state.favorSupply += count
    return undefined
}

/**
 * R-10.3-H1 — favor a bank would pay the bandits is burned, as much as the bank holds. No player
 * burns it, so Vow of Renewal ("whenever any player burns") does not take it.
 */
export function burnFavorFromBank(
    state: HydratedOathGameState,
    suit: Suit,
    wanted: number
): number {
    const burned = Math.max(0, Math.min(wanted, state.favorBank[suit]))
    state.favorBank[suit] -= burned
    state.favorSupply += burned
    return burned
}

/**
 * R-10.4-H1 — a burn no player performs goes to the shared bank: Vow of Renewal's "whenever any
 * player burns" does not take it.
 */
export function burnFavorByNoPlayer(state: HydratedOathGameState, count: number): void {
    state.favorSupply += count
}

/** R-5.5.7.III — "you may burn half of their favor", rounded down, off their board. */
export function burnHalfTheirFavor(state: HydratedOathGameState, playerId: string): number {
    const half = Math.floor(state.getPlayerState(playerId).favor / 2)
    const burned = removeFavorFromBoard(state, playerId, half)
    burnFavor(state, burned)
    return burned
}
