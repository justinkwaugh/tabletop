import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    assert,
    assertExists,
    GameResult,
    GameState,
    HydratableGameState,
    HydratedTurnManager,
    type PrngState,
    Visibility
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import {
    Genre,
    GENRES,
    Good,
    holds,
    MovieCounts,
    type PreReleaseGood,
    type SomeStock
} from '../components/goods.js'
import { type Hex, Link, linkKey, sameLink, type Side } from '../components/hexes.js'
import {
    CIGAR_COUNT,
    PEOPLE_PER_CIGAR,
    POPULARITY_MAX,
    POPULARITY_MIN,
    RODS_PER_TURN,
    TILES_DRAWN
} from '../components/setup.js'
import { isParty, Role, tileDefinition, TileId } from '../components/tiles.js'
import { Network } from './network.js'
import {
    CannesPlayerState,
    type CannesProjectedPlayerState,
    HydratedCannesPlayerState
} from './playerState.js'
import { HydratedTilePile, TilePile } from './tilePile.js'
import { type Lot, PlacedTile, type Site, Town } from './town.js'

export type TurnFacts = Type.Static<typeof TurnFacts>
export const TurnFacts = Type.Object({
    tiles: Type.Integer({ minimum: 0 }),
    rods: Type.Integer({ minimum: 0, maximum: RODS_PER_TURN }),
    supplied: Type.Array(TileId)
})

export type CannesOptions = Type.Static<typeof CannesOptions>
export const CannesOptions = Type.Object({
    pirateShip: Type.Boolean(),
    storedTiles: Type.Boolean()
})

export type CannesGameState = Type.Static<typeof CannesGameState>
export const CannesGameState = Type.Object({
    ...Type.Omit(GameState, ['players', 'machineState']).properties,
    players: Type.Array(CannesPlayerState),
    machineState: Type.Enum(MachineState),
    options: CannesOptions,
    tiles: Type.Array(PlacedTile),
    cigars: Type.Array(Link, { maxItems: CIGAR_COUNT }),
    drawPile: TilePile,
    discardPile: TilePile,
    popularity: MovieCounts,
    // The party with the pirate ship, by one of its tiles.
    shipAt: Type.Optional(TileId),
    turn: TurnFacts
})

export const CannesGameStateValidator = Compile(CannesGameState)

export const CannesProjectedState = Visibility.createProjectionSchema(CannesGameState)
export type CannesProjectedState = Type.Static<typeof CannesProjectedState>
const CannesProjectedStateValidator = Compile(CannesProjectedState)

export class HydratedCannesGameState
    extends HydratableGameState<typeof CannesProjectedState, HydratedCannesPlayerState>
    implements CannesProjectedState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedCannesPlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare options: CannesOptions
    declare tiles: PlacedTile[]
    declare cigars: Link[]
    declare drawPile: HydratedTilePile
    declare discardPile: HydratedTilePile
    declare popularity: MovieCounts
    declare shipAt?: TileId
    declare turn: TurnFacts

    constructor(data: CannesProjectedState) {
        super(data, CannesProjectedStateValidator)
        this.players = data.players.map(
            (player: CannesProjectedPlayerState) => new HydratedCannesPlayerState(player)
        )
        this.drawPile = new HydratedTilePile(data.drawPile)
        this.discardPile = new HydratedTilePile(data.discardPile)
    }

    turnHolder(): HydratedCannesPlayerState {
        const turn = this.turnManager.currentTurn()
        assertExists(turn, 'A player must have the turn')
        return this.getPlayerState(turn.playerId)
    }

    town(): Town {
        return new Town(this.players.length, this.tiles)
    }

    network(playerId: string, town = this.town()): Network {
        return new Network(town, this.getPlayerState(playerId).rods, this.cigars)
    }

    // When the draw pile runs out, the discarded tiles are shuffled into a new one.
    drawHand(playerId: string): { drawn: number; reshuffled: boolean } {
        const player = this.getPlayerState(playerId)
        let drawn = 0
        let reshuffled = false
        while (drawn < TILES_DRAWN) {
            if (this.drawPile.isEmpty()) {
                if (this.discardPile.isEmpty()) break
                this.drawPile.add(this.discardPile.drawItems(this.discardPile.count()))
                this.drawPile.shuffle(this.getProtectedPrng().random)
                reshuffled = true
            }
            player.receive([this.drawPile.draw()])
            drawn += 1
        }
        return { drawn, reshuffled }
    }

    agents(playerId: string): number {
        return this.usableLots(playerId, Role.Agent).length
    }

    tilesBeforeNetwork(playerId: string): number {
        return Math.min(TILES_DRAWN, 1 + this.agents(playerId))
    }

    tilesThisTurn(playerId: string): number {
        return Math.min(TILES_DRAWN, 2 + this.agents(playerId))
    }

    mayLeaveTiles(playerId: string): boolean {
        if (this.turn.tiles > this.tilesBeforeNetwork(playerId)) return false
        return this.turn.tiles > 0 || !this.hasTileToLay(playerId)
    }

    layableTiles(playerId: string): TileId[] {
        const player = this.getPlayerState(playerId)
        const town = this.town()
        const tileIds = [...player.knownHand()]
        if (player.storedTile !== undefined) tileIds.push(player.storedTile)
        return tileIds.filter((tileId) => town.canLayAnywhere(tileId))
    }

    hasTileToLay(playerId: string): boolean {
        return this.layableTiles(playerId).length > 0
    }

    canLayTile(playerId: string, tileId: TileId, hex: Hex, turns: Side): boolean {
        const player = this.getPlayerState(playerId)
        return (
            this.turn.tiles < this.tilesThisTurn(playerId) &&
            player.holdsTile(tileId) &&
            this.town().canLay(tileId, hex, turns)
        )
    }

    canStoreTile(playerId: string, tileId: TileId): boolean {
        const player = this.getPlayerState(playerId)
        return (
            this.options.storedTiles &&
            this.turn.tiles < this.tilesThisTurn(playerId) &&
            player.rods.length > 0 &&
            player.hasRoomForTile() &&
            player.knownHand().includes(tileId)
        )
    }

    layTile(playerId: string, placed: PlacedTile) {
        this.getPlayerState(playerId).giveUpTile(placed.tileId)
        this.tiles.push(placed)
        this.turn.tiles += 1
    }

    allTilesLaid(): boolean {
        return (
            this.drawPile.isEmpty() &&
            this.discardPile.isEmpty() &&
            this.players.every((player) => player.handCount === 0)
        )
    }

    endsThisTurn(): boolean {
        return this.allTilesLaid() || this.cigars.length >= CIGAR_COUNT
    }

    rodPlaces(playerId: string): Link[] {
        const town = this.town()
        const network = this.network(playerId, town)
        return this.freeLinks(town).filter((link) => network.joinsRod(link))
    }

    canPlaceRod(playerId: string, link: Link): boolean {
        return (
            this.turn.rods < RODS_PER_TURN &&
            this.getPlayerState(playerId).rodsLeft() > 0 &&
            this.rodPlaces(playerId).some((place) => sameLink(place, link))
        )
    }

    looseRods(playerId: string): Link[] {
        const player = this.getPlayerState(playerId)
        if (this.turn.rods >= RODS_PER_TURN || player.rodsLeft() > 0) return []
        const network = this.network(playerId)
        return player.rods.filter((rod) => network.without(rod).isWhole())
    }

    rodPlacesWithout(playerId: string, rod: Link): Link[] {
        const town = this.town()
        const network = this.network(playerId, town).without(rod)
        return this.freeLinks(town).filter((link) => network.joinsRod(link))
    }

    canMoveRod(playerId: string, from: Link, to: Link): boolean {
        return (
            this.looseRods(playerId).some((rod) => sameLink(rod, from)) &&
            this.rodPlacesWithout(playerId, from).some((place) => sameLink(place, to))
        )
    }

    cigarsLeft(): number {
        return CIGAR_COUNT - this.cigars.length
    }

    cigarPlaces(playerId: string): Link[] {
        const town = this.town()
        const network = this.network(playerId, town)
        return this.freeLinks(town).filter(
            (link) => town.carriesCigar(link) && network.touches(link)
        )
    }

    mayPlaceCigar(playerId: string): boolean {
        return (
            this.cigarsLeft() > 0 &&
            this.getPlayerState(playerId).schedule[Good.People] >= PEOPLE_PER_CIGAR &&
            this.usableLots(playerId, Role.Golf).length > 0
        )
    }

    canPlaceCigar(playerId: string, link: Link): boolean {
        return (
            this.mayPlaceCigar(playerId) &&
            this.cigarPlaces(playerId).some((place) => sameLink(place, link))
        )
    }

    waitingSuppliers(playerId: string): Lot[] {
        return this.network(playerId)
            .lots()
            .filter(({ tile }) => tile.supply && !this.turn.supplied.includes(tile.id))
    }

    canMake(playerId: string, tileId: TileId): boolean {
        const recipe = tileDefinition(tileId).recipe
        return (
            recipe !== undefined &&
            holds(this.getPlayerState(playerId).schedule, recipe.inputs) &&
            this.network(playerId)
                .lots()
                .some(({ tile }) => tile.id === tileId)
        )
    }

    canTreatReviewer(playerId: string, genre: Genre): boolean {
        return (
            this.popularity[genre] < POPULARITY_MAX &&
            this.getPlayerState(playerId).schedule[Good.Beer] > 0 &&
            this.usableLots(playerId, Role.Reviewer).length > 0
        )
    }

    moviesReady(playerId: string): MovieCounts {
        const { schedule } = this.getPlayerState(playerId)
        return { action: schedule.action, girlie: schedule.girlie, sciFi: schedule.sciFi }
    }

    canReleaseMovies(playerId: string, movies: MovieCounts): boolean {
        return (
            GENRES.some((genre) => movies[genre] > 0) &&
            holds(this.getPlayerState(playerId).schedule, movies) &&
            this.network(playerId).reachesCannes()
        )
    }

    // The movies released together all earn the popularity from before it drops.
    releaseMovies(playerId: string, movies: MovieCounts): number {
        const profit = this.profitOf(movies)
        const player = this.getPlayerState(playerId)
        player.spend(movies)
        player.score += profit
        for (const genre of GENRES) {
            this.popularity[genre] = Math.max(
                POPULARITY_MIN,
                this.popularity[genre] - movies[genre]
            )
        }
        return profit
    }

    profitOf(movies: MovieCounts): number {
        return GENRES.reduce((sum, genre) => sum + movies[genre] * this.popularity[genre], 0)
    }

    canEndTurn(playerId: string, discards: SomeStock): boolean {
        const player = this.getPlayerState(playerId)
        const thrown = Object.values(discards).reduce((sum, count) => sum + (count ?? 0), 0)
        return holds(player.schedule, discards) && thrown >= player.goodsOverRoom()
    }

    shipSite(town = this.town()): Site | undefined {
        const lot = town.lots.find(({ tile }) => tile.id === this.shipAt)
        return lot && town.siteOf(lot.hex)
    }

    isAboard(playerId: string): boolean {
        const town = this.town()
        const lot = town.lots.find(({ tile }) => tile.id === this.shipAt)
        return lot !== undefined && this.network(playerId, town).reachesHex(lot.hex)
    }

    canShowPreRelease(playerId: string, good: PreReleaseGood): boolean {
        return this.getPlayerState(playerId).schedule[good] > 0 && this.isAboard(playerId)
    }

    shipDestinations(): Lot[][] {
        const town = this.town()
        const site = this.shipSite(town)
        return town.parties().filter((party) => town.siteOf(party[0].hex) !== site)
    }

    // The ship calls at the second party there is and leaves when only one is left.
    followParties(laid: TileId): 'arrived' | 'left' | undefined {
        if (!this.options.pirateShip || !isParty(tileDefinition(laid))) return undefined
        const parties = this.town().parties().length
        if (parties >= 2 && this.shipAt === undefined) {
            this.shipAt = laid
            return 'arrived'
        }
        if (parties < 2 && this.shipAt !== undefined) {
            delete this.shipAt
            return 'left'
        }
        return undefined
    }

    declareResult() {
        const best = Math.max(...this.players.map(({ score }) => score))
        const tied = this.players.filter(({ score }) => score === best)
        const last = this.turnManager.lastPlayer()
        const winner = this.turnManager.nextPlayer(last, (playerId) =>
            tied.some((player) => player.playerId === playerId)
        )
        assert(winner !== undefined, 'The game must have a winner')
        this.result = GameResult.Win
        this.winningPlayerIds = [winner]
    }

    private usableLots(playerId: string, role: Role): Lot[] {
        return this.network(playerId)
            .lots()
            .filter(({ tile }) => tile.role === role)
    }

    private freeLinks(town: Town): Link[] {
        const taken = new Set(
            [...this.cigars, ...this.players.flatMap(({ rods }) => rods)].map(linkKey)
        )
        return town.links().filter((link) => !taken.has(linkKey(link)))
    }
}
