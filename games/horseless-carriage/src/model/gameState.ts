import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameResult,
    GameState,
    HydratableGameState,
    HydratedTurnManager,
    PrngState,
    Visibility,
    type RandomState
} from '@tabletop/common'
import { FLOOR_EXPANSIONS, LAST_YEAR } from '../components/board.js'
import { Dimension, Specs } from '../components/dimensions.js'
import { StationType, sharedSupply } from '../components/stations.js'
import { VehicleCounts, vehicleCounts } from '../components/vehicles.js'
import { MachineState } from '../definition/states.js'
import { Rect } from './geometry.js'
import { HorselessPlayerState, HydratedHorselessPlayerState } from './playerState.js'
import { ResearchMove } from './research.js'

export enum Axis {
    Bottom = 'bottom',
    Left = 'left'
}

export type ActiveTracks = Type.Static<typeof ActiveTracks>
export const ActiveTracks = Type.Object({
    [Axis.Bottom]: Type.Enum(Dimension),
    [Axis.Left]: Type.Enum(Dimension),
    // The axis whose dimension is replaced at the end of the year.
    obsolete: Type.Enum(Axis),
    offBoard: Type.Array(Type.Enum(Dimension))
})

/** A niche with sparks or buyers. Its x counts from the left and its y from the bottom. */
export type Niche = Type.Static<typeof Niche>
export const Niche = Type.Object({
    x: Type.Integer(),
    y: Type.Integer(),
    sparks: VehicleCounts,
    buyers: VehicleCounts
})

export type Timecard = Type.Static<typeof Timecard>
export const Timecard = Type.Object({ clocks: Type.Integer(), flipped: Type.Boolean() })

export type FocusTrack = Type.Static<typeof FocusTrack>
export const FocusTrack = Type.Object({
    slots: Type.Array(Type.Union([Type.String(), Type.Null()])),
    passed: Type.Array(Type.String())
})

export type MarketWindow = Type.Static<typeof MarketWindow>
export const MarketWindow = Type.Object({
    playerId: Type.String(),
    dealerId: Type.String(),
    rect: Rect,
    sold: VehicleCounts
})

export type Quadrant = Type.Static<typeof Quadrant>
export const Quadrant = Type.Union([
    Type.Literal(1),
    Type.Literal(2),
    Type.Literal(3),
    Type.Literal(4)
])

export type PlayedCard = Type.Static<typeof PlayedCard>
export const PlayedCard = Type.Object({
    playerId: Type.String(),
    quadrant: Quadrant,
    cardId: Visibility.protect(Type.String(), { policy: Visibility.Policy.Owner })
})

export type HorselessGameState = Type.Static<typeof HorselessGameState>
export const HorselessGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(HorselessPlayerState),
            machineState: Type.Enum(MachineState),
            introductory: Type.Boolean(),
            // Hotseat players share a screen, so they build one after the other.
            oneAtATime: Type.Boolean(),
            // Year 0 is the setup, in which everyone places their first two departments.
            year: Type.Integer(),
            tracks: ActiveTracks,
            minimums: Specs,
            market: Type.Array(Niche),
            // By price segment, from the bottom left up. A segment without a price has 0.
            prices: Type.Array(Type.Integer()),
            timecard: Timecard,
            researched: Type.Array(ResearchMove),
            focus: Type.Optional(FocusTrack),
            windows: Type.Array(MarketWindow),
            cardsInPlay: Type.Array(PlayedCard)
        })
    ])
)

export const HorselessGameStateValidator = Compile(HorselessGameState)

export const HorselessProjectedState = Visibility.createProjectionSchema(HorselessGameState)
export type HorselessProjectedState = Type.Static<typeof HorselessProjectedState>
export const HorselessProjectedStateValidator = Compile(HorselessProjectedState)

type ProjectedPlayedCard = HorselessProjectedState['cardsInPlay'][number]

export class HydratedHorselessGameState
    extends HydratableGameState<typeof HorselessProjectedState, HydratedHorselessPlayerState>
    implements HorselessProjectedState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare protectedPrng?: RandomState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedHorselessPlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare introductory: boolean
    declare oneAtATime: boolean
    declare year: number
    declare tracks: ActiveTracks
    declare minimums: Specs
    declare market: Niche[]
    declare prices: number[]
    declare timecard: Timecard
    declare researched: ResearchMove[]
    declare focus?: FocusTrack
    declare windows: MarketWindow[]
    declare cardsInPlay: ProjectedPlayedCard[]

    constructor(data: HorselessProjectedState) {
        super(data, HorselessProjectedStateValidator)
        this.players = data.players.map((player) => new HydratedHorselessPlayerState(player))
    }

    /** From the highest engineering focus to the lowest. */
    get engineeringOrder(): readonly string[] {
        return this.turnManager.turnOrder
    }

    /** From the highest sales focus to the lowest. */
    get salesOrder(): readonly string[] {
        return this.engineeringOrder.toReversed()
    }

    /** Whether the game ends when this year's market closes. */
    get isLastYear(): boolean {
        return this.timecard.flipped || this.year >= LAST_YEAR
    }

    inEngineeringOrder(): HydratedHorselessPlayerState[] {
        return this.engineeringOrder.map((playerId) => this.getPlayerState(playerId))
    }

    expansionsLeft(): number {
        return Math.max(0, FLOOR_EXPANSIONS - Math.max(0, this.year - 1))
    }

    supplyLeft(type: StationType): number {
        const supply = sharedSupply(type, this.players.length)
        if (supply === undefined) return Infinity
        return supply - this.players.reduce((sum, player) => sum + player.countOf(type), 0)
    }

    niche(x: number, y: number): Niche | undefined {
        return this.market.find((niche) => niche.x === x && niche.y === y)
    }

    openNiche(x: number, y: number): Niche {
        const existing = this.niche(x, y)
        if (existing) return existing
        const niche: Niche = { x, y, sparks: vehicleCounts(), buyers: vehicleCounts() }
        this.market.push(niche)
        return niche
    }

    tick(clocks: number) {
        if (this.timecard.flipped || clocks === 0) return
        const left = this.timecard.clocks - clocks
        this.timecard = { clocks: Math.max(0, left), flipped: left <= 0 }
    }

    setIdle(playerId: string) {
        this.activePlayerIds = this.activePlayerIds.filter((id) => id !== playerId)
    }
}
