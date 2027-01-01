import {
    assertExists,
    DrawBag,
    GameResult,
    GameState,
    HydratableGameState,
    HydratedTurnManager,
    PlayerState,
    type PrngState,
    Visibility
} from '@tabletop/common'
import {
    copiedHand,
    drawWithReshuffle,
    Facing,
    HydratedDeck,
    picked,
    PUBLIC_FACTION_FIELDS,
    type Space,
    takeCards
} from '@tabletop/card-territory'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { MachineState } from '../definition/states.js'
import { Board, HiddenId, HydratedZarcanaBoard, isFaceDown, type Layer, STOCK } from './board.js'
import { CardId, DOPPELGANGER, HAND_LIMIT, printedValue } from './cards.js'
import { Faction, HydratedFaction } from './faction.js'
import { cardPower, Power, restrictionsOf, useCount } from './powers.js'
import { type Frame, isFromHand, Tribute, Turn } from './turn.js'

// A card the Wheel of Fortune laid face down: only the player who laid it may look.
export type HiddenCard = Type.Static<typeof HiddenCard>
export const HiddenCard = Type.Object({
    id: HiddenId,
    playerId: Type.String(),
    cardId: Visibility.protect(CardId, { policy: Visibility.Policy.Owner })
})

export type ZarcanaGameState = Type.Static<typeof ZarcanaGameState>
export const ZarcanaGameState = Type.Object({
    ...Type.Omit(GameState, ['players', 'machineState']).properties,
    players: Type.Array(PlayerState, { minItems: 2, maxItems: 6 }),
    machineState: Type.Enum(MachineState),
    factions: Type.Array(Faction, { minItems: 2, maxItems: 6 }),
    board: Board,
    hiddenCards: Type.Array(HiddenCard),
    deck: DrawBag(CardId),
    discard: Type.Array(CardId),
    // The players bidding for first place this round, and whether they may hold back.
    bidderIds: Type.Array(Type.String()),
    mandatoryBids: Type.Boolean(),
    turn: Type.Optional(Turn),
    // The draw pile has run out and been made again from the discards: the end may be called.
    reshuffled: Type.Boolean(),
    // The player who called the end: their next turn is the last of all.
    endCallerId: Type.Optional(Type.String()),
    tribute: Type.Optional(Tribute)
})

export const ZarcanaGameStateValidator = Compile(ZarcanaGameState)
export const ZarcanaProjectedState = Visibility.createProjectionSchema(ZarcanaGameState)
export type ZarcanaProjectedState = Type.Static<typeof ZarcanaProjectedState>
const ZarcanaProjectedStateValidator = Compile(ZarcanaProjectedState)

export type ProjectedHiddenCard = ZarcanaProjectedState['hiddenCards'][number]

export class HydratedZarcanaGameState
    extends HydratableGameState<typeof ZarcanaProjectedState, PlayerState>
    implements ZarcanaProjectedState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: PlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare factions: HydratedFaction[]
    declare board: HydratedZarcanaBoard
    declare hiddenCards: ProjectedHiddenCard[]
    declare deck: HydratedDeck
    declare discard: number[]
    declare bidderIds: string[]
    declare mandatoryBids: boolean
    declare turn?: Turn
    declare reshuffled: boolean
    declare endCallerId?: string
    declare tribute?: Tribute

    constructor(data: ZarcanaProjectedState) {
        super(data, ZarcanaProjectedStateValidator)
        this.factions = data.factions.map((faction) => new HydratedFaction(faction))
        this.board = new HydratedZarcanaBoard(data.board)
        this.deck = new HydratedDeck(data.deck)
    }

    faction(factionId: number): HydratedFaction {
        const faction = this.factions.find((candidate) => candidate.id === factionId)
        assertExists(faction, `Colour ${factionId} is at the table`)
        return faction
    }

    factionOf(playerId: string): HydratedFaction {
        const faction = this.factions.find((candidate) => candidate.playerId === playerId)
        assertExists(faction, `Player ${playerId} has a colour`)
        return faction
    }

    // Colour ids in turn order.
    get seats(): number[] {
        return this.turnManager.turnOrder.map((playerId) => this.factionOf(playerId).id)
    }

    // The bids re-sort the players, which no turn manager operation does, so this sets the order.
    reseat(playerIds: readonly string[]) {
        this.turnManager.turnOrder = [...playerIds]
    }

    nextPlayerId(after: string): string {
        const { turnOrder } = this.turnManager
        const next = turnOrder[(turnOrder.indexOf(after) + 1) % turnOrder.length]
        assertExists(next, 'A seat')
        return next
    }

    currentTurn(): Turn {
        assertExists(this.turn, 'A turn is under way')
        return this.turn
    }

    // The colour whose turn it is, if one is under way.
    get turnFactionId(): number | undefined {
        const turn = this.turnManager.currentTurn()
        return turn && this.factionOf(turn.playerId).id
    }

    turnFaction(): HydratedFaction {
        const factionId = this.turnFactionId
        assertExists(factionId, 'A turn is under way')
        return this.faction(factionId)
    }

    // Once the end is called, the turns left to take: every colour's last while the turn that
    // called it goes on, and afterwards those from the turn under way to the caller's.
    lastTurnsLeft(): number {
        const { endCallerId } = this
        const turnPlayerId = this.turnManager.currentTurn()?.playerId
        if (endCallerId === undefined || turnPlayerId === undefined) return 0
        const { turnOrder } = this.turnManager
        if (this.currentTurn().callsEnd) return turnOrder.length
        const ahead = turnOrder.indexOf(endCallerId) - turnOrder.indexOf(turnPlayerId)
        return ((ahead + turnOrder.length) % turnOrder.length) + 1
    }

    // Whether a card gave this turn its extra turn (the High Priestess), so its power cannot be
    // used again in it, from the board or from the hand.
    isBarred(cardId: number): boolean {
        return this.turn?.barred.includes(cardId) === true
    }

    hasPyramids(factionId: number): boolean {
        return this.board.piecesOf(factionId).length > 0
    }

    // ---- Cards ----

    drawCards(count: number): number[] {
        const { drawn, reshuffles } = drawWithReshuffle(
            this.deck,
            this.discard,
            count,
            this.getProtectedPrng().random,
            this.foolsInUse()
        )
        if (reshuffles > 0) this.reshuffled = true
        return drawn
    }

    drawableCount(): number {
        const kept = this.foolsInUse()
        return this.deck.count() + this.discard.filter((cardId) => !kept.includes(cardId)).length
    }

    // The cards in use as the Fool, itself or one with its power, until those it turned over are
    // done with. They are not shuffled into a new draw pile, where they could turn themselves over
    // without end.
    private foolsInUse(): number[] {
        const frames = this.turn?.frames ?? []
        return frames.filter((frame) => frame.power === Power.Fool).map((frame) => frame.cardId)
    }

    // The end may be called once the draw pile has been made again, or when no card is left to
    // draw at all.
    mayCallEnd(): boolean {
        return this.endCallerId === undefined && (this.reshuffled || this.drawableCount() === 0)
    }

    takeFromDiscard(cardIds: readonly number[]) {
        takeCards(this.discard, cardIds)
    }

    // The most recent discard, leaving out a card just played.
    lastDiscard(except?: number): number | undefined {
        for (let index = this.discard.length - 1; index >= 0; index--) {
            const cardId = this.discard[index]
            if (cardId !== except) return cardId
        }
        return undefined
    }

    // What a card is worth: the Doppelganger as the last discard, nothing when there is none.
    cardValue(cardId: number): number {
        if (cardId !== DOPPELGANGER) return printedValue(cardId)
        const mimicked = this.lastDiscard(DOPPELGANGER)
        return mimicked === undefined ? 0 : this.cardValue(mimicked)
    }

    hiddenCard(hiddenId: number): ProjectedHiddenCard {
        const hidden = this.hiddenCards.find((card) => card.id === hiddenId)
        assertExists(hidden, `Hidden card ${hiddenId}`)
        return hidden
    }

    hideCard(cardId: number, playerId: string): Layer {
        const id = this.hiddenCards.reduce((next, card) => Math.max(next, card.id + 1), 0)
        this.hiddenCards.push({ id, playerId, cardId })
        return { hiddenId: id }
    }

    // A card laid face down turned up: taken from the hidden cards.
    revealLayer(layer: Layer): number {
        if (!isFaceDown(layer)) return layer
        const hidden = this.hiddenCard(layer.hiddenId)
        assertExists(hidden.cardId, 'A face-down card is known to the host')
        this.hiddenCards = this.hiddenCards.filter((card) => card.id !== layer.hiddenId)
        return hidden.cardId
    }

    // Takes the top card off a space and discards it, face up.
    discardTop(space: Space): number {
        const cardId = this.revealLayer(this.board.liftCard(space))
        this.discard.push(cardId)
        return cardId
    }

    // ---- Powers ----

    currentFrame(): Frame | undefined {
        return this.turn?.frames.at(-1)
    }

    requireFrame(): Frame {
        const frame = this.currentFrame()
        assertExists(frame, 'A power is being used')
        return frame
    }

    // What a card does: royalty is wild, but not where the Fool turned the card over; the Magician
    // is wild at once with no card left for him to draw; the Doppelganger takes on the last card
    // discarded before it, and has no power without one.
    resolvePower(cardId: number, royaltyWild = true): { power: Power; copied?: number } {
        if (cardId === DOPPELGANGER) {
            const mimicked = this.lastDiscard(DOPPELGANGER)
            if (mimicked === undefined) return { power: Power.Doppelganger }
            return { power: this.resolvePower(mimicked, royaltyWild).power, copied: mimicked }
        }
        const power = cardPower(cardId, { royaltyWild })
        const drawsNone = power === Power.Magician && this.drawableCount() === 0
        return { power: drawsNone ? Power.Wild : power }
    }

    pushCard(cardId: number, from: { space?: Space; forced?: boolean } = {}) {
        const { power, copied } = this.resolvePower(cardId, !from.forced)
        const frame: Frame = { cardId, power, used: 0 }
        if (copied !== undefined) frame.copied = copied
        if (from.space) {
            frame.x = from.space.x
            frame.y = from.space.y
        }
        if (from.forced) frame.forced = true
        this.currentTurn().frames.push(frame)
    }

    pushWild(cardId: number) {
        this.currentTurn().frames.push({ cardId, power: Power.Wild, used: 0 })
    }

    // The World takes on the power of a major on the board.
    copyCard(cardId: number) {
        const frame = this.requireFrame()
        const resolved = this.resolvePower(cardId, !frame.forced)
        frame.power = resolved.power
        frame.copied = resolved.copied ?? cardId
    }

    // Whether a pyramid may use the current power: any of the player's from the hand, those on
    // the card on the board; the one that used it first for a second use.
    isMinion(pieceId: number): boolean {
        const frame = this.currentFrame()
        if (frame === undefined) return false
        const pyramid = this.board.pyramid(pieceId)
        if (pyramid === undefined) return false
        if (STOCK.factionOf(pieceId) !== this.turnFactionId) return false
        if (frame.minionId !== undefined) return frame.minionId === pieceId
        if (isFromHand(frame)) return true
        return pyramid.x === frame.x && pyramid.y === frame.y
    }

    minionIds(): number[] {
        return this.board.pyramids
            .map((pyramid) => pyramid.id)
            .filter((pieceId) => this.isMinion(pieceId))
    }

    // The Magician's card drawn: any minion his card allows may use the wild power that follows.
    turnWild() {
        this.requireFrame().power = Power.Wild
    }

    // One use of the current power done by this minion. A power used up is put away, standing
    // its minion up where the card says to.
    finishUse(minionId: number) {
        const frame = this.requireFrame()
        frame.used += 1
        frame.minionId = minionId
        if (frame.used >= useCount(frame.power)) this.putAwayFrame()
    }

    // The Fool's top card, turned over and discarded, its power to be used before the Fool goes on;
    // a card barred this turn has none to use.
    turnOver(cardId: number) {
        const fool = this.requireFrame()
        fool.used += 1
        this.discard.push(cardId)
        if (!this.isBarred(cardId)) this.pushCard(cardId, { forced: true })
        else if (fool.used >= useCount(Power.Fool)) this.putAwayFrame()
    }

    // Puts away the power in use, and under it each Fool whose last card this was.
    putAwayFrame() {
        const { frames } = this.currentTurn()
        const frame = frames.pop()
        assertExists(frame, 'A power was being used')
        const under = frames.at(-1)
        if (under?.power === Power.Fool && under.used >= useCount(Power.Fool)) this.putAwayFrame()
        if (frame.minionId === undefined || !restrictionsOf(frame.power).standUp) return
        const minion = this.board.pyramid(frame.minionId)
        if (minion) minion.facing = Facing.Up
    }

    handRoom(factionId: number): number {
        return Math.max(0, HAND_LIMIT - this.faction(factionId).handCount)
    }

    // ---- Scoring ----

    hasNoTerritories(): boolean {
        return this.board.territories.length === 0
    }

    // The territories a colour alone occupies, by the face-up card on top. A face-down card is
    // worth nothing until the end turns it up.
    scoreOf(factionId: number): number {
        return this.board.territories
            .filter((territory) => this.board.controls(factionId, territory))
            .reduce((total, territory) => {
                const cardId = this.board.faceUpCard(territory)
                return total + (cardId === undefined ? 0 : this.cardValue(cardId))
            }, 0)
    }

    finish() {
        const scores = this.factions.map((faction) => this.scoreOf(faction.id))
        const best = Math.max(...scores)
        const winners = this.factions.filter((_, index) => scores[index] === best)
        this.result = winners.length === 1 ? GameResult.Win : GameResult.Draw
        this.winningPlayerIds = winners.map((faction) => faction.playerId)
        this.turn = undefined
        this.endCallerId = undefined
        this.tribute = undefined
        this.activePlayerIds = []
    }

    // A copy to try a step on without touching this state, wherever it runs, a player's own
    // client included (@tabletop/card-territory's trial.ts): the public state, and the hand, bid
    // and face-down cards of the player acting, who knows them. Reading another player's hand in it
    // throws (HydratedCardFaction.knownHand).
    trialCopy(actorId: string): HydratedZarcanaGameState {
        const data = {
            ...picked<HydratedZarcanaGameState, TrialField>(this, TRIAL_FIELDS),
            turnManager: this.turnManager.dehydrate(),
            board: this.board.dehydrate(),
            deck: { items: [], remaining: this.deck.remaining },
            factions: this.factions.map((faction) => ({
                ...picked(faction, PUBLIC_FACTION_FIELDS),
                ...(faction.playerId === actorId
                    ? { hand: copiedHand(faction), ...picked(faction, ['bid']) }
                    : {})
            })),
            hiddenCards: this.hiddenCards.map((hidden) => ({
                id: hidden.id,
                playerId: hidden.playerId,
                ...(hidden.playerId === actorId ? picked(hidden, ['cardId']) : {})
            }))
        }
        if (!ZarcanaProjectedStateValidator.Check(data)) {
            throw Error('A trial copy holds a whole state')
        }
        return new HydratedZarcanaGameState(data)
    }
}

// What a trial copy takes of the state as it is: all but the turn manager and board, which it
// dehydrates, and the draw pile, the colours and the face-down cards, which hold secrets.
const TRIAL_FIELDS = [
    'systemVersion',
    'id',
    'gameId',
    'players',
    'activePlayerIds',
    'actionCount',
    'actionChecksum',
    'prng',
    'machineState',
    'result',
    'canContinue',
    'winningPlayerIds',
    'discard',
    'bidderIds',
    'mandatoryBids',
    'turn',
    'reshuffled',
    'endCallerId',
    'tribute'
] as const satisfies readonly (keyof HydratedZarcanaGameState)[]
type TrialField = (typeof TRIAL_FIELDS)[number]
