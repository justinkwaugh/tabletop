import { assert, assertExists } from '@tabletop/common'
import { isLockedFor } from '../util/locked.js'
import { reasonModifierInUse } from '../util/modifiers.js'
import { effectiveSiteCapacity } from '../util/capacity.js'
import { HydratedOathGameState } from '../model/gameState.js'
import { Banner, PlayerStatus, Region, Suit } from '../model/oathEnums.js'
import type { WarbandGroup } from '../model/campaign.js'
import type { PileDeposit } from '../model/hidden.js'
import type { PlayMapChanges } from './registry.js'
import { discardCards } from '../util/discard.js'
import { discardFromPlayInChosenOrder } from '../util/orderedDiscard.js'
import {
    addWarbandsToBoard,
    addWarbandsToSite,
    killWarbands,
    removeWarbandsFrom,
    boardGroupToKill,
    boardWarbandGroups
} from '../util/force.js'
import { warbandsAt, warbandsFreeToLeave } from '../util/rule.js'
import { ruledFaceupCardIds, siteHolding } from '../util/access.js'
import { burnFromBanner } from '../util/seize.js'
import { countOf, adjustCount, warbandEntries } from '../util/warbands.js'
import type { WarbandCounts, WarbandOwner } from '../model/warbandCounts.js'
import { pawnSiteId, playersAt, regionOfPawn } from '../util/pawn.js'
import { isAtLeastOathRevision, OathRevision } from '../util/revision.js'
import { isCardWithSecretsAtRest } from '../util/rest.js'

export { gainFavorFromBank, takeFavorFromPlayer } from '../util/favor.js'
export { pawnSiteId, regionOfPawn } from '../util/pawn.js'
export {
    gainedWarbandsWords,
    gainWarbandsToBoard,
    gainWarbandsWithOwner,
    warbandOwnerGainedByPower
} from '../util/force.js'
export { denizensOnMap } from '../util/access.js'
export { rollDefenseShields } from '../data/dice.js'

export function cardSuitIsOneOf(
    state: HydratedOathGameState,
    cardId: string,
    suits: readonly Suit[]
): boolean {
    const suit = state.suitInPlay(cardId)
    return suit !== undefined && suits.includes(suit)
}

export function siteHasCardOfSuit(
    state: HydratedOathGameState,
    siteId: string,
    suit: Suit
): boolean {
    return state.denizensAt(siteId).some((id) => state.suitInPlay(id) === suit)
}

export function faceupSitesWithCardOfSuit(state: HydratedOathGameState, suit: Suit): string[] {
    return state.faceupSiteIds().filter((siteId) => siteHasCardOfSuit(state, siteId, suit))
}

export function hasFaceupAdviserOfSuit(
    state: HydratedOathGameState,
    playerId: string,
    suit: Suit
): boolean {
    return state
        .getPlayerState(playerId)
        .faceupAdviserIds()
        .some((cardId) => state.suitInPlay(cardId) === suit)
}

/** R-10.10 — secrets are not component-limited (R-9.3), so this never falls short. */
export function gainSecrets(state: HydratedOathGameState, playerId: string, count: number): number {
    state.getPlayerState(playerId).secrets += count
    return count
}

/** R-10.26 — "you cannot take their last [secret]" is `floor: 1`. */
export function takeSecretsFromPlayer(
    state: HydratedOathGameState,
    takerId: string,
    fromId: string,
    wanted: number,
    floor = 0
): number {
    const from = state.getPlayerState(fromId)
    // R-7.1.2.a — only faceup secrets can be taken, but a facedown one still keeps the floor.
    const taken = Math.max(
        0,
        Math.min(wanted, from.secrets, from.secrets + from.secretsFacedown - floor)
    )
    from.secrets -= taken
    state.getPlayerState(takerId).secrets += taken
    return taken
}

/** R-10.4 — faceup secrets only. */
export function burnSecretsFromPlayer(
    state: HydratedOathGameState,
    playerId: string,
    count: number
): number {
    const player = state.getPlayerState(playerId)
    const burned = Math.max(0, Math.min(count, player.secrets))
    player.secrets -= burned
    return burned
}

/**
 * "All of the secrets on their board except their last", face up or down (Book Burning's Q&A,
 * which Ancient Binding's same words share); a faceup secret is kept before a facedown one.
 */
export function burnSecretsDownTo(
    state: HydratedOathGameState,
    playerId: string,
    kept: number
): number {
    const player = state.getPlayerState(playerId)
    const keptFaceup = Math.min(kept, player.secrets)
    const keptFacedown = Math.min(kept - keptFaceup, player.secretsFacedown)
    const burned = player.secrets - keptFaceup + player.secretsFacedown - keptFacedown
    player.secrets = keptFaceup
    player.secretsFacedown = keptFacedown
    return burned
}

/**
 * R-4.3.2-H1 — burns every secret the resting player would take from cards at the Rest, except
 * those on `keptCardId`; a site's secrets stay.
 */
export function burnSecretsOnCardsAtRest(state: HydratedOathGameState, keptCardId: string): number {
    let burned = 0
    for (const [cardId, tokens] of Object.entries(state.cardTokens)) {
        if (cardId === keptCardId || tokens.secrets <= 0) continue
        if (!isCardWithSecretsAtRest(cardId)) continue
        burned += tokens.secrets
        state.addTokensOn(cardId, { secrets: -tokens.secrets })
    }
    return burned
}

/** R-9.3 — unlimited. */
export function placeSecretsOnDarkestSecret(state: HydratedOathGameState, count: number): number {
    state.banners[Banner.DarkestSecret].value += count
    return count
}

/** R-2.5.3 — the Darkest Secret never drops below its floor of one secret. */
export function burnSecretsFromDarkestSecret(state: HydratedOathGameState, count: number): number {
    return burnFromBanner(state, Banner.DarkestSecret, count)
}

/** R-10.13 — their own warbands first. */
export function killWarbandsOnBoard(
    state: HydratedOathGameState,
    playerId: string,
    count: number
): { owner?: WarbandOwner; killed: number } {
    const group = boardGroupToKill(state, playerId, count)
    if (!group) return { killed: 0 }
    removeWarbandsFrom(state, group.at, group.owner, group.count)
    killWarbands(state, group.owner, group.count)
    return { owner: group.owner, killed: group.count }
}

/** R-10.13 — largest owner's group first. */
export function killWarbandsAtSite(
    state: HydratedOathGameState,
    siteId: string,
    count: number
): WarbandCounts {
    const killed = warbandsKilledFrom(warbandsAt(state, siteId), count)
    for (const [owner, n] of warbandEntries(killed)) {
        removeWarbandsFrom(state, { kind: 'site', siteId }, owner, n)
        killWarbands(state, owner, n)
    }
    return killed
}

/** R-10.13 — the warbands `count` kills among `present`, largest owner's group first (`killWarbandsAtSite`). */
export function warbandsKilledFrom(present: WarbandCounts, count: number): WarbandCounts {
    const killed: WarbandCounts = {}
    let left = count
    const standing = { ...present }
    while (left > 0) {
        const [owner, n] = warbandEntries(standing).sort((a, b) => b[1] - a[1])[0] ?? []
        if (!owner || !n) break
        const take = Math.min(left, n)
        adjustCount(killed, owner, take)
        standing[owner] = n - take
        if (standing[owner] === 0) delete standing[owner]
        left -= take
    }
    return killed
}

/** R-10.13 — the warbands left at a site once `killed` are gone, `state` unchanged. */
export function warbandsLeftAfterKills(
    present: WarbandCounts,
    killed: WarbandCounts
): WarbandCounts {
    const left = { ...present }
    for (const [owner, n] of warbandEntries(killed)) adjustCount(left, owner, -n)
    return left
}

/** R-10.5 — the caller detaches the card from its zone. */
export function discardAdviser(
    state: HydratedOathGameState,
    actingPlayerId: string,
    ownerId: string,
    cardId: string,
    fromRegion: Region
): PileDeposit[] {
    const owner = state.getPlayerState(ownerId)
    if (!owner.hasAdviser(cardId)) return []
    owner.removeAdviser(cardId)
    return discardCards(state, actingPlayerId, [cardId], fromRegion)
}

/** R-10.15 — honours R-2.8.1's capacity. */
export function moveAdviserToSite(
    state: HydratedOathGameState,
    ownerId: string,
    cardId: string,
    siteId: string
): void {
    const owner = state.getPlayerState(ownerId)
    assert(owner.hasAdviser(cardId), `${cardId} is one of ${ownerId}'s advisers`)
    assert(siteHasRoom(state, siteId), `${siteId} has room for ${cardId}`)
    owner.removeAdviser(cardId)
    state.denizensBySite[siteId] = [...state.denizensAt(siteId), cardId]
}

/** R-2.8.1 */
export function siteHasRoom(state: HydratedOathGameState, siteId: string): boolean {
    if (!state.isSiteFaceup(siteId)) return false
    return state.denizensAt(siteId).length < effectiveSiteCapacity(state, siteId)
}

export function otherPlayersAtYourSite(state: HydratedOathGameState, playerId: string): string[] {
    return playersAt(state, pawnSiteId(state, playerId)).filter((id) => id !== playerId)
}

export function denizensAtYourSite(state: HydratedOathGameState, playerId: string): string[] {
    return state.denizensAt(pawnSiteId(state, playerId))
}

/**
 * "This site" on a card played to a site: the site holding it, which the People's Favor or New Growth may make
 * another than its player's (R-5.1.4.I). Before revision 16 (R-X.4), its player's own site.
 */
export function siteOfPlayedCard(
    state: HydratedOathGameState,
    playerId: string,
    cardId: string
): string {
    const holding = isAtLeastOathRevision(state, OathRevision.EngineFixes12)
        ? siteHolding(state, cardId)
        : undefined
    return holding ?? pawnSiteId(state, playerId)
}

export function faceupSitesInYourRegion(state: HydratedOathGameState, playerId: string): string[] {
    const region = regionOfPawn(state, playerId)
    return state.faceupSiteIds().filter((s) => state.regionOf(s) === region)
}

/** R-10.5, R-7.2.2 — locked cards stay, and R-7.1.3 resolves as much as possible; each card leaves from its site's region, in the discarder's order. */
export function discardDenizensAtSites(
    state: HydratedOathGameState,
    actingPlayerId: string,
    siteIds: readonly string[],
    matches: (cardId: string) => boolean,
    sourceCardId: string
): DiscardedDenizens {
    const discarded = denizensToDiscardAtSites(state, actingPlayerId, siteIds, matches)
    return {
        discarded,
        pileDeposits: discardFromPlayInChosenOrder(state, actingPlayerId, discarded, sourceCardId)
    }
}

/**
 * R-10.5, R-7.2.2 — the denizens `discardDenizensAtSites` takes: those that match and are not locked where they
 * stand. R-7.4.3, R-9.2 — nor a modifier the Search or R-6.1 play under way uses (from revision 31, when it records
 * them): its "cannot" outweighs the discard's "must". Given a play's `mapChanges`, on the map that play leaves,
 * read from the state before the play or after it.
 */
export function denizensToDiscardAtSites(
    state: HydratedOathGameState,
    actingPlayerId: string,
    siteIds: readonly string[],
    matches: (cardId: string) => boolean,
    mapChanges?: PlayMapChanges
): string[] {
    return siteIds.flatMap((siteId) =>
        denizensAfterPlay(state, siteId, mapChanges).filter(
            (id) =>
                matches(id) &&
                !isLockedFor(state, actingPlayerId, id, siteId) &&
                reasonModifierInUse(state, id) === undefined
        )
    )
}

/**
 * R-5.1.4 — the denizens at a site once one play is made: without the cards it discards first, and with the card it
 * puts there. Before the play that card is at no site yet; after it, it stands there already.
 */
export function denizensAfterPlay(
    state: HydratedOathGameState,
    siteId: string,
    mapChanges: PlayMapChanges | undefined
): string[] {
    const staying = state
        .denizensAt(siteId)
        .filter((id) => !(mapChanges?.leaving ?? []).includes(id))
    const arriving =
        mapChanges?.siteId === siteId
            ? mapChanges.arriving.filter((id) => siteHolding(state, id) === undefined)
            : []
    return [...staying, ...arriving]
}

export interface DiscardedDenizens {
    discarded: string[]
    pileDeposits: PileDeposit[]
}

/** R-7.1.3 — what picks of these banks yield from the counts the banks hold. */
export function favorObtainableFromPicks(
    favorBank: Readonly<Record<Suit, number>>,
    suits: readonly Suit[]
): number {
    const wanted = new Map<Suit, number>()
    for (const suit of suits) wanted.set(suit, (wanted.get(suit) ?? 0) + 1)
    let obtainable = 0
    for (const [suit, count] of wanted) {
        obtainable += Math.min(count, favorBank[suit])
    }
    return obtainable
}

/** R-10.21 */
export function ruledCardsOfSuit(
    state: HydratedOathGameState,
    playerId: string,
    suit: Suit
): string[] {
    return ruledFaceupCardIds(state, playerId).filter((id) => state.suitInPlay(id) === suit)
}

export function moveFavorBetweenBanks(
    state: HydratedOathGameState,
    from: Suit,
    to: Suit,
    wanted: number
): number {
    const moved = Math.max(0, Math.min(wanted, state.favorBank[from]))
    state.favorBank[from] -= moved
    state.favorBank[to] += moved
    return moved
}

/**
 * R-10.25 — a 1:1 swap leaves capacity unchanged; the caller's domain refuses a locked target (R-7.2.2).
 * From revision 10, two cards at one site swap to the same place, so nothing moves. Says whether they moved.
 */
export function swapPlayedCardWithSiteCard(
    state: HydratedOathGameState,
    playerId: string,
    playedCardId: string,
    siteCardId: string
): boolean {
    const targetSite = siteHolding(state, siteCardId)
    assertExists(targetSite, `${siteCardId} is a denizen at a site`)
    const player = state.getPlayerState(playerId)
    const playedAtSite = siteHolding(state, playedCardId)
    if (playedAtSite === targetSite && isAtLeastOathRevision(state, OathRevision.EngineFixes6)) {
        return false
    }
    if (playedAtSite) {
        state.denizensBySite[playedAtSite] = state.denizensBySite[playedAtSite].map((id) =>
            id === playedCardId ? siteCardId : id
        )
    } else {
        assert(
            player.isFaceupAdviser(playedCardId),
            `${playedCardId} is at a site or one of ${playerId}'s faceup advisers`
        )
        player.replaceAdviser(playedCardId, { cardId: siteCardId, faceUp: true })
    }
    state.denizensBySite[targetSite] = state.denizensBySite[targetSite].map((id) =>
        id === siteCardId ? playedCardId : id
    )
    return true
}

export function moveWarbandsBoardToSite(
    state: HydratedOathGameState,
    playerId: string,
    owner: WarbandOwner,
    siteId: string,
    count: number
): number {
    const board = state.getPlayerState(playerId).warbandsOnBoard
    const moved = Math.max(0, Math.min(count, countOf(board, owner)))
    if (moved === 0) return 0
    removeWarbandsFrom(state, { kind: 'board', playerId }, owner, moved)
    addWarbandsToSite(state, siteId, owner, moved)
    return moved
}

/**
 * R-6.5 — the state a run of `playerId`'s warband moves is checked on: the warbands at sites and on
 * their board are copied and every other read goes to `state`, so the check reads nothing their own
 * view lacks (a whole-state copy reads host-only and hidden values). Other writes are refused.
 */
export function warbandMovesOverlay(
    state: HydratedOathGameState,
    playerId: string
): HydratedOathGameState {
    const mover = state.getPlayerState(playerId)
    const board = withOverrides(mover, { warbandsOnBoard: { ...mover.warbandsOnBoard } })
    const warbandsBySite: Record<string, WarbandCounts> = Object.fromEntries(
        Object.entries(state.warbandsBySite).map(([siteId, counts]) => [siteId, { ...counts }])
    )
    return withOverrides(state, {
        players: state.players.map((player) => (player.playerId === playerId ? board : player)),
        warbandsBySite
    })
}

/**
 * R-7.3.3-H3 — the state a check made before a play reads, with the warbands at the sites that play changes as it
 * leaves them (`PlayMapChanges.warbandsBySite`): every other read goes to `state`, and writes are refused.
 */
export function siteWarbandsOverlay(
    state: HydratedOathGameState,
    changed: Readonly<Record<string, WarbandCounts>>
): HydratedOathGameState {
    return withOverrides(state, { warbandsBySite: { ...state.warbandsBySite, ...changed } })
}

/**
 * R-7.3.3-H3 — the state a check made before a play reads, with `playerId`'s status as that play leaves it
 * (`PlayMapChanges.status`), so who is whose enemy is read on it (R-10.12): every other read goes to `state`, and
 * writes are refused.
 */
export function playerStatusOverlay(
    state: HydratedOathGameState,
    playerId: string,
    status: PlayerStatus
): HydratedOathGameState {
    const player = withOverrides(state.getPlayerState(playerId), { status })
    return withOverrides(state, {
        players: state.players.map((other) => (other.playerId === playerId ? player : other))
    })
}

function withOverrides<T extends object>(target: T, overrides: Partial<T>): T {
    return new Proxy(target, {
        get: (from, property, receiver) =>
            Object.hasOwn(overrides, property)
                ? Reflect.get(overrides, property)
                : Reflect.get(from, property, receiver),
        set: () => false
    })
}

/** R-6.5 — never the last warband at the site, which keeps rule of the site stable. */
export function moveWarbandsSiteToBoard(
    state: HydratedOathGameState,
    playerId: string,
    owner: WarbandOwner,
    siteId: string,
    count: number
): number {
    const moved = Math.max(0, Math.min(count, warbandsFreeToLeave(state, playerId, siteId, owner)))
    if (moved === 0) return 0
    removeWarbandsFrom(state, { kind: 'site', siteId }, owner, moved)
    addWarbandsToBoard(state, playerId, owner, moved)
    return moved
}

/** R-10.13 — as many as are there. */
export function killWarbandGroup(state: HydratedOathGameState, group: WarbandGroup): number {
    const present =
        group.at.kind === 'board'
            ? countOf(state.getPlayerState(group.at.playerId).warbandsOnBoard, group.owner)
            : countOf(warbandsAt(state, group.at.siteId), group.owner)
    const killed = Math.max(0, Math.min(group.count, present))
    if (killed === 0) return 0
    removeWarbandsFrom(state, group.at, group.owner, killed)
    killWarbands(state, group.owner, killed)
    return killed
}

/** Terror Spells' "in your region": the boards of pawns there count too. */
export function warbandGroupsInRegion(
    state: HydratedOathGameState,
    playerId: string
): WarbandGroup[] {
    const region = regionOfPawn(state, playerId)
    const groups: WarbandGroup[] = []
    for (const siteId of state.allSiteIds()) {
        if (state.regionOf(siteId) !== region) continue
        for (const [owner, count] of warbandEntries(warbandsAt(state, siteId))) {
            if (count > 0) groups.push({ at: { kind: 'site', siteId }, owner, count })
        }
    }
    for (const p of state.players) {
        if (regionOfPawn(state, p.playerId) !== region) continue
        groups.push(...boardWarbandGroups(state, p.playerId))
    }
    return groups
}
