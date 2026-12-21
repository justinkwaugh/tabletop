import { assertExists } from '@tabletop/common'
import { burnFavor } from './burn.js'
import { giveFavor, spendFavor, usableFavor } from './favor.js'
import { HydratedOathGameState } from '../model/gameState.js'
import { banditsRuleSite, isImperialPlayer, rulesSite } from './rule.js'
import { areEnemies, persistentsInPlay, type PersistentContext } from './persistent.js'
import { siteHolding } from './access.js'
import { isAtLeastOathRevision, OathRevision } from './revision.js'

// R-7.1.4 — "…unless they give favor to its ruler": the player lists each toll on the action.
export interface Toll {
    cardId: string
    /** Absent: burned, since the bandits rule the card. */
    payeeId?: string
    /** Way Station — paying makes the Travel free rather than merely allowed. */
    discount?: boolean
}

export type TollOccasion =
    | { kind: 'travel'; toSiteId: string }
    | { kind: 'trade'; cardId: string }
    | { kind: 'search' }
    /** R-6.1 — "as if you searched". */
    | { kind: 'facedownPlay' }
    /** Oracle — "play or discard it as if you searched". */
    | { kind: 'asIfSearched' }

/** R-10.4 — "Give it to Chancellor if Empire, burn it if bandits". */
export function payeeFor(ctx: PersistentContext): string | undefined {
    const state = ctx.state
    if (ctx.ownerIds.length === 0) return undefined
    const imperial = ctx.ownerIds.some((id) => isImperialPlayer(state, id, ctx.scope))
    if (imperial) return state.chancellorId()
    return ctx.ownerIds[0]
}

/** R-10.7 — everyone is an enemy of the bandits. */
export function enemyOfRuler(ctx: PersistentContext, actorId: string): boolean {
    if (ctx.ownerIds.length === 0) return !!ctx.siteId && banditsRuleSite(ctx.state, ctx.siteId)
    return ctx.ownerIds.some((owner) => areEnemies(ctx.state, owner, actorId, ctx.scope))
}

export function rulerRulesSite(ctx: PersistentContext, siteId: string): boolean {
    if (ctx.ownerIds.length === 0) return banditsRuleSite(ctx.state, siteId)
    return ctx.ownerIds.some((owner) => rulesSite(ctx.state, owner, siteId, ctx.scope))
}

export function rulerRulesCard(ctx: PersistentContext, cardId: string): boolean {
    const siteId = siteHolding(ctx.state, cardId)
    return siteId !== undefined && rulerRulesSite(ctx, siteId)
}

export function tollsFor(
    state: HydratedOathGameState,
    actorId: string,
    occasion: TollOccasion
): Toll[] {
    const tolls: Toll[] = []
    for (const { ctx, hooks } of persistentsInPlay(state)) {
        let demanded = false
        let discount = false
        switch (occasion.kind) {
            case 'travel':
                demanded = hooks.tollToTravel?.(ctx, actorId, occasion.toSiteId) === true
                discount = hooks.travelFreeForToll?.(ctx, actorId, occasion.toSiteId) === true
                break
            case 'trade':
                demanded = hooks.tollToTrade?.(ctx, actorId, occasion.cardId) === true
                break
            case 'search':
                demanded = hooks.tollToSearch?.(ctx, actorId) === true
                break
            case 'facedownPlay':
                // R-X.4 — a game created before this revision played a facedown adviser with no toll.
                demanded =
                    isAtLeastOathRevision(state, OathRevision.PlanCostsAndSearchPlays) &&
                    hooks.tollToSearch?.(ctx, actorId) === true
                break
            case 'asIfSearched':
                demanded =
                    isAtLeastOathRevision(state, OathRevision.UiBatch1) &&
                    hooks.tollToSearch?.(ctx, actorId) === true
                break
        }
        if (demanded) tolls.push({ cardId: ctx.cardId, payeeId: payeeFor(ctx) })
        else if (discount)
            tolls.push({ cardId: ctx.cardId, payeeId: payeeFor(ctx), discount: true })
    }
    return tolls
}

/** `advisersOf`: whose Vow of Kinship a Trade's favor follows (`favorHomeBankOf`). */
export function reasonTollsUnpaid(
    state: HydratedOathGameState,
    actorId: string,
    occasion: TollOccasion,
    tolls: readonly string[] | undefined,
    advisersOf?: string
): string | undefined {
    const listed = new Set(tolls ?? [])
    const available = tollsFor(state, actorId, occasion)
    for (const toll of available) {
        if (!toll.discount && !listed.has(toll.cardId)) {
            return `${toll.cardId}: you cannot ${describeOccasion(occasion)} unless you give a favor to ${toll.payeeId ? 'its ruler' : 'the bandits (burned)'}`
        }
    }
    for (const cardId of listed) {
        if (!available.some((t) => t.cardId === cardId)) return `${cardId} demands no toll here`
    }
    const usable = usableFavor(state, actorId, advisersOf)
    if (usable < listed.size) {
        return `the tolls take ${listed.size} favor and you have ${usable}`
    }
    return undefined
}

/** `advisersOf` as for `reasonTollsUnpaid`. */
export function payTolls(
    state: HydratedOathGameState,
    actorId: string,
    occasion: TollOccasion,
    tolls: readonly string[] | undefined,
    advisersOf?: string
): string[] {
    if (!tolls || tolls.length === 0) return []
    const available = tollsFor(state, actorId, occasion)
    const notes: string[] = []
    for (const cardId of new Set(tolls)) {
        const toll = available.find((t) => t.cardId === cardId)
        assertExists(toll, `${cardId} demands a toll here, as reasonTollsUnpaid checked`)
        payToll(state, actorId, toll, advisersOf)
        notes.push(
            toll.payeeId
                ? `${cardId}: gave a favor to ${toll.payeeId}`
                : `${cardId}: burned a favor for the bandits`
        )
    }
    return notes
}

/** R-10.4 — "Give it to Chancellor if Empire, burn it if bandits". `advisersOf` as for `reasonTollsUnpaid`. */
export function payToll(
    state: HydratedOathGameState,
    actorId: string,
    toll: Toll,
    advisersOf?: string
): void {
    if (toll.payeeId) {
        giveFavor(state, actorId, toll.payeeId, 1, advisersOf)
        return
    }
    spendFavor(state, actorId, 1, advisersOf)
    burnFavor(state, actorId, 1)
}

/** Way Station's other clause: free for whoever rules the card. */
export function wayStationRuled(
    state: HydratedOathGameState,
    actorId: string,
    toSiteId: string
): boolean {
    return wayStationRuledAt(state, actorId, toSiteId) !== undefined
}

/** The Way Station at `toSiteId` that `actorId` rules, which makes their travel there free. */
export function wayStationRuledAt(
    state: HydratedOathGameState,
    actorId: string,
    toSiteId: string
): string | undefined {
    for (const { ctx, hooks } of persistentsInPlay(state)) {
        if (!hooks.travelFreeForToll || ctx.siteId !== toSiteId) continue
        if (ctx.ownerIds.includes(actorId)) return ctx.cardId
    }
    return undefined
}

export function travelFreeByToll(
    state: HydratedOathGameState,
    actorId: string,
    toSiteId: string,
    tolls: readonly string[] | undefined
): boolean {
    return tollsFor(state, actorId, { kind: 'travel', toSiteId }).some(
        (t) => t.discount && (tolls ?? []).includes(t.cardId)
    )
}

function describeOccasion(occasion: TollOccasion): string {
    switch (occasion.kind) {
        case 'travel':
            return `travel to ${occasion.toSiteId}`
        case 'trade':
            return `trade with ${occasion.cardId}`
        case 'search':
            return 'search from here'
        case 'facedownPlay':
            return 'play or discard a facedown adviser here'
        case 'asIfSearched':
            return 'draw as if you searched here'
    }
}
