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
import { drawWithReshuffle, HydratedDeck, type Space } from '@tabletop/card-territory'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { MachineState } from '../definition/states.js'
import { Board, HydratedZarkCityBoard } from './board.js'
import { CardId, HAND_LIMIT } from './cards.js'
import { Faction, HydratedFaction } from './faction.js'

// A game won, by the power block a colour alone occupies.
export type Win = { factionId: number; block: Space[] }

export type ZarkCityGameState = Type.Static<typeof ZarkCityGameState>
export const ZarkCityGameState = Type.Object({
    ...Type.Omit(GameState, ['players', 'machineState']).properties,
    players: Type.Array(PlayerState, { minItems: 2, maxItems: 5 }),
    machineState: Type.Enum(MachineState),
    factions: Type.Array(Faction, { minItems: 2, maxItems: 5 }),
    board: Board,
    deck: DrawBag(CardId),
    discard: Type.Array(CardId)
})

export const ZarkCityGameStateValidator = Compile(ZarkCityGameState)
export const ZarkCityProjectedState = Visibility.createProjectionSchema(ZarkCityGameState)
export type ZarkCityProjectedState = Type.Static<typeof ZarkCityProjectedState>
const ZarkCityProjectedStateValidator = Compile(ZarkCityProjectedState)

export class HydratedZarkCityGameState
    extends HydratableGameState<typeof ZarkCityProjectedState, PlayerState>
    implements ZarkCityProjectedState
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
    declare board: HydratedZarkCityBoard
    declare deck: HydratedDeck
    declare discard: number[]

    constructor(data: ZarkCityProjectedState) {
        super(data, ZarkCityProjectedStateValidator)
        this.factions = data.factions.map((faction) => new HydratedFaction(faction))
        this.board = new HydratedZarkCityBoard(data.board)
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

    // The first player in turn order still to lay their starting card.
    get nextToPlace(): string | undefined {
        const { turnOrder } = this.turnManager
        return turnOrder.find((playerId) => this.factionOf(playerId).starter !== undefined)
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

    hasPyramids(factionId: number): boolean {
        return this.board.piecesOf(factionId).length > 0
    }

    drawCards(count: number): number[] {
        return drawWithReshuffle(this.deck, this.discard, count, this.getProtectedPrng().random)
            .drawn
    }

    // The cards a draw could reach, the discards shuffled in once the deck runs out.
    drawableCount(): number {
        return this.deck.count() + this.discard.length
    }

    excess(factionId: number): number {
        return Math.max(0, this.faction(factionId).handCount - HAND_LIMIT)
    }

    layStarter(factionId: number, space: Space): number {
        const faction = this.faction(factionId)
        const cardId = faction.starter
        assertExists(cardId, `Colour ${factionId} has a starting card`)
        faction.starter = undefined
        return this.settle(factionId, cardId, space)
    }

    // Lays a card from a colour's hand on the board with a small pyramid of its colour on it.
    settle(factionId: number, cardId: number, space: Space): number {
        this.faction(factionId).takeFromHand([cardId])
        this.board.addTerritory({ x: space.x, y: space.y, cardId })
        const pieceId = this.board.freePiece(factionId, 1)
        assertExists(pieceId, 'A small pyramid is in the stash')
        this.board.addPyramid({ id: pieceId, x: space.x, y: space.y })
        return pieceId
    }

    // The colour holding a power block, the mover before the rest in turn order.
    findWinner(moverId: number): number | undefined {
        const seats = this.seats
        const start = seats.indexOf(moverId)
        const order = [...seats.slice(start), ...seats.slice(0, start)]
        return order.find((factionId) => this.board.powerBlocks(factionId).length > 0)
    }

    finish(factionId: number) {
        this.result = GameResult.Win
        this.winningPlayerIds = [this.faction(factionId).playerId]
        this.activePlayerIds = []
    }

    // How the game was won. A game called or conceded has a result too, but no block won it.
    get win(): Win | undefined {
        if (this.machineState !== MachineState.EndOfGame) return undefined
        const [winnerId] = this.winningPlayerIds
        if (winnerId === undefined) return undefined
        const factionId = this.factionOf(winnerId).id
        const [block] = this.board.powerBlocks(factionId)
        return block && { factionId, block }
    }
}
