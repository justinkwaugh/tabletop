import { shillings } from '../model/collections.js'
import { assertExists } from '@tabletop/common'
import * as Type from 'typebox'
import type { SpaceId } from '../data/board.js'
import {
    ActionCards,
    type ActionCard,
    type ActionCardKind,
    type SpecialNeed
} from '../data/cards.js'
import { HydratedFeudumGameState } from '../model/gameState.js'
import { cardTurnSeat } from '../model/turns.js'
import type { HydratedFeudumPlayerState, PlayedCard } from '../model/playerState.js'
import {
    canCoverWithWildTiles,
    canSpendWildTiles,
    paymentCover,
    spendWildTiles,
    WildTileSpend,
    type PaymentCover
} from '../model/payments.js'
import { reasonSulfurToBarrelRefused, returnGoodToHaversack } from '../model/supply.js'
import { titled, withArticle } from '../model/words.js'

/** R-3.15 `repeat` is Repeat replaying an x2 card; `deja-vu` is Déjà Vu, for a saltpeter. */
export type RepeatMode = Type.Static<typeof RepeatMode>
export const RepeatMode = Type.Union([Type.Literal('repeat'), Type.Literal('deja-vu')])

/** R-3.15, R-3.3-H1 What every card play's input may carry, intersected into its schema. */
export const CardPlayFields = Type.Object({
    /** R-3.15 The card from the hand is Repeat; the Action's own card is the one replayed. */
    asRepeat: Type.Optional(RepeatMode),
    /** R-3.3-H1 The sequential turn, declared with the first of its two cards. */
    secondCard: Type.Optional(Type.Literal(true))
})

/** R-4.3-H3 What a card play that pays a good may carry besides: the tiles that cover it. */
export const CardTileFields = Type.Object({
    /** R-4.3-H3 Spent before the play, so their goods pay its price or Déjà Vu's saltpeter. */
    wildTiles: Type.Optional(Type.Array(WildTileSpend))
})

/** The card-play fields an Action's input carries, its tiles typed as its schema reads them. */
export type CardPlayInput = Readonly<
    Type.Static<typeof CardPlayFields> & Type.Static<typeof CardTileFields>
>

/** R-4.3-H3 Tiles go only on a play that pays a good: its own price, or Déjà Vu's saltpeter. */
export function reasonCardTilesRefused(
    state: HydratedFeudumGameState,
    playerId: string,
    input: CardPlayInput,
    pays: boolean
): string | undefined {
    const wildTiles = input.wildTiles ?? []
    if (wildTiles.length === 0) {
        return undefined
    }
    if (!pays && input.asRepeat !== 'deja-vu') {
        return 'Only a payment takes a tile.'
    }
    return canSpendWildTiles(state, playerId, wildTiles)
        ? undefined
        : "You can't spend those region tiles."
}

/** R-4.3-H3 The table once the play's tiles are spent, on a copy, to judge the rest of the play. */
export function cardTilesSpent(
    state: HydratedFeudumGameState,
    playerId: string,
    input: CardPlayInput
): HydratedFeudumGameState {
    if (!input.wildTiles?.length) {
        return state
    }
    const copy = new HydratedFeudumGameState(state.dehydrate())
    spendWildTiles(copy, playerId, input.wildTiles)
    return copy
}

export function cardOf(kind: ActionCardKind): ActionCard {
    const card = ActionCards.find((row) => row.kind === kind)
    assertExists(card, `R-3.5 There is a card ${kind}`)
    return card
}

/** R-3.2 Only the turn player plays a card. */
export function reasonTurnRefused(
    state: HydratedFeudumGameState,
    playerId: string
): string | undefined {
    return cardTurnSeat(state) === playerId ? undefined : "It isn't your turn."
}

/** R-3.2 */
export function reasonNotInHandRefused(
    player: HydratedFeudumPlayerState,
    kind: ActionCardKind
): string | undefined {
    return player.requireHand().includes(kind)
        ? undefined
        : `${cardOf(kind).printedName} isn't in your hand.`
}

/** R-3.13-H1 A not-last card needs another unplayed card; `ForfeitCard` plays the last. */
export function reasonNotLastRefused(
    state: HydratedFeudumGameState,
    playerId: string,
    kind: ActionCardKind
): string | undefined {
    const card = cardOf(kind)
    return card.symbols.notLast && state.getPlayerState(playerId).requireHand().length <= 1
        ? `${card.printedName} can't be your last card: forfeit it.`
        : undefined
}

/** R-3.3, R-3.3-H1 Once a round, with the pouch sulfur, and with a card left to be the second. */
export function reasonSecondCardRefused(player: HydratedFeudumPlayerState): string | undefined {
    if (player.pouch !== 'sulfur') {
        return 'You have no sulfur on your pouch.'
    }
    if (player.sequentialUsed) {
        return 'You have already played your sequential turn.'
    }
    return player.requireHand().length > 1 ? undefined : 'You have no second card to play.'
}

/** R-3.15.1, R-3.15.2, R-3.15-H1, R-3.15-H2 Repeat needs an x2, Déjà Vu none. */
export function reasonRepeatRefused(
    player: HydratedFeudumPlayerState,
    kind: ActionCardKind,
    mode: RepeatMode
): string | undefined {
    const card = cardOf(kind)
    if (!player.requireHand().includes('repeat')) {
        return "Repeat isn't in your hand."
    }
    if (player.repeatUsed) {
        return 'You have already repeated a card this round.'
    }
    if (card.symbols.replay === 'crossed-x2') {
        return `${card.printedName} can't be replayed.`
    }
    if (!player.played.some((played) => played.kind === kind)) {
        return `You haven't played ${card.printedName} this round.`
    }
    if (mode === 'repeat') {
        return card.symbols.replay === 'x2'
            ? undefined
            : `${card.printedName} has no x2: only Déjà Vu replays it.`
    }
    if (card.symbols.replay === 'x2') {
        return `${card.printedName} shows x2: only Repeat replays it.`
    }
    return player.goods.saltpeter > 0 ? undefined : 'Déjà Vu needs a saltpeter.'
}

/**
 * R-3.2, R-3.3-H1, R-3.13-H1, R-3.15, R-4.3-H3 `pays`: the play has a price in goods its tiles may
 * cover; by Déjà Vu it always has, its saltpeter.
 */
export function reasonCardPlayRefused(
    state: HydratedFeudumGameState,
    playerId: string,
    kind: ActionCardKind,
    input: CardPlayInput,
    pays = false
): string | undefined {
    const refused =
        reasonTurnRefused(state, playerId) ?? reasonCardTilesRefused(state, playerId, input, pays)
    if (refused) {
        return refused
    }
    const player = cardTilesSpent(state, playerId, input).getPlayerState(playerId)
    return (
        (input.asRepeat
            ? reasonRepeatRefused(player, kind, input.asRepeat)
            : (reasonNotInHandRefused(player, kind) ??
              reasonNotLastRefused(state, playerId, kind))) ??
        (input.secondCard ? reasonSecondCardRefused(player) : undefined)
    )
}

/** R-3.4 The need as the rest of a sentence, or undefined when it is met. */
function unmetNeed(
    player: HydratedFeudumPlayerState,
    need: SpecialNeed,
    spaceId?: SpaceId
): string | undefined {
    switch (need.kind) {
        case 'pawn-on-board': {
            return player.pawns.some((pawn) => pawn.spaceId && pawn.character === need.character)
                ? undefined
                : `${withArticle(titled(need.character))} pawn on the board`
        }
        // R-3.5 Until the action names its space, anywhere on the board is enough to offer it.
        case 'pawn-at-location': {
            return player.pawns.some(
                (pawn) =>
                    pawn.character === need.character &&
                    (spaceId ? pawn.spaceId === spaceId : pawn.spaceId)
            )
                ? undefined
                : `${withArticle(titled(need.character))} pawn at the location`
        }
        case 'good': {
            return player.goods[need.good] > 0 ? undefined : withArticle(need.good)
        }
        case 'barrel-sulfur': {
            return player.barrel > 0 ? undefined : 'a sulfur in your barrel'
        }
        case 'shillings': {
            return player.shillings >= need.shillings ? undefined : shillings(need.shillings)
        }
    }
}

/** R-3.4, R-3.4-H1 Advanced rules always: a special is refused only for an unmet need. */
export function reasonSpecialRefused(
    state: HydratedFeudumGameState,
    playerId: string,
    kind: ActionCardKind,
    spaceId?: SpaceId
): string | undefined {
    const { special } = cardOf(kind)
    const player = state.getPlayerState(playerId)
    const unmet = special.needs
        .map((need) => unmetNeed(player, need, spaceId))
        .find((sentence) => sentence !== undefined)
    return unmet ? `${special.name} needs ${unmet}.` : undefined
}

export function specialOffered(
    state: HydratedFeudumGameState,
    playerId: string,
    kind: ActionCardKind,
    spaceId?: SpaceId
): boolean {
    return reasonSpecialRefused(state, playerId, kind, spaceId) === undefined
}

export interface CardOffer {
    readonly kind: ActionCardKind
    /** R-3.4 Its need is met. R-3.14.2 Royal Immunity is never played in turn. */
    readonly special: boolean
    /** R-4.3-H3 Its need is met only by a tile the play carries: Tend Landscape's wood, Feast's sulfur. */
    readonly wildTileNeeded: boolean
    /** R-3.13-H1 A last Conquer; R-3.15 a Repeat with nothing to replay. */
    readonly forfeitOnly: boolean
}

/** R-4.3-H3 The specials whose own play carries the tiles for their need. */
const TileCoveredSpecials: readonly ActionCardKind[] = ['improve', 'guild']

/** R-4.3-H3 Tend Landscape spends one tile and tends another, so it needs two. */
function specialNeedsTile(state: HydratedFeudumGameState, playerId: string, kind: ActionCardKind) {
    const tilesNeeded = kind === 'improve' ? 2 : 1
    return (
        TileCoveredSpecials.includes(kind) &&
        state.getPlayerState(playerId).regionTiles.length >= tilesNeeded &&
        specialShortOfGood(state, playerId, kind)
    )
}

export interface RepeatOffer {
    readonly kind: ActionCardKind
    readonly mode: RepeatMode
}

export interface CardPlayOffers {
    readonly cards: readonly CardOffer[]
    readonly repeats: readonly RepeatOffer[]
    /** R-3.3-H1 Whether the next card may declare the second. */
    readonly secondCard: boolean
}

/** R-3.15 x2 by Repeat; any other, for a saltpeter, by Déjà Vu; each kind once. */
function repeatOffers(player: HydratedFeudumPlayerState): RepeatOffer[] {
    const kinds = [...new Set(player.played.map((played) => played.kind))]
    return kinds.flatMap((kind): RepeatOffer[] => {
        const mode = cardOf(kind).symbols.replay === 'x2' ? 'repeat' : 'deja-vu'
        return reasonRepeatRefused(player, kind, mode) ? [] : [{ kind, mode }]
    })
}

/** R-3.2, R-3.4, R-3.13-H1, R-3.15 What the turn player's hand offers before a card is picked. */
export function cardPlayOffers(state: HydratedFeudumGameState, playerId: string): CardPlayOffers {
    const player = state.getPlayerState(playerId)
    const repeats = repeatOffers(player)
    const cards = player.requireHand().map((kind): CardOffer => ({
        kind,
        special: !cardOf(kind).outOfTurn && specialOffered(state, playerId, kind),
        wildTileNeeded: specialNeedsTile(state, playerId, kind),
        forfeitOnly:
            reasonNotLastRefused(state, playerId, kind) !== undefined ||
            (kind === 'repeat' && repeats.length === 0)
    }))
    return { cards, repeats, secondCard: reasonSecondCardRefused(player) === undefined }
}

/** R-4.3-H3 Its payment takes no tile, so the seat spends one at will first. */
export function specialShortOfGood(
    state: HydratedFeudumGameState,
    playerId: string,
    kind: ActionCardKind
): boolean {
    const player = state.getPlayerState(playerId)
    const unmet = cardOf(kind).special.needs.filter((need) => unmetNeed(player, need) !== undefined)
    return unmet.length > 0 && unmet.every((need) => tileBrings(state, playerId, need))
}

/** R-4.3-H3, R-4.10.2 A tile brings a good, or a sulfur that goes straight into the barrel. */
function tileBrings(state: HydratedFeudumGameState, playerId: string, need: SpecialNeed): boolean {
    switch (need.kind) {
        case 'good': {
            return canCoverWithWildTiles(state, playerId, { [need.good]: 1 })
        }
        case 'barrel-sulfur': {
            return (
                state.getPlayerState(playerId).regionTiles.length > 0 &&
                state.supply.haversack.sulfur > 0 &&
                !reasonSulfurToBarrelRefused(state, playerId, 'sulfur')
            )
        }
        default: {
            return false
        }
    }
}

/**
 * R-3.15.2, R-4.3-H3 The played cards Déjà Vu could replay once a held tile, carried or spent just
 * before, brings the saltpeter the seat lacks.
 */
export function dejaVuShortKinds(
    state: HydratedFeudumGameState,
    playerId: string
): ActionCardKind[] {
    const player = state.getPlayerState(playerId)
    if (
        player.goods.saltpeter > 0 ||
        !player.requireHand().includes('repeat') ||
        player.repeatUsed ||
        !canCoverWithWildTiles(state, playerId, { saltpeter: 1 })
    ) {
        return []
    }
    const kinds = [...new Set(player.played.map((played) => played.kind))]
    return kinds.filter((kind) => cardOf(kind).symbols.replay === null)
}

export interface DejaVuCover {
    /** The played cards Déjà Vu could replay once a tile brings the saltpeter. */
    readonly kinds: readonly ActionCardKind[]
    readonly cover: PaymentCover
}

/** R-3.15.2, R-4.3-H3 The saltpeter the seat lacks, and the tiles the replay may carry for it. */
export function dejaVuCover(
    state: HydratedFeudumGameState,
    playerId: string
): DejaVuCover | undefined {
    const kinds = dejaVuShortKinds(state, playerId)
    const cover = paymentCover(state, playerId, 'saltpeter')
    return kinds.length > 0 && cover ? { kinds, cover } : undefined
}

/** R-3.14 A card flipped out of turn leaves the hand for `played`; the turn stays where it was. */
export function playOutOfTurn(
    player: HydratedFeudumPlayerState,
    kind: ActionCardKind,
    use: PlayedCard['use']
): void {
    const hand = player.requireHand()
    hand.splice(hand.indexOf(kind), 1)
    player.handCount = hand.length
    player.played.push({ kind, use })
}

/**
 * R-3.2, R-3.3, R-3.15, R-4.3-H3 A replay's `kind` is the card replayed. `wildTiles` are spent
 * before anything.
 */
export function playCard(
    state: HydratedFeudumGameState,
    playerId: string,
    kind: ActionCardKind,
    use: PlayedCard['use'],
    input: CardPlayInput = {},
    wildTiles: readonly WildTileSpend[] = []
): void {
    const { turn } = state.flow
    assertExists(turn, 'R-3.2 A card is played on a turn')
    spendWildTiles(state, playerId, wildTiles)
    const player = state.getPlayerState(playerId)
    const hand = player.requireHand()
    const fromHand = input.asRepeat ? 'repeat' : kind
    hand.splice(hand.indexOf(fromHand), 1)
    player.handCount = hand.length

    if (input.asRepeat) {
        const dejaVu = input.asRepeat === 'deja-vu'
        player.played.push({
            kind: fromHand,
            use,
            replayedKind: kind,
            ...(dejaVu ? { dejaVu } : {})
        })
        player.repeatUsed = true
        if (dejaVu) {
            player.goods.saltpeter -= 1
            returnGoodToHaversack(state, 'saltpeter')
        }
    } else {
        player.played.push({ kind, use })
    }

    turn.secondCard = input.secondCard === true
    if (input.secondCard) {
        player.sequentialUsed = true
    }
}
