import {
    ActionType,
    ConsentRequestKind,
    LetPeekSubjectKind,
    PowerQuestionKind,
    RecoverTargetKind,
    SearchPlay,
    discardFirstCardIdsOf,
    SearchSource,
    WarbandMoveKind,
    isAnswerConsent,
    isAnswerQuestion,
    isCampaign,
    isClaimDealKept,
    isCampaignDefeatKills,
    isCampaignAttackPlans,
    isCampaignDefend,
    isCampaignResolveVictory,
    isCampaignSacrifice,
    isCampaignSkullLosses,
    isCompleteRest,
    isEndActPhase,
    isForgoFreeAction,
    isExileCitizen,
    isLeaveDealUnconfirmed,
    otherPartyOf,
    isMoveWarbands,
    isMuster,
    isOfferCitizenship,
    isPeek,
    isLetPeek,
    isPlayFacedownAdviser,
    isRecover,
    isResolveCitizenshipOffer,
    isResolveOathkeeper,
    isResolveWake,
    isRollEndDie,
    isSearch,
    isSearchResolve,
    isSearchSwap,
    isSelfExile,
    isSetupChoice,
    isTrade,
    isTransferOathkeeper,
    isTravel,
    isUseActionPower,
    isUseRestPower,
    cardDefinition,
    cardDefinitions,
    cardPowers,
    EDIFICE_RECORDS,
    edificeName,
    PowerTiming,
    cardPower,
    PowerChoiceKind,
    RELIQUARY_MODIFIERS,
    TradeOption,
    soleOwner,
    PowerMoveTollOutcome,
    IMPERIAL_WARBANDS,
    OBSIDIAN_CAGE_ID,
    type AnswerConsentMetadata,
    type AnswerQuestionMetadata,
    type Banner,
    type CitizenshipTransfer,
    type ExchangeTerms,
    type ExchangeTransfer,
    type FavorShort,
    type Campaign,
    type CampaignBattleMetadata,
    type RecoverMetadata,
    type SearchSwap,
    type HeldAttackRoll,
    type CampaignPlacement,
    type CampaignResolveVictory,
    type CampaignTarget,
    type ConspiracyPlay,
    type WarbandGroup,
    Region,
    Suit,
    type LetPeek,
    type PaidToll,
    type ShroudedWoodPick,
    type WarbandGain,
    type Search,
    type UseActionPower,
    type ResolveWake,
    type UseRestPower,
    type WarbandMove,
    type WarbandOwner,
    type HeldForHospital,
    type BurnedFavorTaken,
    type ModifierUse,
    type PowerCost,
    secretsFlipped
} from '@tabletop/oath'
import { assertExists, type GameAction } from '@tabletop/common'
import {
    bannerName,
    bannerTokenKind,
    campaignTargetText,
    cardName,
    listed,
    powerCardName,
    nameSeats,
    plural,
    regionName,
    reliquaryLabel,
    nameIds,
    stripRules,
    suitName,
    warbandsOf,
    type NameOf,
    type Seats
} from '$lib/model/names.js'
import {
    actorOnlyOutcome,
    mergedPilesOf,
    pileDepositsOf,
    type PileDeposit
} from '$lib/model/actionOutcomes.js'
import type { WarbandWhose } from '$lib/model/tokenText.js'
import { chronicleActionWords } from '$lib/model/chronicleHistory.js'
import {
    paidTollClause,
    tollMoveText,
    tollStoryText,
    tollsGivenText
} from '$lib/model/tollMoveText.js'

// Past tense with no leading capital or possessive about the actor: `PlayerName` renders "You" first.
// R-9.4 — a card is named only where the game showed it, recorded as `playedCardId`.

/** How a history line names a player and a site; a site by its printed name once faceup. */
export type HistoryNames = Seats & {
    site: (slotId: string) => string
}

function shownCard(cardId: string | undefined): string {
    return cardId ? cardName(cardId) : 'a card'
}

export const UNDESCRIBED = 'took an action'

// R-9.4, R-6.6.1 — an adviser is seen by its holder and the one shown; a relic by the Exile alone.
function describeLetPeek(action: LetPeek, nameOf: NameOf, viewerId: string | undefined): string {
    const shownTo = nameOf(action.toPlayerId)
    const isRecipient = viewerId !== undefined && viewerId === action.toPlayerId
    if (action.subject.kind === LetPeekSubjectKind.Adviser) {
        const sawIt = isRecipient || (viewerId !== undefined && viewerId === action.playerId)
        const cardId = sawIt && 'cardId' in action.subject ? action.subject.cardId : undefined
        return `let ${shownTo} peek at ${cardId ? cardName(cardId) : 'a facedown adviser'}`
    }
    const seen = isRecipient ? action.metadata?.relicCardId : undefined
    return `let ${shownTo} peek at the relic on ${reliquaryLabel(action.subject.slotId)}${seen ? ` (${cardName(seen)})` : ''}`
}

export function rowActorOf(action: GameAction): string | undefined {
    if (isTransferOathkeeper(action)) return action.toPlayerId ?? action.fromPlayerId
    return woodTravelerOf(action) ?? tollMoverOf(action) ?? action.playerId
}

/** R-11.7 — the ruler's pick (or stay, R-11.7-H2) settles the traveller's Travel, so the row is the traveller's. */
function woodTravelerOf(action: GameAction): string | undefined {
    if (!isAnswerQuestion(action)) return undefined
    const meta = action.metadata
    return meta?.woodPick?.travelerPlayerId ?? meta?.woodStay?.travelerPlayerId
}

/** R-5.5.4-H1 — the attacker whose warbands the held attack's skulls took, on the answer that rolled it. */
function heldAttackerOf(action: GameAction): string | undefined {
    return isAnswerQuestion(action) ? action.metadata?.heldAttack?.attackerPlayerId : undefined
}

/** R-5.5.4-H1 — a row whose skulls are drawn as the skull: the answer that rolled a held attack. */
export function drawsSkulls(action: GameAction): boolean {
    return heldAttackerOf(action) !== undefined
}

/** Toll Roads — the moved player's answer tells the mover's story, so it starts with the mover. */
function tollMoverOf(action: GameAction): string | undefined {
    return isAnswerQuestion(action) ? action.metadata?.tollMove?.moverPlayerId : undefined
}

/**
 * R-10.13 — whose warbands a row counts, from the record alone so the row never changes: those a
 * move names, the owner a Muster (R-5.2.2: a Citizen's are Imperial), an Action power, a
 * sacrifice or a choice of losses recorded, the ones an exile leaves Imperial (R-9.3), the seat a
 * power acted on, the attacker a held attack's skulls took them from, else the actor's own.
 */
export function rowWarbandOwner(
    action: GameAction,
    ownWarbandsOf: (playerId: string) => WarbandOwner
): WarbandOwner | undefined {
    const recorded = recordedWarbandOwner(action)
    if (recorded !== undefined) return recorded
    const seat =
        (isUseActionPower(action) || isUseRestPower(action)
            ? action.metadata?.targetPlayerId
            : undefined) ??
        woodTravelerOf(action) ??
        heldAttackerOf(action) ??
        action.playerId
    return seat === undefined ? undefined : ownWarbandsOf(seat)
}

/**
 * R-10.13 — a counted phrase's warbands: the owner its own words name ("Imperial", a seat, the
 * viewer's "your", the actor's "their own"), else the row's. A seat this reader cannot name
 * leaves them the row's, as every phrase was before. "Their own" is the seat whose chip starts the
 * row, the one its words were written against (a Toll Roads answer's mover, not the seat that
 * answered).
 */
export function phraseWarbandOwner(
    whose: WarbandWhose,
    action: GameAction,
    reader: WarbandReader,
    ownWarbandsOf: (playerId: string) => WarbandOwner
): WarbandOwner | undefined {
    // A seat's board holds what the record says it held; the seat's own only when it says nothing.
    const recorded = whose.kind === 'held' ? recordedWarbandOwner(action) : undefined
    return (
        recorded ??
        namedWarbandOwner(whose, rowActorOf(action), reader, ownWarbandsOf) ??
        rowWarbandOwner(action, ownWarbandsOf)
    )
}

/** Who reads a phrase: the seats it may name, and the viewer its "your" names. */
export type WarbandReader = { names: Seats; viewerId: string | undefined }

/**
 * R-10.13 — the owner a counted phrase's own words name, if they name one this reader knows: the
 * Empire, the viewer, the actor, a seat, or the warbands a seat holds as its own.
 */
export function namedWarbandOwner(
    whose: WarbandWhose,
    actorId: string | undefined,
    reader: WarbandReader,
    ownWarbandsOf: (playerId: string) => WarbandOwner
): WarbandOwner | undefined {
    switch (whose.kind) {
        case 'imperial':
            return IMPERIAL_WARBANDS
        case 'viewer':
            assertExists(reader.viewerId, 'only a seated viewer reads "your" in a History row')
            return reader.viewerId
        case 'actor':
            assertExists(actorId, 'only an actor’s row reads "their own"')
            return actorId
        case 'seat':
            return seatNamed(whose.name, reader)
        case 'held': {
            const holder = seatNamed(whose.name, reader)
            return holder === undefined ? undefined : ownWarbandsOf(holder)
        }
        case 'row':
            return undefined
    }
}

/** A seat as text names it: by name, by id (a row drawn with chips), or the viewer's "you". */
function seatNamed(name: string, reader: WarbandReader): string | undefined {
    if (/^your?$/i.test(name)) return reader.viewerId
    return reader.names.seats.find(
        (playerId) => playerId === name || reader.names.player(playerId) === name
    )
}

function recordedWarbandOwner(action: GameAction): WarbandOwner | undefined {
    if (isMoveWarbands(action)) return action.owner
    if (isMuster(action)) return action.metadata?.warbandOwner
    if (isUseActionPower(action)) return action.metadata?.warbandOwner
    if (isSelfExile(action) || isExileCitizen(action)) return IMPERIAL_WARBANDS
    if (isCampaignSacrifice(action)) {
        return action.metadata?.sacrificedOwner ?? soleOwner(action.sacrificeKills ?? [])
    }
    if (isCampaignDefeatKills(action)) return soleOwner(action.kills)
    if (isAnswerQuestion(action)) {
        return action.metadata?.warbandGain?.owner
    }
    return undefined
}

/** Dragonskin Drum on a power's move — what it added, then its name; a skip adds nothing to the move. */
function drumText(cardId: string, gain: WarbandGain | undefined): string {
    return gain && gain.count > 0
        ? `+${plural(gain.count, 'warband')} (${cardName(cardId)})`
        : `skipped the ${cardName(cardId)}`
}

export function describeAction(
    action: GameAction,
    names: HistoryNames,
    viewerId?: string,
    campaign?: Campaign
): string {
    // R-8 — a chronicle action's row reads its own record.
    const chronicleWords = chronicleActionWords(action)
    if (chronicleWords !== undefined) return historyText(chronicleWords, names)
    // The row starts with this seat's chip, so a note about them needs no subject.
    const actorId = rowActorOf(action)
    const killedOwner = isTravel(action) ? action.metadata?.warbandOwner : undefined
    const notes = recordedNotes(action).flatMap((note) => {
        const clause = noteClause(note, actorId, killedOwner)
        return clause ? [clause] : []
    })
    const named = new Set(notes.flatMap((clause) => (clause.card ? [clause.card] : [])))
    const placed = hospitalPlacedWords(recordedHospitalPlaced(action))
    const renewed = burnedFavorTakenWords(recordedBurnedFavorTaken(action), actorId)
    return historyText(
        describeActionCited(action, names, viewerId, named, campaign) +
            secondWhenPlayedClause(action) +
            notes
                .map((clause) => `; ${namedNote(clause.text, actorId, names, viewerId)}`)
                .join('') +
            [...placed, ...renewed]
                .map((words) => `; ${namedNote(words, actorId, names, viewerId)}`)
                .join('') +
            outcomeClauses(action, viewerId),
        names
    )
}

const HOSPITAL = 'denizen.hearth.hospital'
const RING_OF_DEVOTION = 'relic.ring-of-devotion'

/** Hospital — the warbands it placed on its site, recorded by the step that ended the Campaign. */
export function recordedHospitalPlaced(action: GameAction): readonly HeldForHospital[] {
    if (
        isCampaignSacrifice(action) ||
        isCampaignResolveVictory(action) ||
        isAnswerQuestion(action)
    ) {
        return action.metadata?.hospitalPlaced ?? []
    }
    return []
}

/**
 * Hospital — where the warbands it saved went, one clause per Hospital, naming its user by id:
 * "2 of Ann's warbands went to Hospital's site (Hospital)".
 */
export function hospitalPlacedWords(placed: readonly HeldForHospital[]): string[] {
    const byHolder = new Map<string, number>()
    for (const entry of placed) {
        byHolder.set(entry.playerId, (byHolder.get(entry.playerId) ?? 0) + entry.count)
    }
    const hospital = cardName(HOSPITAL)
    return [...byHolder].map(
        ([holderId, count]) =>
            `${count} of ${holderId}'s warbands went to ${hospital}'s site (${hospital})`
    )
}

export const VOW_OF_RENEWAL = 'denizen.discord.vow-of-renewal'

/** Vow of Renewal — who took the favor an action burned, recorded by every action that can burn it. */
export function recordedBurnedFavorTaken(action: GameAction): readonly BurnedFavorTaken[] {
    if (
        isAnswerConsent(action) ||
        isAnswerQuestion(action) ||
        isCampaign(action) ||
        isCampaignAttackPlans(action) ||
        isCampaignDefeatKills(action) ||
        isCampaignDefend(action) ||
        isCampaignResolveVictory(action) ||
        isCampaignSacrifice(action) ||
        isMuster(action) ||
        isPlayFacedownAdviser(action) ||
        isRecover(action) ||
        isSearch(action) ||
        isSearchResolve(action) ||
        isTrade(action) ||
        isTravel(action) ||
        isUseActionPower(action) ||
        isUseRestPower(action)
    ) {
        return action.metadata?.burnedFavorTaken ?? []
    }
    return []
}

/**
 * Vow of Renewal — "you take the [favor] instead": one clause per record entry, naming the taker by
 * id. The row's own player "took … back" only their own burned favor, and just "took" another's;
 * one favor is "the burned favor".
 */
export function burnedFavorTakenWords(
    taken: readonly BurnedFavorTaken[],
    actorId: string | undefined
): string[] {
    const vow = cardName(VOW_OF_RENEWAL)
    return taken.map(({ playerId, count, own }) => {
        const favor = count === 1 ? 'the burned favor' : `the ${count} burned favor`
        if (playerId !== actorId) return `${playerId} took ${favor} (${vow})`
        return own ? `took ${favor} back (${vow})` : `took ${favor} (${vow})`
    })
}

/** Engine words as History says them: rules unquoted, ids named, the Law's spelling. */
export function historyText(text: string, names: HistoryNames): string {
    return historyWords(nameIds(stripRules(text), names.site))
}

// "1 warbands" and "the top 1 cards" in engine summaries; the Law's spelling.
const ONE_OF_MANY = new RegExp(
    String.raw`\b1 ((?:[A-Za-z]+ )?)(warband|secret|card|relic|shield|skull|sword|adviser|denizen|site|banner)s\b`,
    'g'
)

/** Every row's words as the History says them: one of a thing is singular; "traveled", "defense". */
function historyWords(text: string): string {
    return text
        .replace(ONE_OF_MANY, '1 $1$2')
        .replace(/\btravelled\b/g, 'traveled')
        .replace(/\bdefence\b/g, 'defense')
}

/**
 * R-7.3.3, R-7.1.4, R-11.2, R-7.4, R-5.5.8 — what a triggered power, a Homeland, a modifier or a
 * battle plan did, as the row that set it off recorded it.
 */
export function recordedNotes(action: GameAction): readonly string[] {
    if (isSearchResolve(action)) {
        const meta = action.metadata
        return [
            ...(meta?.triggered ?? []),
            ...(meta?.sitePower ? [meta.sitePower] : []),
            ...(meta?.secondSitePower ? [meta.secondSitePower] : []),
            ...(meta?.modifierNotes ?? [])
        ]
    }
    if (isPlayFacedownAdviser(action)) {
        const meta = action.metadata
        return [...(meta?.sitePower ? [meta.sitePower] : []), ...(meta?.modifierNotes ?? [])]
    }
    if (isTravel(action) || isMuster(action) || isTrade(action) || isRecover(action)) {
        return action.metadata?.modifierNotes ?? []
    }
    if (isCampaign(action) || isCampaignAttackPlans(action) || isAnswerConsent(action)) {
        return action.metadata?.battle?.planNotes ?? []
    }
    if (isCampaignDefend(action) || isCampaignSacrifice(action) || isCampaignDefeatKills(action)) {
        return action.metadata?.planNotes ?? []
    }
    if (isCampaignResolveVictory(action)) return action.metadata?.triggered ?? []
    // R-5.5.8 — the plans and the end that waited on a banish's answer (Toll Roads, the Shrouded Wood).
    if (isAnswerQuestion(action)) return action.metadata?.triggered ?? []
    return []
}

/** R-11.10, Crop Rotation, R-5.1.4.I — the cards a site play discarded first, named in its line. */
function discardedFirstClause(
    play: SearchPlay,
    firsts: readonly string[],
    by: readonly string[] = []
): string {
    if (play !== SearchPlay.Site || firsts.length === 0) return ''
    return `, discarding ${listed(firsts.map(cardName))} first${inBrackets(by)}`
}

/** Land Warden — the second card's When Played, under that card's name once, as the kept card's is. */
function secondWhenPlayedClause(action: GameAction): string {
    if (!isSearchResolve(action)) return ''
    const second = action.metadata?.secondWhenPlayed
    if (!second) return ''
    const cardId = action.metadata?.secondPlayedCardId
    return `; ${cardId ? `${cardName(cardId)}: ${withoutCardName(second, cardId)}` : second}`
}

/** A stored note as a clause: what happened, then the card that did it in brackets. */
type NoteClause = { text: string; card?: string }

const CARD_NAMES: ReadonlySet<string> = new Set([
    ...cardDefinitions().map((card) => card.name),
    // R-2.9 — a ruined edifice's side prints its own name.
    ...EDIFICE_RECORDS.map((record) => record.ruined.name),
    ...RELIQUARY_MODIFIERS.map((trait) => trait.name)
])
const CARD_NOTE = /^([^:]+): ([\s\S]+)$/
const HOMELAND = /^(.+) \(Homeland\)$/
const SPECIAL_ENVOY = /^Special Envoy ends \S+'s Act Phase$/
const TYRANT = /^Tyrant killed a warband at (\S+)$/
const AWAITED_RETURN = /^sacrificed a warband from your board \(Awaited Return\)$/
const CARELESS = /^Careless: (.+)$/
const SECOND_WIND = 'Second Wind: the next Travel, and then a Campaign, cost no Supply'
// A note recorded with the reader's "you" read wrong for every other seat; the engine names the seat now.
const SAYS_YOU = /\byour?\b/i

/**
 * What a card did inside another row: "gained 1 warband (Dragonskin Drum)". A note whose subject
 * is the row's own player drops it; a note that names its card in another shape is reworded from
 * what it always means; an older note that says "you" is not shown.
 */
function noteClause(
    note: string,
    actorId: string | undefined,
    killedOwner?: WarbandOwner
): NoteClause | undefined {
    const deed = cardDeed(note, actorId, killedOwner)
    if (!deed) return undefined
    return deed.card ? { text: `${deed.did} (${deed.card})`, card: deed.card } : { text: deed.did }
}

/**
 * R-5.5.8 — a recorded note as the card that wrote it and what it did, worded as the rows word it;
 * a note that names no card, or is not shown, is not one.
 */
export function cardNote(note: string): { card: string; text: string } | undefined {
    const deed = cardDeed(note, undefined)
    return deed?.card === undefined ? undefined : { card: deed.card, text: deed.did }
}

/**
 * What a note says was done, and the card that did it when it names one. `killedOwner` is whose
 * warband the row's Tyrant killed, when the record says.
 */
function cardDeed(
    note: string,
    actorId: string | undefined,
    killedOwner?: WarbandOwner
): { did: string; card?: string } | undefined {
    // R-4.2 — Special Envoy's end of the Act Phase is named after the Travel's cost.
    if (SPECIAL_ENVOY.test(note)) return undefined
    // Tyrant kills one warband at the destination, the site the note names. R-10.13 — its words
    // name the owner, so its piece alone takes their colour; an older record leaves it the row's.
    const tyrant = TYRANT.exec(note)
    if (tyrant) {
        const killed =
            killedOwner === undefined
                ? '1 warband'
                : warbandsOf(1, killedOwner, (id) => id, actorId)
        return { did: `killed ${killed} at ${tyrant[1]}`, card: 'Tyrant' }
    }
    // Awaited Return sacrifices from the trader's own board.
    if (AWAITED_RETURN.test(note)) return { did: 'sacrificed 1 warband', card: 'Awaited Return' }
    // Careless gains one favor or, from an empty bank or under Vow of Poverty, none.
    const careless = CARELESS.exec(note)
    if (careless) {
        const gained = careless[1] === 'gained 1 favor' ? 1 : 0
        return { did: `gained ${gained} favor`, card: 'Careless' }
    }
    // R-5.5.8 — Second Wind's grant, on the spoils row (or the banish's answer) that recorded it.
    if (note === SECOND_WIND) return { did: 'free Travel and Campaign next', card: 'Second Wind' }
    if (SAYS_YOU.test(note)) return undefined
    const carded = CARD_NOTE.exec(note)
    const card = carded ? noteCard(carded[1]) : undefined
    if (!carded || card === undefined) return { did: note }
    const subject = actorId === undefined ? undefined : `${actorId} `
    const rest =
        subject && carded[2].startsWith(subject) ? carded[2].slice(subject.length) : carded[2]
    return { did: rest, card }
}

/** A note's prefix as the card it names: a card, a Reliquary trait, or a site's Homeland. */
function noteCard(prefix: string): string | undefined {
    if (CARD_NAMES.has(prefix)) return prefix
    const homeland = HOMELAND.exec(prefix)
    return homeland && CARD_NAMES.has(homeland[1]) ? `${homeland[1]}, Homeland` : undefined
}

/** R-7.4 — each modifier the row used and shows nothing for, once, in brackets after the cost. */
function cardsInBrackets(
    modifiers: readonly string[] | undefined,
    named: ReadonlySet<string>
): string {
    const cards = [
        ...new Set(
            (modifiers ?? []).map((modifier) => cardName(modifier.replace(/ \(must\)$/, '')))
        )
    ].filter((card) => !named.has(card))
    return cards.length > 0 ? ` (${cards.join(', ')})` : ''
}

/**
 * R-7.4 — the cards whose part of a row is its count: each is named once, after the gain it
 * changed ("mustered 3 warbands (Rowdy Pub) at Rowdy Pub"), not after the cost. Read from the
 * row's recorded `modifiers`, so an older record reads them too.
 */
const MUSTER_GAIN_CARDS: ReadonlySet<string> = new Set([
    'denizen.hearth.rowdy-pub',
    'denizen.discord.downtrodden',
    'denizen.beast.vow-of-beastkin'
])
const TRADE_GAIN_CARDS: Readonly<Record<TradeOption, ReadonlySet<string>>> = {
    [TradeOption.ForFavor]: new Set(['denizen.arcane.secret-signal', 'reliquary.careless']),
    [TradeOption.ForSecrets]: new Set(['denizen.beast.the-old-oak'])
}

/** The names of the row's cards that changed its gain, those not already named by a note. */
function gainCards(
    modifiers: readonly string[] | undefined,
    changers: ReadonlySet<string>,
    named: ReadonlySet<string>
): string[] {
    const ids = (modifiers ?? []).map((modifier) => modifier.replace(/ \(must\)$/, ''))
    return [...new Set(ids.filter((id) => changers.has(id)).map((id) => cardName(id)))].filter(
        (card) => !named.has(card)
    )
}

function inBrackets(cards: readonly string[]): string {
    return cards.length > 0 ? ` (${cards.join(', ')})` : ''
}

/**
 * R-7.1.2 — the Supply spent, then each card in use's own cost, then the other cards in brackets
 * after the cost ("spending 2 Supply and placing a secret on Great Spire (Wild Cry)"; with no
 * card cost, "spending 0 Supply (Special Envoy)").
 */
function costWith(spent: number | undefined, cards: string, paid: readonly string[] = []): string {
    const placing = paid.length > 0 ? ` and ${paid.join(' and ')}` : ''
    return cards || placing ? `, spending ${spent ?? 0} Supply${placing}${cards}` : supply(spent)
}

/** R-7.3.3 — the kept card's When Played follows it: "…: gained 4 Imperial warbands". */
function whenPlayedClause(
    whenPlayed: string | undefined,
    cardId: string | undefined,
    actorId: string,
    names: HistoryNames,
    viewerId: string | undefined
): string {
    if (!whenPlayed) return ''
    const shown = cardId ? withoutCardName(whenPlayed, cardId) : whenPlayed
    return `: ${namedNote(shown, actorId, names, viewerId)}`
}

/**
 * R-5.5.5, R-10.22 — where a sacrifice from a force in two places or more came from ("2 warbands
 * on their board and 1 at Plains"): a board's first, then the sites in the record's order. One
 * place, or a record from before the warbands were named, says only how many. A force of two
 * owners (a game from before revision 5) keeps each owner's count apart, in its owner's words as
 * the spoils' placements are, so each count is drawn in its owner's colour.
 */
function sacrificePlaces(
    kills: readonly WarbandGroup[],
    actorId: string,
    names: HistoryNames
): string | undefined {
    const counted = warbandPlaces(kills, actorId, names)
    const named = new Set(counted.map((c) => c.place)).size > 1
    if (new Set(counted.map((c) => c.owner)).size > 1) {
        return counted
            .map(
                ({ place, owner, count }) =>
                    `${warbandsOf(count, owner, names.player, actorId)}${named ? ` ${place}` : ''}`
            )
            .join(' and ')
    }
    if (!named) return undefined
    return counted
        .map(
            ({ place, count }, index) =>
                `${index === 0 ? plural(count, 'warband') : count} ${place}`
        )
        .join(' and ')
}

function placeOrder(group: WarbandGroup): number {
    return group.at.kind === 'board' ? 0 : 1
}

/** One owner's warbands at one place, counted together. */
export interface PlacedWarbands {
    place: string
    owner: WarbandOwner
    count: number
}

/**
 * R-10.22 — a force's groups by place and owner, a board's first: "at Plains", "on their board"
 * for the actor's own, "on Rhys's board" for another seat's (any seat's, with no actor).
 */
export function warbandPlaces(
    groups: readonly WarbandGroup[],
    actorId: string | undefined,
    names: HistoryNames
): PlacedWarbands[] {
    const counted: PlacedWarbands[] = []
    for (const group of [...groups].sort((a, b) => placeOrder(a) - placeOrder(b))) {
        if (group.count <= 0) continue
        const place =
            group.at.kind === 'site'
                ? `at ${names.site(group.at.siteId)}`
                : group.at.playerId === actorId
                  ? 'on their board'
                  : `on ${names.player(group.at.playerId)}'s board`
        const same = counted.find((c) => c.place === place && c.owner === group.owner)
        if (same) same.count += group.count
        else counted.push({ place, owner: group.owner, count: group.count })
    }
    return counted
}

/**
 * R-5.5.6.a — the defense's losses as picked: where each was killed, every owner in their own
 * words when the force held more than one. Picks that do not add up to the killed count (a loss a
 * card held back) say only how many were killed.
 */
function killedPlaces(
    kills: readonly WarbandGroup[],
    killed: number,
    actorId: string,
    names: HistoryNames
): string {
    const counted = warbandPlaces(kills, actorId, names)
    const [only] = counted
    if (only === undefined || counted.reduce((sum, c) => sum + c.count, 0) !== killed) {
        return `${plural(killed, 'warband')} killed`
    }
    if (new Set(counted.map((c) => c.owner)).size > 1) {
        const each = counted.map(
            ({ place, owner, count }) =>
                `${warbandsOf(count, owner, names.player, actorId)} ${place}`
        )
        return `killed ${each.join(' and ')}`
    }
    if (counted.length === 1) return `${plural(killed, 'warband')} killed ${only.place}`
    return `${plural(killed, 'warband')} killed: ${counted.map(({ place, count }) => `${count} ${place}`).join(' and ')}`
}

/** R-5.5.7.I — each placement names its owner, so its piece takes that owner's colour. */
function placementsClause(
    placements: readonly CampaignPlacement[],
    actorId: string,
    names: HistoryNames
): string | undefined {
    const placed = placements
        .filter((placement) => placement.count > 0)
        .map(
            (placement) =>
                `${warbandsOf(placement.count, placement.owner, names.player, actorId)} at ${names.site(placement.siteId)}`
        )
    return placed.length > 0 ? `placed ${placed.join(' and ')}` : undefined
}

// R-9.4 — a pile's region is public; the cards and what was seen are the actor's alone.
function outcomeClauses(action: GameAction, viewerId: string | undefined): string {
    const isActor = viewerId !== undefined && action.playerId === viewerId
    const parts = pileDepositsOf(action).map((deposit) => describeDeposit(deposit, isActor))
    const searchDiscards = describeSearchDiscards(action, isActor)
    if (searchDiscards) parts.unshift(searchDiscards)
    const merged = mergedPilesOf(action)
    if (merged) {
        parts.push(
            `the ${regionName(merged.from)} discard pile went onto the ${regionName(merged.to)} pile`
        )
    }
    const seen = actorOnlyOutcome(action, viewerId)
    if (seen?.peeked) parts.push(`you saw ${seen.peeked.map(cardName).join(', ')}`)
    if (seen?.relicToDeckBottom !== undefined) {
        parts.push(`you put ${cardName(seen.relicToDeckBottom)} on the bottom of the relic deck`)
    }
    return parts.length > 0 ? `; ${parts.join('; ')}` : ''
}

function describeDeposit(deposit: PileDeposit, isActor: boolean): string {
    const where = `${deposit.bottom ? 'the bottom of ' : ''}the ${regionName(deposit.region)} discard pile`
    return isActor
        ? `${deposit.cardIds.map(cardName).join(', ')} went to ${where}`
        : `cards went to ${where}`
}

// R-5.1.4, R-10.5 — how many and where are public; which cards, the searcher's alone.
function describeSearchDiscards(action: GameAction, isActor: boolean): string | undefined {
    if (!isSearchResolve(action) || !action.metadata) return undefined
    const meta = action.metadata
    if (meta.discardedCount === 0) return undefined
    const where = meta.discardToWorldDeck
        ? 'the bottom of the world deck'
        : `${meta.discardToBottom ? 'the bottom of ' : ''}the ${regionName(meta.discardPileRegion)} discard pile`
    const what = isActor
        ? meta.discardedCardIds.map(cardName).join(', ')
        : plural(meta.discardedCount, 'card')
    return `${what} went to ${where}`
}

function supply(spent: number | undefined): string {
    return spent !== undefined && spent > 0 ? `, spending ${spent} Supply` : ''
}

/** R-10.2 — the card whose free action this was, in brackets: Second Wind out of turn, any grant from revision 27. */
function freeActionClause(cardId: string | undefined): string {
    return cardId ? ` (free, ${cardName(cardId)})` : ''
}

/** Sneak Attack (revision 27) — a Campaign out of turn for no Supply, after its plans. */
function sneakAttackClause(sneakAttack: boolean | undefined): string {
    return sneakAttack ? ` (${cardName(SNEAK_ATTACK)}, free)` : ''
}

/** R-11.12, R-11.13 — each secret a Travel flipped: "; flipped 1 secret", "; flipped 2 secrets". */
function flippedClause(secrets: number): string {
    return secrets > 0 ? `; flipped ${plural(secrets, 'secret')}` : ''
}

const TOLL_GIVEN = /^(.+): gave a favor to (.+)$/
const TOLL_BURNED = /^(.+): burned a favor for the bandits$/

/**
 * R-7.1.4 — each toll the record says was paid, as its own clause, what was paid then the card
 * that asked it: "paid Rhys 1 favor (Toll Roads)", or the favor burned for the bandits. A note in
 * another form is skipped, and a record from before the field prints no clause.
 */
export function tollClauses(notes: readonly string[] | undefined, nameOf: NameOf): string {
    return (notes ?? [])
        .map((note) => {
            const given = TOLL_GIVEN.exec(note)
            if (given) return `; paid ${nameOf(given[2])} 1 favor (${cardName(given[1])})`
            const burned = TOLL_BURNED.exec(note)
            return burned ? `; burned 1 favor (${cardName(burned[1])})` : ''
        })
        .join('')
}

/** R-2.5 — a count of a banner's own token: favor for the People's Favor, secrets for the Darkest Secret. */
function bannerTokens(count: number, banner: Banner): string {
    return bannerTokenKind(banner) === 'favor' ? `${count} favor` : plural(count, 'secret')
}

/** "used Field Promotion", "used no battle plans": the plans a side used, by name. */
function usedPlans(planIds: readonly string[]): string {
    return planIds.length > 0 ? `used ${listed(planIds.map(planName))}` : 'used no battle plans'
}

// A record names a plan by its id; an older one by its name. An edifice's plan is printed on one
// side, which the plan names (Bandit Rampart).
export function planName(plan: string): string {
    if (!cardDefinition(plan)) return plan
    const side = cardPowers(plan).find((power) => power.timing === PowerTiming.BattlePlan)
    return side ? powerCardName(plan, side.powerIndex) : cardName(plan)
}

function describeActionCited(
    action: GameAction,
    names: HistoryNames,
    viewerId: string | undefined,
    named: ReadonlySet<string>,
    campaign: Campaign | undefined
): string {
    const nameOf = names.player
    if (isSetupChoice(action)) {
        // R-1.23.2 keeps the adviser facedown, so it is never named.
        const pile = action.metadata?.discardPileRegion
        // R-1.16 — the Chancellor's split of a bank too short for every site, sent only then.
        const split = action.siteFavor ?? []
        const placed = split.reduce((total, site) => total + site.favor, 0)
        return (
            `started at ${names.site(action.siteId)} and kept a card facedown` +
            (pile ? `, discarding 2 to the ${regionName(pile)} pile` : '') +
            (split.length > 0
                ? `; placed ${placed} favor: ${split.map((site) => `${cardName(site.siteCardId)} ${site.favor}`).join(', ')}`
                : '')
        )
    }
    if (isTravel(action)) {
        const meta = action.metadata
        // R-11.7 — the Shrouded Wood's ruler names the site in their answer.
        if (action.siteId === undefined) {
            const chooser = meta?.destinationChooser
            const ruler = chooser ? nameOf(chooser) : 'its ruler'
            if (meta?.paysAtPick) {
                // R-11.7-H2 — the cards declared at the start, in brackets, as a plain Travel names them.
                const cards = cardsInBrackets(meta.modifiers, named)
                return `set out from Shrouded Wood${cards}${freeActionClause(meta.freeActionOf)}; ${ruler} picks where`
            }
            return `left Shrouded Wood${supply(meta?.supplySpent)}; ${ruler} picks where`
        }
        const revealed = meta?.revealedSiteCardId
            ? `; revealed ${cardName(meta.revealedSiteCardId)}` +
              ((meta.relicsRevealed ?? 0) > 0
                  ? ` and ${plural(meta.relicsRevealed ?? 0, 'facedown relic')}`
                  : '')
            : ''
        return (
            `traveled to ${names.site(action.siteId)}` +
            costWith(meta?.supplySpent, cardsInBrackets(meta?.modifiers, named)) +
            tollClauses(meta?.tollsPaid, nameOf) +
            flippedClause(secretsFlipped(meta?.secretFlipped)) +
            revealed +
            freeActionClause(meta?.freeActionOf)
        )
    }
    if (isMuster(action)) {
        const meta = action.metadata
        const gainedBy = gainCards(meta?.modifiers, MUSTER_GAIN_CARDS, named)
        return (
            `mustered ${meta ? `${plural(meta.warbandsGained, 'warband')}${inBrackets(gainedBy)} ` : ''}at ${cardName(action.cardId)}` +
            costWith(
                meta?.supplySpent,
                cardsInBrackets(meta?.modifiers, new Set([...named, ...gainedBy]))
            )
        )
    }
    if (isTrade(action)) {
        // The token traded for is the option's, whatever came beside it (Careless).
        const meta = action.metadata
        const gained =
            action.option === TradeOption.ForFavor
                ? `${meta?.favorGained ?? 0} favor`
                : plural(meta?.secretsGained ?? 0, 'secret')
        const gainedBy = gainCards(meta?.modifiers, TRADE_GAIN_CARDS[action.option], named)
        return (
            `traded at ${cardName(action.cardId)} for ${gained}${inBrackets(gainedBy)}` +
            costWith(
                meta?.supplySpent,
                cardsInBrackets(meta?.modifiers, new Set([...named, ...gainedBy]))
            ) +
            tollClauses(meta?.tollsPaid, nameOf)
        )
    }
    if (isSearch(action)) {
        const from =
            action.drawFrom === SearchSource.WorldDeck
                ? 'the world deck'
                : 'their region’s discard pile'
        const meta = action.metadata
        const shown = meta?.revealedDraw
        const shownBy = shown ? new Set([...named, cardName(TRUTHFUL_HARP)]) : named
        // R-7.1.2 — a card in use that cost something is named by its cost, not again in brackets.
        const paid = paidModifiers(action.modifiers, meta?.modifiers)
        return (
            `searched ${from}` +
            costWith(
                meta?.supplySpent,
                cardsInBrackets(meta?.modifiers, new Set([...shownBy, ...paid.named])),
                paid.clauses
            ) +
            tollClauses(meta?.tollsPaid, nameOf) +
            (shown ? `; showed ${shown.map(cardName).join(', ')} (Truthful Harp)` : '') +
            (searchStoppedOnVision(action) ? '; the draw stopped on a Vision' : '')
        )
    }
    if (isSearchResolve(action)) {
        const meta = action.metadata
        const kept = meta?.playedCardId ?? meta?.revealedKeptCardId
        // R-5.1.4.II — an adviser is facedown unless played faceup, which shows it.
        const facedown =
            action.play === SearchPlay.Adviser &&
            action.faceUp !== true &&
            meta?.playedCardId === undefined
        // The searcher's own site and Vision: "your own" to them, "their own" to every other seat.
        const theirs = (words: string) => namedNote(words, action.playerId, names, viewerId)
        // Land Warden — the second card, worded as the kept card is and named only by the metadata, which holds it
        // only when the play showed it (R-9.4).
        const secondPlayed = ({ play, faceUp }: { play: SearchPlay; faceUp?: boolean }): string => {
            const shown = meta?.secondPlayedCardId
            // A Vision revealed as the second card, named as a revealed Vision is.
            if (play === SearchPlay.RevealedVision)
                return shown
                    ? `; ${theirs(`revealed ${cardName(shown)} as ${action.playerId}'s Vision`)}`
                    : ''
            const facedown = play === SearchPlay.Adviser && faceUp !== true && shown === undefined
            return (
                `; ${theirs(describePlay(play, `${action.playerId}'s`, shownCard(shown)))}` +
                (facedown ? ', facedown' : '')
            )
        }
        // R-5.1.4.I, New Growth — a kept card played to another site names it, as the facedown adviser's play does.
        // The card that allowed it is named once, on the Search's own row, which declared it.
        const keptPlay =
            action.play === SearchPlay.Site && action.toSiteId !== undefined
                ? `played it to ${names.site(action.toSiteId)}`
                : describePlay(action.play, `${action.playerId}'s`)
        return (
            `kept ${shownCard(kept)} and ${theirs(keptPlay)}` +
            (facedown ? ', facedown' : '') +
            discardedFirstClause(action.play, discardFirstCardIdsOf(action)) +
            gaining(meta?.secretsGained ?? 0, meta?.favorGained ?? 0, meta?.favorShort) +
            conspiracyTakeClause(action.play, action.conspiracy, action.playerId, names, viewerId) +
            whenPlayedClause(meta?.whenPlayed, kept, action.playerId, names, viewerId) +
            (action.secondPlay ? secondPlayed(action.secondPlay) : '')
        )
    }
    if (isSearchSwap(action)) return describeSearchSwap(action)
    if (isRecover(action)) {
        if (action.target.kind === RecoverTargetKind.Banner) {
            const paid = action.amountPaid ?? action.metadata?.amountPaid
            return (
                `recovered the ${bannerName(action.target.banner)}` +
                (paid === undefined ? '' : ` for ${bannerTokens(paid, action.target.banner)}`) +
                mockeryClause(action.metadata)
            )
        }
        const relic = action.metadata?.relicCardId
        return (
            (relic ? `recovered ${cardName(relic)}` : 'recovered a relic at their site') +
            supply(action.metadata?.supplySpent)
        )
    }
    if (isCampaign(action)) {
        const meta = action.metadata
        const against =
            action.defender.kind === 'bandits' ? 'the bandits' : nameOf(action.defender.playerId)
        const targets = listed(action.targets.map((target) => describeTarget(target, names.site)))
        // R-5.5.3 — the attacker's own plans, as declared; the bandits' compelled ones are the defense's.
        const plans = (action.plans ?? []).map((plan) => plan.cardId)
        const declared =
            `campaigned against ${against}${targets ? ` for ${targets}` : ''}` +
            freeActionClause(meta?.freeActionOf) +
            supply(meta?.supplySpent) +
            (plans.length > 0 ? `, using ${listed(plans.map(planName))}` : '') +
            sneakAttackClause(meta?.sneakAttack)
        // R-5.5.2.a — nothing is rolled until the Citizens asked have answered.
        if (meta?.awaitingAllies) return `${declared}; Citizens may join the defense`
        return meta?.battle
            ? `${declared}; ${describeBattle(meta.battle, true, names.site)}`
            : declared
    }
    if (isCampaignAttackPlans(action)) {
        const battle = action.metadata?.battle
        return (
            usedPlans((action.plans ?? []).map((plan) => plan.cardId)) +
            (battle ? `; ${describeBattle(battle, true, names.site)}` : '')
        )
    }
    if (isUseRestPower(action)) {
        return `rested with ${cardName(action.cardId)}${powerEffect(action, names, viewerId)}`
    }
    if (isCampaignDefend(action)) {
        const meta = action.metadata
        if (!meta) return usedPlans([])
        // R-5.5.3.a — while another defender still chooses, nothing is rolled; R-5.5.4-H1 — while
        // the defender may reroll, the attack waits.
        const pools =
            (meta.awaitingMore ?? []).length > 0
                ? `${meta.attackPool} attack dice against ${meta.defensePool} defense dice`
                : meta.heldAttackDice !== undefined
                  ? `${meta.heldAttackDice} attack dice against ${meta.defense} defense`
                  : `${meta.swords} swords against ${meta.defense} defense` +
                    skullsLostClause(meta.skullsKilled, campaign?.playerId) +
                    rampartClause(campaign?.metadata?.battle?.defenseBonusSites, names.site)
        return `${usedPlans(meta.plansUsed)}; ${pools}`
    }
    if (isCampaignSacrifice(action)) {
        const chooser = action.metadata?.awaitingLossesOf
        const sacrificed = plural(action.metadata?.sacrificed ?? action.sacrifice, 'warband')
        return (
            `sacrificed ${sacrificePlaces(action.sacrificeKills ?? [], action.playerId, names) ?? sacrificed} and ` +
            (action.metadata?.attackerVictorious ? 'won the battle' : 'lost the battle') +
            (chooser ? `; ${nameOf(chooser)} picks the defense's losses` : '')
        )
    }
    if (isCampaignSkullLosses(action)) {
        return describeSkullLosses(action.metadata?.killed ?? action.kills, names.site)
    }
    if (isCampaignDefeatKills(action)) {
        return `picked the defense's losses: ${killedPlaces(action.kills, action.metadata?.defeatKilled ?? 0, action.playerId, names)}`
    }
    if (isCampaignResolveVictory(action)) {
        return describeSpoils(action, names, viewerId)
    }
    if (isPlayFacedownAdviser(action)) {
        // R-6.1 plays the adviser faceup, which shows it, or discards it, which does not.
        const meta = action.metadata
        // R-7.4 — a card that chose where the play went is named after the place it chose.
        const usedFor = (cardId: string, did: boolean) =>
            did ? gainCards(meta?.modifiers, new Set([cardId]), named) : []
        const elsewhere = action.toSiteId
        const grew = usedFor(NEW_GROWTH, elsewhere !== undefined)
        const firsts = discardFirstCardIdsOf(action)
        const rotated = usedFor(CROP_ROTATION, firsts.length > 0)
        const horn = usedFor(CRACKED_HORN, meta?.discardToWorldDeck === true)
        const played = shownCard(meta?.playedCardId)
        // R-7.1.2 — a card in use that cost something is named by its cost, not again in brackets.
        const paid = paidModifiers(action.modifiers, meta?.modifiers)
        return (
            (action.play === SearchPlay.Site && elsewhere !== undefined
                ? `played ${played} to ${names.site(elsewhere)}${inBrackets(grew)}`
                : describeAdviserPlay(action.play, played)) +
            (meta?.discardToWorldDeck ? ` under the world deck${inBrackets(horn)}` : '') +
            discardedFirstClause(action.play, firsts, rotated) +
            paid.clauses.map((clause) => `, ${clause}`).join('') +
            gaining(meta?.secretsGained ?? 0, meta?.favorGained ?? 0, meta?.favorShort) +
            cardsInBrackets(
                meta?.modifiers,
                new Set([...named, ...grew, ...rotated, ...horn, ...paid.named])
            ) +
            conspiracyTakeClause(action.play, action.conspiracy, action.playerId, names, viewerId) +
            whenPlayedClause(
                meta?.whenPlayed,
                meta?.playedCardId,
                action.playerId,
                names,
                viewerId
            ) +
            tollClauses(meta?.tollsPaid, nameOf)
        )
    }
    if (isUseActionPower(action)) {
        // R-7.1.2 — Oracle's declared Search cards are paid with its use, so each is named by its cost.
        const paid = paidModifiers(action.modifiers, action.metadata?.modifiers)
        const cost = printedCost(action.cardId, action.powerIndex, paid.clauses)
        const toll = action.metadata?.tollMove
        if (toll) return tollMoveText(toll, names, viewerId, cost)
        // Forced Labor on Oracle — what the power did, then the toll with its card.
        const tolls = action.metadata?.tollsGiven ?? []
        const paying =
            tolls.length > 0 ? `; ${tollsGivenText(tolls, names, viewerId, action.playerId)}` : ''
        const effect =
            exchangeOffer(action, names) ??
            messengerMoves(action, names) ??
            powerEffect(action, names, viewerId)
        // R-7.4 — Oracle's Search modifiers, in brackets after the cost, as a Search's row names its own.
        const cards = cardsInBrackets(action.metadata?.modifiers, new Set(paid.named))
        return `used ${powerCardName(action.cardId, action.powerIndex)}${cost}${cards}${effect}${paying}`
    }
    if (isPeek(action)) {
        return 'peeked at a relic at their site'
    }
    if (isLetPeek(action)) {
        return describeLetPeek(action, nameOf, viewerId)
    }
    // R-7.6.3-H1 — a party asks the other to confirm their deal was kept, or closes it unconfirmed.
    if (isClaimDealKept(action)) {
        const asked = action.metadata?.askedPlayerId
        return `asked ${asked ? nameOf(asked) : 'the other party'} to confirm their Tribunal deal was kept`
    }
    if (isLeaveDealUnconfirmed(action)) {
        const deal = action.metadata?.deal
        const other = deal && otherPartyOf(deal, action.playerId)
        return `left the Tribunal deal${other ? ` with ${nameOf(other)}` : ''} unconfirmed; it is closed`
    }
    if (isMoveWarbands(action)) {
        const warbands = `${warbandsOf(action.count, action.owner, nameOf, action.playerId)} ${describeMove(action.move, nameOf)}`
        const asked = action.metadata?.awaitingConsentOf
        return asked
            ? `asked ${nameOf(asked)}'s permission to move ${warbands}`
            : `moved ${warbands}`
    }
    if (isAnswerConsent(action)) {
        return describeConsentAnswer(action.metadata, action.granted, nameOf, names.site)
    }
    if (isOfferCitizenship(action)) {
        // R-6.6.1 — the offer's terms, from its own record.
        const gives = transferParts(action.terms?.fromScepterHolder)
        const asks = transferParts(action.terms?.fromExile)
        return (
            `offered ${nameOf(action.exilePlayerId)} Citizenship, ` +
            listed([`the relic on ${reliquaryLabel(action.reliquarySlotId)}`, ...gives]) +
            (asks.length > 0 ? `, for ${listed(asks)}` : '')
        )
    }
    if (isResolveCitizenshipOffer(action)) {
        const unreplaced = action.metadata?.outcome?.unreplacedCount ?? 0
        // R-6.6.2-H1 — Ring of Devotion's holder places no purple warbands at sites.
        const removedFromSites = action.metadata?.outcome?.removedFromSitesCount ?? 0
        return action.granted
            ? 'accepted Citizenship' +
                  (unreplaced > 0
                      ? `, removing ${plural(unreplaced, 'warband')} for want of Imperial ones`
                      : '') +
                  (removedFromSites > 0
                      ? `; ${plural(removedFromSites, 'warband')} on the map ${removedFromSites === 1 ? 'was' : 'were'} removed (${cardName(RING_OF_DEVOTION)})`
                      : '')
            : 'refused Citizenship'
    }
    if (isAnswerQuestion(action)) {
        const meta = action.metadata
        // R-11.7 — the pick, or the toll's answer that settled it (the ruler is then the mover), or
        // the traveller's Way Station answer, which records the ruler (R-11.7-H3).
        if (meta?.woodPick) {
            const toll = meta.tollMove
            const rulerId = meta.woodPick.chooserPlayerId ?? toll?.moverPlayerId ?? action.playerId
            return describeWoodPick(meta.woodPick, rulerId, names, viewerId, toll?.toll)
        }
        // R-11.7-H2 — the ruler kept the traveller in place: the traveller's row, the ruler's pick.
        if (meta?.woodStay) {
            return nameSeats(
                `stayed at ${names.site(meta.woodStay.siteId)} (${action.playerId}'s pick)`,
                names,
                viewerId,
                meta.woodStay.travelerPlayerId
            )
        }
        if (meta?.tollMove) return tollMoveText(meta.tollMove, names, viewerId)
        if (!meta) return 'answered a question'
        if (meta.kind === PowerQuestionKind.DragonskinDrum)
            return drumText(meta.cardId, meta.warbandGain)
        // R-11.7-H2 — Hospitality's bank after the Wood ruler's pick, as any Travel's gain reads.
        if (meta.kind === PowerQuestionKind.HospitalityBank) {
            const gain = noteClause(meta.summary, action.playerId)?.text ?? meta.summary
            return namedNote(gain, action.playerId, names, viewerId)
        }
        // Squalid District — its ruler's answer, the ruined side named after it.
        if (meta.kind === PowerQuestionKind.AdjustEndDie) {
            return `${meta.summary} (${edificeName(meta.cardId, true)})`
        }
        // R-7.1.3-H2 — Gambling Hall's bank once the roll stood, read as Hospitality's bank reads.
        if (meta.kind === PowerQuestionKind.GamblingHallBank) {
            return namedNote(
                `${meta.summary} (${cardName(meta.cardId)})`,
                action.playerId,
                names,
                viewerId
            )
        }
        const answer = action.answer
        // R-7.6.3-H1 — the asked party's word on a claimed deal; the claimant is the deal's other party.
        const claimant = meta.answeredDeal && otherPartyOf(meta.answeredDeal, action.playerId)
        if (answer.kind === PowerQuestionKind.DealKept && claimant) {
            return answer.kept
                ? `confirmed the Tribunal deal with ${nameOf(claimant)} was kept; it is closed`
                : `answered not kept; the deal with ${nameOf(claimant)} stays open`
        }
        // The Gathering — the proposal's terms, from the answer's own record.
        if (answer.kind === PowerQuestionKind.GatheringFloor && answer.proposal) {
            const { withPlayerId, terms } = answer.proposal
            return `${cardName(meta.cardId)}: ${offerText(withPlayerId, terms, action.playerId, names)}`
        }
        // False Prophet — its warband on the Vision died, then the Vision was played or discarded; from revision 32
        // with the Search cards acting on it and Forced Labor's toll, or none when that could not be paid.
        const vision = PROPHESIED.exec(meta.summary)?.[0]
        if (answer.kind === PowerQuestionKind.PlayOrDiscardVision && vision) {
            const play =
                answer.play === SearchPlay.Adviser
                    ? `${describePlay(answer.play)}, facedown`
                    : describePlay(answer.play)
            return (
                `${cardName(meta.cardId)}: 1 warband on ${cardName(vision)} died; ${play}` +
                (answer.play === SearchPlay.Discard ? prophesiedDiscardWhere(meta) : '') +
                cardsInBrackets(meta.modifiers, new Set()) +
                (meta.tollsUnpaid ?? []).map((id) => `; no favor for ${cardName(id)}`).join('') +
                tollClauses(meta.tollsPaid, nameOf)
            )
        }
        // Inquisitor — the Conspiracy it found, played faceup: what it took, from the answer.
        if (
            answer.kind === PowerQuestionKind.PlayOrDiscardConspiracy &&
            answer.play &&
            answer.facedown !== true
        ) {
            return (
                `${cardName(meta.cardId)}: ${describePlay(SearchPlay.Conspiracy)}` +
                conspiracyTakeClause(
                    SearchPlay.Conspiracy,
                    answer.conspiracy,
                    action.playerId,
                    names,
                    viewerId
                )
            )
        }
        const summary = meta.summary + heldAttackClause(meta.heldAttack)
        return `${cardName(meta.cardId)}: ${namedSummary(summary, meta.cardId, action.playerId, names, viewerId)}`
    }
    if (isExileCitizen(action)) {
        // R-6.7 — the exiler pays the Citizen they throw out; R-9.3's leftover Imperial warbands are worth a clause.
        const meta = action.metadata
        return (
            `exiled ${nameOf(action.citizenPlayerId)}` +
            ((meta?.favorGiven ?? 0) > 0 ? `, giving them ${meta?.favorGiven} favor` : '') +
            unreplacedClause(meta?.unreplacedCount ?? 0, meta?.unreplacedReturned === true)
        )
    }
    if (isSelfExile(action)) {
        // R-6.8, R-10.11 — the favor goes to the Grand Scepter's holder, named once the record keeps them.
        const meta = action.metadata
        const holderId = meta?.scepterHolderId
        return (
            'went into exile' +
            ((meta?.favorGiven ?? 0) > 0
                ? `, giving ${meta?.favorGiven} favor to ${holderId ? nameOf(holderId) : 'the Grand Scepter’s holder'}`
                : '') +
            unreplacedClause(meta?.unreplacedCount ?? 0, meta?.unreplacedReturned === true)
        )
    }
    if (isResolveWake(action)) {
        // R-4.1.3's Usurper flip decides R-3.1 at the next Wake.
        return [
            'began the turn',
            ...wakeDone(action),
            ...(action.metadata?.flippedToUsurper
                ? ['the Oathkeeper title flipped to Usurper']
                : []),
            ...(action.metadata?.flippedToMob ? ['the People’s Favor flipped to Mob'] : [])
        ].join('; ')
    }
    if (isEndActPhase(action)) return 'ended the Act Phase'
    if (isForgoFreeAction(action)) {
        assertExists(action.metadata, 'a free action given up records which')
        return action.metadata.forgone === ActionType.Campaign
            ? 'gave up the free Campaign'
            : 'gave up the free Travel'
    }
    if (isCompleteRest(action)) {
        const roll = action.metadata?.endDieRoll
        return (
            'rested' +
            (roll !== undefined ? `, rolling ${roll} on the end die` : '') +
            (action.metadata?.endedRound ? '; the round ended' : '')
        )
    }
    if (isRollEndDie(action)) {
        const roll = action.metadata?.roll
        return roll === undefined ? 'rolled the end die' : `rolled the end die: ${roll}`
    }
    if (isResolveOathkeeper(action)) {
        return `gave the Oathkeeper title to ${nameOf(action.chosenPlayerId)}`
    }
    if (isTransferOathkeeper(action)) {
        if (action.toPlayerId === undefined) return 'lost the Oathkeeper title; nobody holds it'
        return action.fromPlayerId === undefined
            ? 'took the Oathkeeper title'
            : `took the Oathkeeper title from ${nameOf(action.fromPlayerId)}`
    }
    return UNDESCRIBED
}

const TRUTHFUL_HARP = 'relic.truthful-harp'
const NEW_GROWTH = 'denizen.beast.new-growth'
const CROP_ROTATION = 'denizen.hearth.crop-rotation'
const CRACKED_HORN = 'relic.cracked-horn'
const SNEAK_ATTACK = 'denizen.discord.sneak-attack'
// False Prophet's answer names the Vision it played or discarded.
const PROPHESIED = /\bvision\.[a-z0-9-]+/

/**
 * False Prophet's discard, where it went when a card chose it or a toll went unpaid: "under the world deck", or
 * "to [the bottom of] the <region> discard pile". Otherwise the usual pile, unsaid.
 */
function prophesiedDiscardWhere(meta: AnswerQuestionMetadata): string {
    if (meta.discardToWorldDeck) return ' under the world deck'
    const chosen = (meta.modifiers?.length ?? 0) > 0 || (meta.tollsUnpaid?.length ?? 0) > 0
    if (!chosen || meta.discardPileRegion === undefined) return ''
    return ` to ${meta.discardToBottom ? 'the bottom of ' : ''}the ${regionName(meta.discardPileRegion)} discard pile`
}

/**
 * What a play gained: "gaining 1 secret", "gaining 2 favor". R-9.3 — a site play whose favor came up short says
 * why: "gaining no favor: the Beast bank was empty", "gaining 1 favor: the Hearth bank ran out".
 */
function gaining(secrets: number, favor: number, short: readonly FavorShort[] = []): string {
    const gained = [
        ...(secrets > 0 ? [plural(secrets, 'secret')] : []),
        ...(favor > 0 ? [`${favor} favor`] : short.length > 0 ? ['no favor'] : [])
    ]
    const why = short.map(
        ({ suit, ranOut }) => `the ${suitName(suit)} bank ${ranOut ? 'ran out' : 'was empty'}`
    )
    if (gained.length === 0) return ''
    return `, gaining ${listed(gained)}` + (why.length > 0 ? `: ${listed(why)}` : '')
}

/**
 * Relic Hunter — the relics sent to the bottom of the relic deck, each clause naming the card: one
 * from the defender's board by name and whose it was; a facedown one from a site by name to the
 * attacker alone (R-9.4). The Obsidian Cage sent down is told on its own, then where its warbands
 * went back (R-10.13-H1).
 */
function bottomedClauses(
    action: CampaignResolveVictory,
    defender: string,
    names: HistoryNames,
    viewerId: string | undefined
): string[] {
    const held = action.bottomRelicIds ?? []
    const facedown = action.bottomRelicSlotIds ?? []
    const known = (action.metadata?.relicsToDeckBottom ?? []).filter((id) => !held.includes(id))
    const sites =
        viewerId === action.playerId && known.length === facedown.length
            ? listed(known)
            : facedown.length === 1
              ? 'a facedown relic'
              : `${facedown.length} facedown relics`
    const wentBack = action.metadata?.cageWentBack
    const cage = wentBack !== undefined && held.includes(OBSIDIAN_CAGE_ID)
    const others = cage ? held.filter((id) => id !== OBSIDIAN_CAGE_ID) : held
    const down = (relics: string) => `put ${relics} on the bottom of the relic deck (Relic Hunter)`
    return [
        ...(others.length > 0 ? [down(`${listed(others)} from ${defender}`)] : []),
        ...(cage
            ? [
                  down(`${listed([OBSIDIAN_CAGE_ID])} from ${defender}`),
                  namedNote(wentBack, action.playerId, names, viewerId)
              ]
            : []),
        ...(facedown.length > 0 ? [down(sites)] : [])
    ]
}

/**
 * R-5.5.7 — the spoils one step at a time: the placements (I), the relics taken, those sent to the
 * bottom of the relic deck, and the banners seized with what their seizing burned (II), the banish
 * and the defender's burn (III), then a toll the banish met. A record without the defender names
 * them by their role.
 */
function describeSpoils(
    action: CampaignResolveVictory,
    names: HistoryNames,
    viewerId: string | undefined
): string {
    const meta = action.metadata
    const defender = meta?.defenderPlayerId ? names.player(meta.defenderPlayerId) : 'the defender'
    const banners = meta?.bannersSeized ?? []
    const seizeBurned = meta?.seizeBurned ?? 0
    const [only] = banners
    const burning =
        seizeBurned <= 0
            ? ''
            : banners.length === 1 && only !== undefined
              ? `, burning ${bannerTokens(seizeBurned, only)} from it`
              : `, burning ${seizeBurned} from them`
    const taken = meta?.relicsTaken ?? []
    const toll = meta?.tollMove
    const parts = [
        placementsClause(action.placements, action.playerId, names),
        taken.length > 0 ? `took ${listed(taken)}` : undefined,
        ...bottomedClauses(action, defender, names, viewerId),
        banners.length > 0
            ? `seized ${listed(banners.map((banner) => `the ${bannerName(banner)}`))}${burning}`
            : undefined,
        meta?.banishedToSiteId
            ? `banished ${defender} to ${names.site(meta.banishedToSiteId)}`
            : undefined,
        (meta?.favorBurned ?? 0) > 0
            ? `burned ${meta?.favorBurned} favor from ${defender}`
            : undefined,
        toll && toll.outcome !== PowerMoveTollOutcome.Asked
            ? tollStoryText(toll, names, viewerId)
            : undefined
    ].flatMap((part) => (part === undefined ? [] : [part]))
    return parts.length > 0 ? `took the spoils: ${parts.join('; ')}` : 'took the spoils'
}

/** R-10.8 — an exchange offered, from its own record: "offered Rhys 2 favor for Plains (…)". */
function offerText(
    withPlayerId: string,
    terms: ExchangeTerms,
    proposerId: string,
    names: HistoryNames
): string {
    const gives = transferParts(terms.fromProposer, { receiverId: withPlayerId, proposerId, names })
    const asks = transferParts(terms.fromCounterparty, {
        receiverId: proposerId,
        proposerId,
        names
    })
    return `offered ${names.player(withPlayerId)} ${gives.length > 0 ? listed(gives) : 'nothing'} for ${asks.length > 0 ? listed(asks) : 'nothing'}`
}

/** Deed Writer, Tinker's Fair, The Tribunal — the binding exchange its choices proposed. */
function exchangeOffer(action: UseActionPower, names: HistoryNames): string | undefined {
    const exchange = (action.choices ?? []).find(
        (choice) => choice.kind === PowerChoiceKind.Exchange
    )
    if (exchange?.kind !== PowerChoiceKind.Exchange) return undefined
    return `: ${offerText(exchange.withPlayerId, exchange.terms, action.playerId, names)}`
}

/**
 * One side of an exchange or a Citizenship offer from the record alone: never today's board, so an
 * adviser is "an adviser" (R-9.4) and a site's warbands are the receiver's who move in.
 */
function transferParts(
    transfer: (ExchangeTransfer & CitizenshipTransfer) | undefined,
    site?: { receiverId: string; proposerId: string; names: HistoryNames }
): string[] {
    if (!transfer) return []
    return [
        ...((transfer.favor ?? 0) > 0 ? [`${transfer.favor} favor`] : []),
        ...((transfer.secrets ?? 0) > 0 ? [plural(transfer.secrets ?? 0, 'secret')] : []),
        ...(transfer.relicCardIds ?? []).map(cardName),
        ...(transfer.banners ?? []).map((banner) => `the ${bannerName(banner)}`),
        ...(site
            ? (transfer.sites ?? []).map(
                  (given) =>
                      `${site.names.site(given.siteId)} (${warbandsOf(given.warbands, site.receiverId, site.names.player, site.proposerId)} move in)`
              )
            : []),
        ...(transfer.adviserRows ?? []).map(() => 'an adviser')
    ]
}

/** R-11.7 — the traveller's row: where the ruler sent them, what they paid, and what fired there. */
function describeWoodPick(
    pick: ShroudedWoodPick,
    rulerId: string,
    names: HistoryNames,
    viewerId: string | undefined,
    toll?: PaidToll
): string {
    // Toll Roads, paid before the Supply, then what fired at the site.
    const tollClause = toll ? `; ${paidTollClause(toll)}` : ''
    const notes = (pick.notes ?? [])
        .flatMap((note) => {
            const clause = noteClause(note, pick.travelerPlayerId, pick.warbandOwner)
            return clause ? [`; ${clause.text}`] : []
        })
        .join('')
    // R-11.7-H2 — a declared card is named only where it set the price ("spending 0 Supply (Tents)").
    const cost = costWith(pick.supplySpent, inBrackets((pick.pricedBy ?? []).map(cardName)))
    // R-11.7-H2 — Hospitality's gain names its bank as any Travel's does ("the Order bank").
    return namedBanks(
        nameSeats(
            `traveled from Shrouded Wood to ${names.site(pick.siteId)} (${rulerId}'s pick)${cost}${tollClause}${notes}`,
            names,
            viewerId,
            pick.travelerPlayerId
        )
    )
}

/** R-5.1.2 — public from the record's own flag; a Search recorded before it shows its stop to the drawer alone. */
export function searchStoppedOnVision(action: Search): boolean {
    return (
        action.metadata?.stoppedOnVision === true || action.metadata?.draw?.stoppedOnVision === true
    )
}

/** R-7.1.2 — a printed cost as the History says it was paid, placed on `on` ("it", or a card's name). */
function costClauses(cost: PowerCost, on: string): string[] {
    const counted = (count: number, noun: string) =>
        count === 1 ? `a ${noun}` : `${count} ${noun}${noun === 'secret' ? 's' : ''}`
    const placed = [
        ...(cost.placeFavor > 0 ? [counted(cost.placeFavor, 'favor')] : []),
        ...(cost.placeSecret > 0 ? [counted(cost.placeSecret, 'secret')] : [])
    ]
    const burned = [
        ...(cost.burnFavor > 0 ? [counted(cost.burnFavor, 'favor')] : []),
        ...(cost.burnSecret > 0 ? [counted(cost.burnSecret, 'secret')] : [])
    ]
    return [
        ...(placed.length > 0 ? [`placing ${placed.join(' and ')} on ${on}`] : []),
        ...(burned.length > 0 ? [`burning ${burned.join(' and ')}`] : [])
    ]
}

/**
 * R-7.1.2 — the cost printed on the card, as the History says it was paid, then the costs of the
 * cards in use beside it (`paid`): "placing 2 secrets on it and placing a secret on Great Spire".
 */
function printedCost(cardId: string, powerIndex: number, paid: readonly string[] = []): string {
    const cost = cardPower(cardId, powerIndex)?.cost
    const clauses = [...(cost ? costClauses(cost, 'it') : []), ...paid]
    return clauses.length > 0 ? `, ${clauses.join(' and ')}` : ''
}

/**
 * R-7.1.2, R-7.4 — the cards in use whose printed cost was paid, each by its cost ("placing a secret on
 * Great Spire"): those declared that the record says acted, a mandatory one aside (it is not paid for).
 * `named` holds the cards a clause names, which the brackets then leave out.
 */
function paidModifiers(
    declared: readonly ModifierUse[] | undefined,
    acted: readonly string[] | undefined
): { clauses: string[]; named: string[] } {
    const paid = new Set((acted ?? []).filter((entry) => !entry.endsWith(' (must)')))
    const clauses: string[] = []
    const named: string[] = []
    for (const use of declared ?? []) {
        const cost = paid.has(use.cardId) ? cardPower(use.cardId, use.powerIndex)?.cost : undefined
        if (!cost) continue
        clauses.push(...costClauses(cost, cardName(use.cardId)))
        if (cost.placeFavor + cost.placeSecret > 0) named.push(cardName(use.cardId))
    }
    return { clauses, named }
}

function powerEffect(
    action: UseActionPower | UseRestPower,
    names: HistoryNames,
    viewerId: string | undefined
): string {
    const summary = action.metadata?.summary
    if (!summary) return ''
    return `: ${namedSummary(summary, action.cardId, action.playerId, names, viewerId)}`
}

const MESSENGER = 'denizen.order.messenger'

/**
 * Messenger's moves from the action's own choices, as the engine pairs them (warbands, then the
 * site they go to, else the board): the sites as printed, in older games too.
 */
function messengerMoves(action: UseActionPower, names: HistoryNames): string | undefined {
    if (action.cardId !== MESSENGER) return undefined
    const choices = action.choices ?? []
    const moves = choices.flatMap((choice, i) => {
        if (choice.kind !== PowerChoiceKind.Warbands) return []
        const next = choices[i + 1]
        const { at, owner, count } = choice.group
        const from = at.kind === 'board' ? 'board' : names.site(at.siteId)
        const to = next?.kind === PowerChoiceKind.Site ? names.site(next.siteId) : 'board'
        return [`${warbandsOf(count, owner, names.player, action.playerId)} ${from} → ${to}`]
    })
    return moves.length > 0 ? `: ${moves.join('; ')}` : undefined
}

/** An engine summary as a History row reads it: every seat named, "you" for the viewer alone. */
function namedSummary(
    summary: string,
    cardId: string,
    actorId: string,
    names: HistoryNames,
    viewerId: string | undefined
): string {
    return namedNote(withoutCardName(summary, cardId), actorId, names, viewerId)
}

export function namedNote(
    note: string,
    actorId: string | undefined,
    names: HistoryNames,
    viewerId: string | undefined
): string {
    return namedPiles(namedBanks(nameSeats(note, names, viewerId, actorId)))
}

// Older games' summaries wrote a region's id where the board prints its name: "the cradle discard
// pile", and Convoys' "onto the cradle pile". Only those phrases, whole words in lower case, are named.
function namedPiles(text: string): string {
    return Object.values(Region).reduce((named, region) => {
        const name = regionName(region)
        return named
            .replace(
                new RegExp(`\\bthe ${region} discard pile\\b`, 'g'),
                `the ${name} discard pile`
            )
            .replace(new RegExp(`\\bonto the ${region} pile\\b`, 'g'), `onto the ${name} pile`)
    }, text)
}

/** R-4.1.1, R-4.1.4 — the People's Favor steps and the site's take; R-4.1.2's win ends the Wake before the take. */
function wakeDone(action: ResolveWake): string[] {
    const steps = action.favorSteps.map((step) =>
        step.kind === 'place'
            ? 'placed 1 favor on the People’s Favor'
            : `returned 1 favor to the ${suitName(step.toSuit)} bank`
    )
    const took =
        action.sitePowerTake && !action.metadata?.wonBy
            ? [`took 1 ${action.sitePowerTake} from their site`]
            : []
    return [...steps, ...took]
}

function withoutCardName(summary: string, cardId: string): string {
    // R-2.9 — an edifice's summary begins with the side used.
    const edifice = EDIFICE_RECORDS.find((record) => record.id === cardId)
    const names = edifice ? [edifice.intact.name, edifice.ruined.name] : [cardName(cardId)]
    const prefix = names.map((name) => `${name}: `).find((p) => summary.startsWith(p))
    return prefix ? summary.slice(prefix.length) : summary
}

function namedBanks(text: string): string {
    return Object.values(Suit).reduce(
        (named, suit) => named.replaceAll(`the ${suit} bank`, `the ${suitName(suit)} bank`),
        text
    )
}

/** R-9.3, R-6.7-H1 — an exile's own warbands ran short: the rest stayed Imperial, or went back. */
function unreplacedClause(count: number, returned: boolean): string {
    if (count <= 0) return ''
    return returned
        ? `, returning ${plural(count, 'Imperial warband')} to the Chancellor’s bank`
        : `, with ${plural(count, 'warband')} left Imperial`
}

/**
 * R-5.1.4.IV — what a Conspiracy play did after "played the Conspiracy": the secret it burned and
 * what it took from whom, as a taken relic and a seized banner read elsewhere, or that it took
 * nothing. A take is public, so every viewer reads it. The row holds no state from before the play,
 * so a take declined and one with no one to take from read alike. Any other play has no clause.
 */
function conspiracyTakeClause(
    play: SearchPlay | undefined,
    conspiracy: ConspiracyPlay | undefined,
    actorId: string,
    names: HistoryNames,
    viewerId: string | undefined
): string {
    if (play !== SearchPlay.Conspiracy) return ''
    if (!conspiracy) return ' and took nothing'
    const { take, targetPlayerId } = conspiracy
    const taken =
        take.kind === 'relic'
            ? `took ${cardName(take.cardId)}`
            : `seized the ${bannerName(take.banner)}`
    return ` and burned 1 secret; ${namedNote(`${taken} from ${targetPlayerId}`, actorId, names, viewerId)}`
}

function describeAdviserPlay(play: SearchPlay, card: string): string {
    switch (play) {
        case SearchPlay.Site:
            return `played ${card} to their site`
        case SearchPlay.Adviser:
            return `turned ${card} faceup as an adviser`
        case SearchPlay.RevealedVision:
            return `revealed ${card} as their Vision`
        case SearchPlay.Conspiracy:
            return 'played the Conspiracy'
        case SearchPlay.Discard:
            return `discarded ${card}`
    }
}

/**
 * A card's play; a Search names whose site by the searcher's id (`p1's`), for `namedNote` to word, and Land Warden's
 * second card by its name in place of "it".
 */
function describePlay(play: SearchPlay, whose = 'their', card = 'it'): string {
    switch (play) {
        case SearchPlay.Site:
            return `played ${card} to ${whose} site`
        case SearchPlay.Adviser:
            return `played ${card} as an adviser`
        case SearchPlay.RevealedVision:
            return `revealed ${card} as a Vision`
        case SearchPlay.Conspiracy:
            return 'played the Conspiracy'
        case SearchPlay.Discard:
            return `discarded ${card}`
    }
}

function describeTarget(target: CampaignTarget, site: HistoryNames['site']): string {
    return campaignTargetText(target, { site, relicSlot: () => 'a site' })
}

/** R-5.5.5 — where the skulls killed, as the attacker picked: the board is always their own. */
function describeSkullLosses(killed: readonly WarbandGroup[], site: HistoryNames['site']): string {
    const places = killed
        .filter((group) => group.count > 0)
        .map((group) => ({
            count: group.count,
            where: group.at.kind === 'board' ? 'on their board' : `at ${site(group.at.siteId)}`
        }))
    const total = places.reduce((sum, place) => sum + place.count, 0)
    const [only, ...more] = places
    if (!only) return `lost ${total} to skulls`
    if (more.length === 0) return `lost ${total} to skulls, ${only.where}`
    return `lost ${total} to skulls: ${places.map(({ count, where }) => `${count} ${where}`).join(', ')}`
}

/**
 * R-5.5.4, R-5.5.5 — the roll and what the skulls killed, the dice while the defending side
 * still chooses its plans, and the attack dice against the defense while the defender may reroll
 * (R-5.5.4-H1). The skulls kill the attacker's warbands: on another seat's row the attacker is
 * named, with no piece in that seat's colour.
 */
function describeBattle(
    battle: CampaignBattleMetadata,
    attackersRow: boolean,
    site: HistoryNames['site']
): string {
    if (battle.awaitingDefender) {
        return `${battle.attackPool} attack dice against ${battle.defensePool} defense dice`
    }
    if (battle.heldAttackDice !== undefined) {
        return `${battle.heldAttackDice} attack dice against ${battle.defense} defense`
    }
    const skulls = battle.skullsKilled
    const lost = attackersRow
        ? skulls > 0
            ? `; lost ${plural(skulls, 'warband')} to skulls`
            : ''
        : skullsLostClause(skulls, undefined)
    return `${battle.swords} swords against ${battle.defense} defense${lost}${rampartClause(battle.defenseBonusSites, site)}`
}

/**
 * Great Spire — R-9.4: the searcher sees the cards that went and came in; with Truthful Harp the
 * others saw the drawn ones go, never what came in (its Q&A); otherwise only how many.
 */
function describeSearchSwap(action: SearchSwap): string {
    const spire = `(${cardName(GREAT_SPIRE)})`
    const out = action.swappedCardIds
    const incoming = action.metadata?.incomingCardIds
    if (out && incoming) {
        return `swapped ${listed(out.map(cardName))} for ${listed(incoming.map(cardName))} from the Dispossessed ${spire}`
    }
    const shown = action.metadata?.revealedSwappedCardIds
    if (shown) return `swapped ${listed(shown.map(cardName))} with the Dispossessed ${spire}`
    const count = action.metadata?.count ?? out?.length ?? 0
    return `swapped ${plural(count, 'card')} with the Dispossessed ${spire}`
}

/** Sprawling Rampart — the targeted sites it added a defense die to, on the row that rolls. */
function rampartClause(siteIds: readonly string[] | undefined, site: HistoryNames['site']): string {
    if (!siteIds || siteIds.length === 0) return ''
    return `; 1 more defense die for ${siteIds.map(site).join(', ')} (${cardName(SPRAWLING_RAMPART)})`
}

/**
 * Hall of Mockery — a Recover leaves the People's Favor on its Mob side: it stays there, or goes
 * there from the other side (R-5.4.4 would have turned it).
 */
function mockeryClause(meta: RecoverMetadata | undefined): string {
    if (!meta?.flippedToMob) return ''
    const where = meta.mobSideBefore ? 'stays on' : 'goes to'
    return `; it ${where} its Mob side (${edificeName(HALL_OF_DEBATE, true)})`
}

const SPRAWLING_RAMPART = 'edifice.order.sprawling-rampart'
const HALL_OF_DEBATE = 'edifice.hearth.hall-of-debate'
const GREAT_SPIRE = 'edifice.arcane.great-spire'

/**
 * R-5.5.5 — the attacker's warbands the skulls killed, on another seat's row: the attacker by id
 * for the row to name, their warbands held as theirs; a row that cannot name them says "the attacker".
 */
function skullsLostClause(skulls: number, attackerId: string | undefined): string {
    if (!(skulls > 0)) return ''
    return attackerId
        ? `; ${attackerId} lost ${plural(skulls, 'warband')} to skulls`
        : `; the attacker lost ${skulls} to skulls`
}

/**
 * R-5.5.4-H1 — the held attack the answer rolled: its swords against the defense, and the attacker's
 * warbands its skulls took, the attacker by id for the row to name.
 */
function heldAttackClause(held: HeldAttackRoll | undefined): string {
    if (!held) return ''
    const skulls = held.skullsKilled === 1 ? 'a skull' : 'skulls'
    const lost =
        held.skullsKilled > 0
            ? `; ${held.attackerPlayerId} lost ${plural(held.skullsKilled, 'warband')} to ${skulls}`
            : ''
    return `. ${held.swords} swords against ${held.defense} defense${lost}`
}

// R-6.5.a, R-6.5.b, R-5.5.2.a — the answer names what was asked of the answering player.
function describeConsentAnswer(
    meta: AnswerConsentMetadata | undefined,
    granted: boolean,
    nameOf: NameOf,
    site: HistoryNames['site']
): string {
    const asker = meta ? nameOf(meta.askingPlayerId) : 'the asking player'
    const battle = meta?.battle ? `; ${describeBattle(meta.battle, false, site)}` : ''
    switch (meta?.kind) {
        case ConsentRequestKind.JoinDefence:
            return (granted ? 'asked to join the defense' : 'stayed out of the battle') + battle
        case ConsentRequestKind.AdmitAlly:
            return (
                (granted
                    ? `admitted ${asker} to the defense`
                    : `kept ${asker} out of the defense`) + battle
            )
        case ConsentRequestKind.WarbandMove:
            return granted ? `let ${asker} move the warbands` : `refused ${asker}'s warband move`
        default:
            return granted ? 'gave permission' : 'refused permission'
    }
}

function describeMove(move: WarbandMove, nameOf: NameOf): string {
    switch (move.kind) {
        case WarbandMoveKind.SiteToBoard:
            return 'from site to board'
        case WarbandMoveKind.BoardToSite:
            return 'from board to site'
        case WarbandMoveKind.GiveToImperial:
            return `to ${nameOf(move.otherPlayerId)}`
        case WarbandMoveKind.TakeFromImperial:
            return `from ${nameOf(move.otherPlayerId)}`
    }
}
