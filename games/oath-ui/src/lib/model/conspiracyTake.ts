import {
    Banner,
    conspiracyTakeRefusal,
    reasonCannotTakeByConspiracy,
    type ConspiracyPlay,
    type ConspiracyTake,
    type ConspiracyTakeGuard,
    type ConspiracyTakeRefusal,
    type HydratedOathGameState
} from '@tabletop/oath'
import { bannerName, cardName, type ReasonPart } from './names.js'
import { bannersHeldBy } from './seatFacts.js'

/** A prize on offer and its tile's name: the relic's or banner's, without a leading "the". */
export type TakePrizeOption = { prize: ConspiracyTake; label: string }

/**
 * A Conspiracy's take as picked: the player tapped (else the first is ringed), the tile chosen,
 * and whether the player is done.
 */
export type ConspiracyPick = { targetPlayerId?: string; prizeIndex?: number; confirmed: boolean }

export const NO_CONSPIRACY_PICK: ConspiracyPick = { confirmed: false }

const LOST_TONGUE = 'denizen.nomad.lost-tongue'
/**
 * Cards that guard one banner: Tome Guardians the Darkest Secret; Vow of Silence and Vow of
 * Renewal theirs, in a game stored before the vows came to forbid only a Recover.
 */
const BANNER_GUARDS = new Set([
    'denizen.order.tome-guardians',
    'denizen.arcane.vow-of-silence',
    'denizen.discord.vow-of-renewal'
])

/**
 * Why no one at the site can be taken from: a cause's short words, a seat in them as its chip;
 * for a guard the words do not name, the engine's own sentence.
 */
export type ConspiracyNoTakeLine =
    { kind: 'words'; parts: ReasonPart[] } | { kind: 'engine'; reason: string }

function othersHere(state: HydratedOathGameState, playerId: string): string[] {
    const siteId = state.getPlayerState(playerId).siteId
    if (siteId === undefined) return []
    return state.players
        .filter((p) => p.playerId !== playerId && p.siteId === siteId)
        .map((p) => p.playerId)
}

// R-5.1.4.IV — players at my site the take can reach: a secret to burn, the match, and a prize.
export function conspiracyTargets(state: HydratedOathGameState, playerId: string): string[] {
    return othersHere(state, playerId).filter(
        (target) => conspiracyTakeRefusal(state, playerId, target) === undefined
    )
}

/** When no one at the site can be taken from, one line per other player there; else none. */
export function conspiracyNoTake(
    state: HydratedOathGameState,
    playerId: string
): ConspiracyNoTakeLine[] {
    const others = othersHere(state, playerId)
    if (others.length === 0) return [words('No one else is here.')]
    const lines: ConspiracyNoTakeLine[] = []
    for (const target of others) {
        const refusal = conspiracyTakeRefusal(state, playerId, target)
        if (!refusal) return []
        for (const line of noTakeLines(target, refusal)) {
            // A cause that is yours, not theirs (the secret, Spell Breaker), is said once.
            if (!lines.some((shown) => JSON.stringify(shown) === JSON.stringify(line))) {
                lines.push(line)
            }
        }
    }
    return lines
}

/**
 * Short facts by cause: a player's own cause begins with their name ("<Rhys>: you need N …; you
 * have M."), one of yours is said to you ("You need 1 secret; …"), a card's begins with its name.
 * One line, except where different cards guard different prizes: one line per card.
 */
function noTakeLines(target: string, refusal: ConspiracyTakeRefusal): ConspiracyNoTakeLine[] {
    const seat = (possessive: boolean): ReasonPart => ({
        kind: 'seat',
        playerId: target,
        possessive
    })
    const text = (value: string): ReasonPart => ({ kind: 'text', text: value })
    switch (refusal.cause) {
        case 'secret':
            return [words(`You need 1 secret; you have ${refusal.has}.`)]
        case 'secretCost':
            return [words(`${cardName(refusal.cardId)}: no secret costs.`)]
        case 'match':
            return [
                {
                    kind: 'words',
                    parts: [
                        seat(false),
                        text(
                            `: you need ${refusal.needs} advisers matching theirs; you have ${refusal.has}.`
                        )
                    ]
                }
            ]
        case 'nothingHeld':
            return [{ kind: 'words', parts: [seat(false), text(': holds no relic or banner.')] }]
        case 'guarded': {
            // Lost Tongue refuses all its holder holds, whichever card the engine met first for a prize.
            if (refusal.guards.some((guard) => guard.cardId === LOST_TONGUE)) {
                return [
                    {
                        kind: 'words',
                        parts: [
                            text(`${cardName(LOST_TONGUE)}: `),
                            seat(true),
                            text(' can’t be taken.')
                        ]
                    }
                ]
            }
            const byCard = refusal.guards.filter(
                (guard, i) => refusal.guards.findIndex((g) => g.cardId === guard.cardId) === i
            )
            return byCard.map(guardLine)
        }
    }
}

/** "<card>: the <banner> can’t be taken."; a guard these words do not name keeps the engine's sentence. */
function guardLine(guard: ConspiracyTakeGuard): ConspiracyNoTakeLine {
    if (BANNER_GUARDS.has(guard.cardId) && guard.take.kind === 'banner') {
        return words(
            `${cardName(guard.cardId)}: the ${bannerName(guard.take.banner)} can’t be taken.`
        )
    }
    return { kind: 'engine', reason: guard.reason }
}

function words(text: string): ConspiracyNoTakeLine {
    return { kind: 'words', parts: [{ kind: 'text', text }] }
}

/**
 * R-5.1.4.IV — the take step's heading, before the chips of those who can be taken from: the cost
 * up front, or that there is no one, the reasons under it.
 */
export function conspiracyHeading(targets: readonly string[]): string {
    return targets.length > 0
        ? 'Conspiracy: burn 1 secret to take from'
        : 'Conspiracy: no one to take from'
}

/** The player whose prizes the take step shows: the one tapped, else the first who can be taken from. */
export function ringedTarget(targets: string[], tapped: string | undefined): string | undefined {
    return tapped !== undefined && targets.includes(tapped) ? tapped : targets[0]
}

// Circlet of Command, Lost Tongue, Tome Guardians — a prize they guard is not offered.
export function conspiracyPrizes(
    state: HydratedOathGameState,
    playerId: string,
    targetPlayerId: string
): TakePrizeOption[] {
    const relics = state.getPlayerState(targetPlayerId).relicIds.map((cardId) => ({
        prize: { kind: 'relic' as const, cardId },
        label: cardName(cardId).replace(/^The /, '')
    }))
    const banners = bannersHeldBy(state, targetPlayerId).map((banner) => ({
        prize: { kind: 'banner' as const, banner },
        label: bannerName(banner)
    }))
    return [...relics, ...banners].filter(
        ({ prize }) =>
            reasonCannotTakeByConspiracy(state, playerId, targetPlayerId, prize) === undefined
    )
}

/** The take a pick names, while its ringed player and chosen prize are still on offer. */
export function conspiracyPlayOf(
    state: HydratedOathGameState,
    playerId: string,
    pick: ConspiracyPick
): ConspiracyPlay | undefined {
    const target = ringedTarget(conspiracyTargets(state, playerId), pick.targetPlayerId)
    if (!target || pick.prizeIndex === undefined) return undefined
    const prize = conspiracyPrizes(state, playerId, target)[pick.prizeIndex]?.prize
    return prize ? { targetPlayerId: target, take: prize } : undefined
}

/** R-2.5.3 — a Seize burns two from the banner, never its last. */
const SEIZE_BURN = 2
const SEIZE_KEEPS = 1

/**
 * R-5.1.4.IV, R-10.23 — what a chosen banner loses as it is taken, in rose under the tiles: the
 * Seize's burn (R-2.5.3), and the People's Favor turning to its Mob side. A relic loses nothing.
 */
export function takeConsequence(
    state: HydratedOathGameState,
    take: ConspiracyTake
): string | undefined {
    if (take.kind !== 'banner') return undefined
    const burned = Math.min(SEIZE_BURN, Math.max(0, state.banners[take.banner].value - SEIZE_KEEPS))
    const favor = take.banner === Banner.PeoplesFavor
    const token = favor ? 'favor' : burned === 1 ? 'secret' : 'secrets'
    const loses = burned === 0 ? 'It loses nothing' : `It loses ${burned} ${token}`
    return favor && !state.isOnMobSide(take.banner) ? `${loses} and turns to the Mob.` : `${loses}.`
}
