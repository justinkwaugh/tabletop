import {
    assert,
    assertExists,
    GameState,
    HydratableGameState,
    HydratedRoundManager,
    HydratedTurnManager,
    PrngState,
    RoundManager,
    shuffle,
    Visibility,
    type GameResult,
    type RandomFunction
} from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { MachineState } from '../definition/states.js'
import { TieBreak, TieBreakSchema } from '../definition/config.js'
import { cardPoints, Deck, LastTrickPoints, pointsOf, type TrickRule } from '../components/cards.js'
import {
    ContractSchema,
    ContractValues,
    Declaration,
    declarationFits,
    trickRule,
    trumpOfDeclaration,
    type Contract
} from '../components/contracts.js'
import { HandOutcomeSchema, PlayerHandScore, scoreHand, type Pile } from './handScoring.js'
import { HydratedCoiffeurJassPlayerState, CoiffeurJassPlayerState } from './playerState.js'
import {
    isRowComplete,
    RowOutcome,
    RowSettlement,
    isRowTied,
    paysOnCompletion,
    settleCompleteRow,
    settleRows,
    type SlateEntry
} from './settlement.js'
import { cutPack, TieCut } from './cut.js'
import { CompletedTrick, legalPlays, Trick, trickWinner, TricksPerHand } from './tricks.js'

const PacketSize = 3

export type HandResult = Type.Static<typeof HandResult>
export const HandResult = Type.Object({
    declarerId: Type.String(),
    contract: ContractSchema,
    declaration: Declaration,
    outcome: HandOutcomeSchema,
    written: Type.Integer({ minimum: 0 }),
    players: Type.Array(PlayerHandScore),
    // The contract's row, when this hand completed it and it paid at once.
    row: Type.Optional(RowOutcome),
    // The cards cut for the row's tie, when it was cut for at once.
    cut: Type.Optional(TieCut),
    // This hand completed the contract's row with a tie, so it pays after the last deal.
    rowTied: Type.Optional(Type.Boolean())
})

export type CoiffeurJassGameState = Type.Static<typeof CoiffeurJassGameState>
export const CoiffeurJassGameState = Type.Object({
    ...Type.Omit(GameState, ['players', 'machineState']).properties,
    players: Type.Array(CoiffeurJassPlayerState),
    machineState: Type.Enum(MachineState),
    roundManager: RoundManager,
    // The rows of the score sheet in this game.
    contracts: Type.Array(ContractSchema),
    tieBreak: TieBreakSchema,
    // The rows that have paid their sticks and potatoes, in the order they paid.
    settled: Type.Array(RowSettlement),
    totalDeals: Type.Integer({ minimum: 1 }),
    dealerId: Type.String(),
    // Players who have passed the choice of contract this deal.
    passedIds: Type.Array(Type.String()),
    declarerId: Type.Optional(Type.String()),
    contract: Type.Optional(ContractSchema),
    declaration: Type.Optional(Declaration),
    trick: Type.Optional(Trick),
    tricks: Type.Array(CompletedTrick)
})

export const CoiffeurJassGameStateValidator = Compile(CoiffeurJassGameState)
export const CoiffeurJassProjectedState = Visibility.createProjectionSchema(CoiffeurJassGameState)
export type CoiffeurJassProjectedState = Type.Static<typeof CoiffeurJassProjectedState>
const CoiffeurJassProjectedStateValidator = Compile(CoiffeurJassProjectedState)

export class HydratedCoiffeurJassGameState
    extends HydratableGameState<typeof CoiffeurJassProjectedState, HydratedCoiffeurJassPlayerState>
    implements CoiffeurJassProjectedState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedCoiffeurJassPlayerState[]
    declare turnManager: HydratedTurnManager
    declare roundManager: HydratedRoundManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare contracts: Contract[]
    declare tieBreak: TieBreak
    declare settled: RowSettlement[]
    declare totalDeals: number
    declare dealerId: string
    declare passedIds: string[]
    declare declarerId?: string
    declare contract?: Contract
    declare declaration?: Declaration
    declare trick?: Trick
    declare tricks: CompletedTrick[]

    constructor(data: CoiffeurJassProjectedState) {
        super(data, CoiffeurJassProjectedStateValidator)
        this.players = data.players.map((player) => new HydratedCoiffeurJassPlayerState(player))
        this.roundManager = new HydratedRoundManager(data.roundManager)
    }

    player(playerId: string): HydratedCoiffeurJassPlayerState {
        return this.getPlayerState(playerId)
    }

    // Play runs clockwise in turn order, so the player after the dealer is on the dealer's left.
    forehandId(): string {
        return this.turnManager.nextPlayer(this.dealerId)
    }

    seats(): string[] {
        const order = this.turnManager.turnOrder
        const start = order.indexOf(this.forehandId())
        return [...order.slice(start), ...order.slice(0, start)]
    }

    beginTurn(playerId: string) {
        this.turnManager.startTurn(playerId, this.actionCount)
        this.activePlayerIds = [playerId]
    }

    finishTurn() {
        this.turnManager.endTurn(this.actionCount)
        this.activePlayerIds = []
    }

    // Packets of three, one to each player in turn from the dealer's left, until the pack is dealt.
    dealHand(random: RandomFunction) {
        const deck = Deck.map((card) => card.id)
        shuffle(deck, random)
        const seats = this.seats()
        for (const player of this.players) {
            player.clearHand()
        }
        for (let start = 0; start < deck.length; start += PacketSize) {
            const seat = seats[(start / PacketSize) % seats.length]
            assertExists(seat, 'Every packet has a seat')
            this.player(seat).takeIntoHand(deck.slice(start, start + PacketSize))
        }
        this.passedIds = []
        this.declarerId = undefined
        this.contract = undefined
        this.declaration = undefined
        this.trick = undefined
        this.tricks = []
        this.roundManager.startRound(this.actionCount)
    }

    nextDealer() {
        this.dealerId = this.forehandId()
    }

    dealNumber(): number {
        return this.roundManager.series.length
    }

    remainingContracts(playerId: string): Contract[] {
        const player = this.player(playerId)
        return this.contracts.filter((contract) => !player.hasPlayed(contract))
    }

    isLastDeal(): boolean {
        return this.players.every((player) => this.remainingContracts(player.playerId).length === 0)
    }

    // The players still holding contracts speak in turn from the dealer's left.
    private choosers(): string[] {
        return this.seats().filter((playerId) => this.remainingContracts(playerId).length > 0)
    }

    // Pagat: when everyone passes, the first to speak is "in the barrel" and must choose.
    chooserId(): string {
        const choosers = this.choosers()
        const chooser =
            choosers.find((playerId) => !this.passedIds.includes(playerId)) ?? choosers[0]
        assertExists(chooser, 'Someone still has a contract to play')
        return chooser
    }

    // Pagat: the choice comes back round to the first speaker only when that is Forehand; otherwise,
    // and when only one player has contracts left, the last to speak may not pass.
    canPass(playerId: string): boolean {
        if (playerId !== this.chooserId() || this.passedIds.includes(playerId)) {
            return false
        }
        const choosers = this.choosers()
        const returnsToForehand = choosers.length > 1 && choosers[0] === this.forehandId()
        return returnsToForehand || playerId !== choosers.at(-1)
    }

    pass(playerId: string) {
        assert(this.canPass(playerId), `${playerId} may not pass`)
        this.passedIds.push(playerId)
    }

    // The declarer leads the first trick.
    chooseContract(playerId: string, contract: Contract, declaration: Declaration) {
        assert(playerId === this.chooserId(), `${playerId} is not choosing`)
        assert(
            this.remainingContracts(playerId).includes(contract),
            `${playerId} has played ${contract}`
        )
        assert(declarationFits(contract, declaration), `${contract} cannot be played that way`)
        this.declarerId = playerId
        this.contract = contract
        this.declaration = declaration
        this.trick = { leaderId: playerId, plays: [] }
    }

    currentDeclaration(): Declaration {
        assertExists(this.declaration, 'No contract has been chosen')
        return this.declaration
    }

    currentRule(): TrickRule {
        return trickRule(this.currentDeclaration(), this.tricks.length)
    }

    currentTrick(): Trick {
        assertExists(this.trick, 'No trick is in play')
        return this.trick
    }

    nextToPlay(): string {
        const trick = this.currentTrick()
        const last = trick.plays.at(-1)
        return last === undefined ? trick.leaderId : this.turnManager.nextPlayer(last.playerId)
    }

    legalPlays(playerId: string): string[] {
        if (playerId !== this.nextToPlay()) {
            return []
        }
        return legalPlays(
            this.player(playerId).knownHand(),
            this.currentTrick().plays,
            this.currentRule()
        )
    }

    // Returns the trick's winner once it is complete.
    playCard(playerId: string, cardId: string): { trickWinnerId?: string } {
        assert(this.legalPlays(playerId).includes(cardId), `${playerId} cannot play ${cardId}`)
        const trick = this.currentTrick()
        this.player(playerId).removeFromHand(cardId)
        trick.plays.push({ playerId, cardId })
        if (trick.plays.length < this.players.length) {
            return {}
        }
        const winnerId = trickWinner(trick.plays, this.currentRule())
        this.tricks.push({ plays: trick.plays, winnerId })
        this.trick = this.isHandOver() ? undefined : { leaderId: winnerId, plays: [] }
        return { trickWinnerId: winnerId }
    }

    isHandOver(): boolean {
        return this.tricks.length === TricksPerHand
    }

    piles(): Pile[] {
        const trump = trumpOfDeclaration(this.currentDeclaration())
        const lastWinnerId = this.tricks.at(-1)?.winnerId
        return this.seats().map((playerId) => {
            const won = this.tricks.filter((trick) => trick.winnerId === playerId)
            const cardIds = won.flatMap((trick) => trick.plays.map((play) => play.cardId))
            const lastTrick = playerId === lastWinnerId
            return {
                playerId,
                tricks: won.length,
                points: pointsOf(cardIds, trump) + (lastTrick ? LastTrickPoints : 0),
                pointCards: cardIds.filter((id) => cardPoints(id, trump) > 0),
                lastTrick
            }
        })
    }

    // Whether ending this hand cuts at random for a tie in the row it completes.
    endHandCutsTie(): boolean {
        const { declarerId, contract } = this.handToScore()
        const { written } = scoreHand(this.piles(), declarerId, TricksPerHand)
        const entries = [...this.slateEntries(), { playerId: declarerId, contract, written }]
        return (
            this.tieBreak === TieBreak.Random &&
            paysOnCompletion(contract, entries, this.players.length, this.tieBreak) &&
            isRowTied(contract, entries)
        )
    }

    private handToScore(): { declarerId: string; contract: Contract } {
        assert(this.isHandOver(), 'The hand is not over')
        const { declarerId, contract } = this
        assertExists(declarerId, 'The hand has a declarer')
        assertExists(contract, 'The hand has a contract')
        return { declarerId, contract }
    }

    // `random` is drawn from only to cut a tie.
    endHand(random: RandomFunction): HandResult {
        const { declarerId, contract } = this.handToScore()
        const declaration = this.currentDeclaration()
        const { outcome, written, players } = scoreHand(this.piles(), declarerId, TricksPerHand)
        this.player(declarerId).slate.push({ contract, written })
        for (const result of players) {
            const player = this.player(result.playerId)
            player.sticks += result.sticks
            player.potatoes += result.potatoes
        }
        const entries = this.slateEntries()
        const settled = settleCompleteRow(
            contract,
            entries,
            this.players.length,
            this.tieBreak,
            cutPack(random)
        )
        const row = settled?.row
        if (row !== undefined) {
            this.pay(row)
        }
        const rowTied = row === undefined && isRowComplete(contract, entries, this.players.length)
        this.roundManager.endRound(this.actionCount)
        return {
            declarerId,
            contract,
            declaration,
            outcome,
            written,
            players,
            ...(row === undefined ? {} : { row }),
            ...(settled?.cut === undefined ? {} : { cut: settled.cut }),
            ...(rowTied ? { rowTied } : {})
        }
    }

    // The rows every player has played that have not paid: their scores tie, so they wait for the
    // last deal.
    tiedRows(): Contract[] {
        const entries = this.slateEntries()
        return this.contracts.filter(
            (contract) =>
                !this.isSettled(contract) && isRowComplete(contract, entries, this.players.length)
        )
    }

    isSettled(contract: Contract): boolean {
        return this.settled.some((row) => row.contract === contract)
    }

    // After the last deal, the tied rows pay.
    settleSlate(random: RandomFunction): { rows: RowOutcome[]; cuts?: TieCut[] } {
        assert(this.isLastDeal(), 'The score sheet is not full')
        const settled = settleRows(
            this.tiedRows(),
            this.slateEntries(),
            this.tieBreak,
            cutPack(random)
        )
        const rows = settled.map(({ row }) => row)
        for (const row of rows) {
            this.pay(row)
        }
        const cuts = settled.flatMap(({ cut }) => (cut === undefined ? [] : [cut]))
        return { rows, ...(cuts.length > 0 ? { cuts } : {}) }
    }

    private slateEntries(): SlateEntry[] {
        return this.players.flatMap((player) =>
            player.slate.map((cell) => ({
                playerId: player.playerId,
                contract: cell.contract,
                written: cell.written
            }))
        )
    }

    private pay(row: RowSettlement) {
        const value = ContractValues[row.contract]
        this.player(row.highId).sticks += value
        this.player(row.lowId).potatoes += value
        this.settled.push({ contract: row.contract, highId: row.highId, lowId: row.lowId })
    }

    leadingPlayerIds(): string[] {
        const best = Math.max(...this.players.map((player) => player.score()))
        return this.players
            .filter((player) => player.score() === best)
            .map((player) => player.playerId)
    }
}
