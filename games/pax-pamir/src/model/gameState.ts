import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameState,
    HydratableGameState,
    Visibility,
    assertExists,
    remove,
    type GameResult,
    type HydratedTurnManager,
    type PrngState,
    type RandomState
} from '@tabletop/common'
import { Deck, HydratedDeck } from '../components/deck.js'
import { cardDefinition } from '../components/cards.js'
import { CYLINDERS_PER_EMPIRE, EMPIRES, Empire } from '../components/empires.js'
import { Capability, Headline } from '../components/khyberKnives.js'
import { Mode, UnitKind } from '../components/modes.js'
import { CONNECTIONS, Connection, REGIONS, Region } from '../components/regions.js'
import { ACTIONS_PER_TURN, CUBES_PER_PLAYER } from '../components/setup.js'
import { MachineState } from '../definition/states.js'
import { Market } from './market.js'
import { PieceKind, type Piece, type SpyPost } from './pieces.js'
import { HydratedPaxPlayerState, PaxPlayerState, rankOf, type TableauCard } from './playerState.js'
import { SpecialPlan } from './held.js'
import { Ask, Task } from './tasks.js'
import { Wazir } from './wazirs.js'

const Cylinders = Type.Record(Type.String(), Type.Integer({ minimum: 0 }))
const Cubes = Type.Record(Type.String(), Type.Integer({ minimum: 0 }))

export type Units = Type.Static<typeof Units>
export const Units = Type.Object({
    // Armies by region then empire, roads by connection then empire, tribes by region then player.
    armies: Type.Record(Type.String(), Cylinders),
    roads: Type.Record(Type.String(), Cylinders),
    tribes: Type.Record(Type.String(), Cubes)
})

export type PaxTurn = Type.Static<typeof PaxTurn>
export const PaxTurn = Type.Object({
    actionsLeft: Type.Integer({ minimum: 0 }),
    // Actions taken so far, those that were free under the regime included.
    taken: Type.Integer({ minimum: 0 }),
    // Tableau cards that have taken their one special action.
    used: Type.Array(Type.Integer()),
    // Market cards the player has put a rupee on, which they may not buy.
    paid: Type.Array(Type.Integer()),
    discards: Type.Integer({ minimum: 0 }),
    agreed: Type.Array(Ask),
    refused: Type.Array(Ask),
    // What those who refused would settle for instead, which the player may accept.
    offers: Type.Array(Ask),
    // Those who have taken a Badal token for a loss this turn.
    avenged: Type.Optional(Type.Array(Type.String())),
    // Units the turn's campaigns have eliminated.
    eliminated: Type.Optional(Type.Integer({ minimum: 0 })),
    ended: Type.Boolean()
})

export function newTurn(): PaxTurn {
    return {
        actionsLeft: ACTIONS_PER_TURN,
        taken: 0,
        used: [],
        paid: [],
        discards: 0,
        agreed: [],
        refused: [],
        offers: [],
        ended: false
    }
}

export type Pools = Type.Static<typeof Pools>
export const Pools = Type.Object({
    [Empire.British]: Type.Integer({ minimum: 0 }),
    [Empire.Russian]: Type.Integer({ minimum: 0 }),
    [Empire.Afghan]: Type.Integer({ minimum: 0 })
})

// A Headline that stays on the table until its effect is over.
export type LastingHeadline = Type.Static<typeof LastingHeadline>
export const LastingHeadline = Type.Object({
    cardId: Type.Enum(Headline),
    // What it holds of everybody's.
    rupees: Type.Optional(Type.Integer({ minimum: 0 })),
    // Headlines still to come before it is over.
    left: Type.Optional(Type.Integer({ minimum: 0 }))
})

export enum FinaleReason {
    Supremacy = 'supremacy',
    LastToppleFailed = 'lastToppleFailed',
    Points = 'points'
}

export type Standing = Type.Static<typeof Standing>
export const Standing = Type.Object({
    playerId: Type.String(),
    // Influence in the supreme empire or victory points; nothing when only the tie-breaker counts.
    score: Type.Integer(),
    stars: Type.Integer(),
    rupees: Type.Integer()
})

export type Finale = Type.Static<typeof Finale>
export const Finale = Type.Object({
    reason: Type.Enum(FinaleReason),
    empire: Type.Optional(Type.Enum(Empire)),
    // From the winner down.
    standings: Type.Array(Standing)
})

export type PaxGameState = Type.Static<typeof PaxGameState>
export const PaxGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(PaxPlayerState),
            machineState: Type.Enum(MachineState),
            deck: Deck,
            market: Market,
            discards: Type.Array(Type.Integer()),
            regime: Type.Enum(Mode),
            units: Units,
            turn: PaxTurn,
            tasks: Type.Array(Task),
            // What the player taking the turn is about to do, while another may stop it.
            held: Type.Optional(SpecialPlan),
            // The six Wazir cards, in games that use them.
            wazirs: Type.Optional(Type.Array(Wazir)),
            // With Khyber Knives, how many cylinders each empire has, on the table and in its reserve.
            pools: Type.Optional(Pools),
            headlines: Type.Optional(Type.Array(LastingHeadline)),
            // The Topple just bought, until it is resolved.
            topple: Type.Optional(Type.Integer()),
            // The empire the last Topple found supreme; none after a failed one. One that slips off
            // the market changes nothing.
            lastSupreme: Type.Optional(Type.Enum(Empire)),
            finale: Type.Optional(Finale)
        })
    ])
)

export const PaxGameStateValidator = Compile(PaxGameState)

export const PaxProjectedState = Visibility.createProjectionSchema(PaxGameState)
export type PaxProjectedState = Type.Static<typeof PaxProjectedState>
export const PaxProjectedStateValidator = Compile(PaxProjectedState)

type UnitCounts = Record<string, Record<string, number>>

// Whether the game is played with all of Khyber Knives.
export function isExpanded(state: Pick<PaxProjectedState, 'pools'>): boolean {
    return state.pools !== undefined
}

export type SpySeat = { ownerId: string; card: TableauCard; post: SpyPost }

export class HydratedPaxGameState
    extends HydratableGameState<typeof PaxProjectedState, HydratedPaxPlayerState>
    implements PaxProjectedState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare protectedPrng?: RandomState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedPaxPlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare deck: HydratedDeck
    declare market: Market
    declare discards: number[]
    declare regime: Mode
    declare units: Units
    declare turn: PaxTurn
    declare tasks: Task[]
    declare held?: SpecialPlan
    declare wazirs?: Wazir[]
    declare pools?: Pools
    declare headlines?: LastingHeadline[]
    declare topple?: number
    declare lastSupreme?: Empire
    declare finale?: Finale

    constructor(data: PaxProjectedState) {
        super(data, PaxProjectedStateValidator)
        this.players = data.players.map((player) => new HydratedPaxPlayerState(player))
        this.deck = new HydratedDeck(data.deck)
    }

    turnPlayerId(): string | undefined {
        return this.turnManager.currentTurn()?.playerId
    }

    seatedPlayers(): HydratedPaxPlayerState[] {
        return this.turnManager.turnOrder.map((playerId) => this.getPlayerState(playerId))
    }

    // Clockwise from the left of a player, who comes last.
    playersAfter(playerId: string): string[] {
        const order = this.turnManager.turnOrder
        const at = order.indexOf(playerId)
        return [...order.slice(at + 1), ...order.slice(0, at + 1)]
    }

    ownerOf(cardId: number): HydratedPaxPlayerState | undefined {
        return this.players.find((player) => player.tableauCard(cardId) !== undefined)
    }

    tableauCard(cardId: number): TableauCard {
        const card = this.ownerOf(cardId)?.tableauCard(cardId)
        assertExists(card, 'That card is not in a tableau')
        return card
    }

    armies(region: Region, empire: Empire): number {
        return this.units.armies[region]?.[empire] ?? 0
    }

    roads(connection: Connection, empire: Empire): number {
        return this.units.roads[connection]?.[empire] ?? 0
    }

    tribes(region: Region, playerId: string): number {
        return this.units.tribes[region]?.[playerId] ?? 0
    }

    spySeats(playerId: string): SpySeat[] {
        return this.seatedPlayers().flatMap((owner) =>
            owner.tableau.flatMap((card) =>
                card.spies
                    .filter((spy) => spy.playerId === playerId)
                    .map((spy) => ({ ownerId: owner.playerId, card, post: spy.post }))
            )
        )
    }

    cubesLeft(playerId: string): number {
        const inPlay =
            this.totalOf(this.units.tribes, playerId) +
            this.spySeats(playerId).length +
            this.getPlayerState(playerId).gifts.length
        const jailed = this.players.flatMap((player) => player.prisoners ?? [])
        const captive = jailed.filter((ownerId) => ownerId === playerId).length
        return CUBES_PER_PLAYER - inPlay - captive
    }

    cylindersLeft(empire: Empire): number {
        return this.poolOf(empire) - this.armyTotal(empire) - this.roadTotal(empire)
    }

    // An empire's cylinders, wherever they are.
    poolOf(empire: Empire): number {
        return this.pools?.[empire] ?? CYLINDERS_PER_EMPIRE
    }

    headline(cardId: Headline): LastingHeadline | undefined {
        return this.headlines?.find((headline) => headline.cardId === cardId)
    }

    // The stars a card has where it lies, those of its augments included.
    rankOf(cardId: number): number {
        const card = this.ownerOf(cardId)?.tableauCard(cardId)
        return card ? rankOf(card) : cardDefinition(cardId).rank
    }

    armyTotal(empire: Empire): number {
        return this.totalOf(this.units.armies, empire)
    }

    roadTotal(empire: Empire): number {
        return this.totalOf(this.units.roads, empire)
    }

    tribeTotal(playerId: string): number {
        return this.totalOf(this.units.tribes, playerId)
    }

    addArmies(region: Region, empire: Empire, count: number) {
        this.addTo(this.units.armies, region, empire, count)
    }

    addRoads(connection: Connection, empire: Empire, count: number) {
        this.addTo(this.units.roads, connection, empire, count)
    }

    addTribes(region: Region, playerId: string, count: number) {
        this.addTo(this.units.tribes, region, playerId, count)
    }

    // Every place a player's cubes stand, each once however many cubes are there.
    cubesInPlay(playerId: string): Piece[] {
        const spies: Piece[] = []
        for (const { card, post } of this.spySeats(playerId)) {
            const known = spies.some(
                (spy) =>
                    spy.kind === PieceKind.Spy && spy.cardId === card.cardId && spy.post === post
            )
            if (!known) spies.push({ kind: PieceKind.Spy, cardId: card.cardId, post })
        }
        const tribes = REGIONS.filter((region) => this.tribes(region, playerId) > 0).map(
            (region): Piece => ({ kind: PieceKind.Tribe, region })
        )
        const gifts = this.getPlayerState(playerId).gifts.map((gift): Piece => ({
            kind: PieceKind.Gift,
            gift
        }))
        return [...tribes, ...spies, ...gifts]
    }

    cylindersInPlay(empire: Empire): Piece[] {
        const armies = REGIONS.filter((region) => this.armies(region, empire) > 0).map(
            (region): Piece => ({ kind: PieceKind.Army, region })
        )
        const roads = CONNECTIONS.filter((connection) => this.roads(connection, empire) > 0).map(
            (connection): Piece => ({ kind: PieceKind.Road, connection })
        )
        return [...armies, ...roads]
    }

    removeSpy(cardId: number, playerId: string, post: SpyPost) {
        const { spies } = this.tableauCard(cardId)
        const spy = spies.find(
            (candidate) => candidate.playerId === playerId && candidate.post === post
        )
        assertExists(spy, 'There is no such spy on that card')
        remove(spies, spy)
    }

    loyalPlayers(empire: Empire): HydratedPaxPlayerState[] {
        return this.players.filter((player) => player.loyalty === empire)
    }

    // How many units of a kind count for an empire's supremacy: its cylinders, or the cubes of its
    // loyalists, those that a capability makes count twice included.
    unitTotal(empire: Empire, unit: UnitKind): number {
        const loyalists = this.loyalPlayers(empire)
        const cubes = (count: (playerId: string) => number, doubling: Capability) =>
            loyalists.reduce(
                (sum, player) => sum + count(player.playerId) * (player.commands(doubling) ? 2 : 1),
                0
            )
        switch (unit) {
            case UnitKind.Army:
                return (
                    this.armyTotal(empire) *
                    (loyalists.some((player) => player.commands(Capability.LegendaryVictory))
                        ? 2
                        : 1)
                )
            case UnitKind.Road:
                return this.roadTotal(empire)
            case UnitKind.Tribe:
                return cubes((playerId) => this.tribeTotal(playerId), Capability.DynastyBuilding)
            case UnitKind.Spy:
                return cubes(
                    (playerId) => this.spySeats(playerId).length,
                    Capability.CriticalIntelligence
                )
        }
    }

    empiresByUnits(unit: UnitKind): Record<Empire, number> {
        const [british, russian, afghan] = EMPIRES.map((empire) => this.unitTotal(empire, unit))
        return {
            [Empire.British]: british,
            [Empire.Russian]: russian,
            [Empire.Afghan]: afghan
        }
    }

    private addTo(counts: UnitCounts, place: string, key: string, count: number) {
        const here = counts[place] ?? {}
        const total = (here[key] ?? 0) + count
        if (total > 0) here[key] = total
        else delete here[key]
        counts[place] = here
    }

    private totalOf(counts: UnitCounts, key: string): number {
        return Object.values(counts).reduce((sum, here) => sum + (here[key] ?? 0), 0)
    }
}
