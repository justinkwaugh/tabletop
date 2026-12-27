import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameResult,
    GameState,
    HydratableGameState,
    HydratedRoundManager,
    HydratedTurnManager,
    PrngState,
    RoundManager,
    Visibility,
    type RandomState
} from '@tabletop/common'
import {
    BUILDINGS,
    BuildingType,
    LIMITED_BUILDINGS,
    isLimitedBuilding
} from '../components/buildings.js'
import { Good, GoodCounts } from '../components/goods.js'
import { MachineState } from '../definition/states.js'
import { Countryside, HydratedCountryside } from './countryside.js'
import { piecesIn, type HydratedEstate } from './estate.js'
import { HexId } from './hexes.js'
import type { Land } from './land.js'
import { AntiquityPlayerState, HydratedAntiquityPlayerState } from './playerState.js'
import { reachOf, settledHexes, zoneFrom } from './zone.js'

export type TradeOffer = Type.Static<typeof TradeOffer>
export const TradeOffer = Type.Object({
    id: Type.String(),
    fromId: Type.String(),
    toId: Type.String(),
    give: GoodCounts,
    take: GoodCounts,
    // Whether the one who offers has the manned market; otherwise the other must have it.
    market: Type.Boolean()
})

export type FieldTurn = Type.Static<typeof FieldTurn>
export const FieldTurn = Type.Object({
    seedUsed: Type.Boolean(),
    cleaned: Type.Boolean(),
    resting: Type.Array(Type.String())
})

export function newFieldTurn(): FieldTurn {
    return { seedUsed: false, cleaned: false, resting: [] }
}

export type BuriedGood = Type.Static<typeof BuriedGood>
export const BuriedGood = Type.Object({ hex: HexId, good: Type.Enum(Good) })

export type AntiquityGameState = Type.Static<typeof AntiquityGameState>
export const AntiquityGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(AntiquityPlayerState),
            machineState: Type.Enum(MachineState),
            rounds: RoundManager,
            famine: Type.Integer(),
            countryside: Countryside,
            buried: Visibility.protect(Type.Array(BuriedGood), {
                policy: Visibility.Policy.HostOnly
            }),
            discovered: Type.Array(Type.Enum(Good)),
            offers: Type.Array(TradeOffer),
            // Games stored before each player counted their own offers still hold it.
            offersMade: Type.Optional(Type.Unsafe<never>(Type.Integer())),
            cathedralsBuilt: Type.Integer(),
            fieldTurn: Type.Optional(FieldTurn),
            pollutionWaves: Type.Integer()
        })
    ])
)

export const AntiquityGameStateValidator = Compile(AntiquityGameState)

export const AntiquityProjectedState = Visibility.createProjectionSchema(AntiquityGameState)
export type AntiquityProjectedState = Type.Static<typeof AntiquityProjectedState>
export const AntiquityProjectedStateValidator = Compile(AntiquityProjectedState)

export class HydratedAntiquityGameState
    extends HydratableGameState<typeof AntiquityProjectedState, HydratedAntiquityPlayerState>
    implements AntiquityProjectedState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare protectedPrng?: RandomState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedAntiquityPlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare rounds: HydratedRoundManager
    declare famine: number
    declare countryside: HydratedCountryside
    declare buried: BuriedGood[]
    declare discovered: Good[]
    declare offers: TradeOffer[]
    declare offersMade?: never
    declare cathedralsBuilt: number
    declare fieldTurn?: FieldTurn
    declare pollutionWaves: number

    constructor(data: AntiquityProjectedState) {
        super(data, AntiquityProjectedStateValidator)
        this.players = data.players.map((player) => new HydratedAntiquityPlayerState(player))
        this.rounds = new HydratedRoundManager(data.rounds)
        this.countryside = new HydratedCountryside(data.countryside)
    }

    round(): number {
        return this.rounds.series.length
    }

    contenders(): HydratedAntiquityPlayerState[] {
        return this.turnManager.turnOrder
            .map((playerId) => this.getPlayerState(playerId))
            .filter((player) => !player.isEliminated)
    }

    men(player: HydratedAntiquityPlayerState, estate: HydratedEstate = player.cities): Men {
        const total = estate.men()
        const inField = this.countryside.producersOf(player.playerId).length
        const inCity = estate.mannedCount()
        return { total, inField, inCity, free: total - inField - inCity }
    }

    zone(playerId: string, land: Land = this.countryside.survey()): Set<HexId> {
        const player = this.getPlayerState(playerId)
        return zoneFrom(land, settledHexes(this.countryside, playerId), reachOf(player.estate))
    }

    supplyLeft(type: BuildingType): number {
        const { supply } = BUILDINGS[type]
        if (supply === undefined) return Infinity
        const standing = this.players
            .flatMap(({ estate }) => estate.ofType(type))
            .reduce((sum, building) => sum + piecesIn(building), 0)
        return supply - standing
    }

    supplyFor(player: HydratedAntiquityPlayerState, type: BuildingType): number {
        if (!isLimitedBuilding(type)) return Infinity
        const pieces = (estate: HydratedEstate) =>
            estate.ofType(type).reduce((sum, building) => sum + piecesIn(building), 0)
        return this.supplyLeft(type) + pieces(player.estate) - pieces(player.cities)
    }

    limitedSupplies(): { type: BuildingType; left: number }[] {
        return LIMITED_BUILDINGS.map((type) => ({ type, left: this.supplyLeft(type) }))
    }

    eliminate(player: HydratedAntiquityPlayerState) {
        player.eliminatedRound = this.round()
        player.gravesDue = 0
        player.pollution = undefined
        player.estate.dismissMen()
        this.setIdle(player.playerId)
    }

    setActive(playerId: string) {
        if (!this.activePlayerIds.includes(playerId)) this.activePlayerIds.push(playerId)
    }

    setIdle(playerId: string) {
        this.activePlayerIds = this.activePlayerIds.filter((id) => id !== playerId)
    }
}

export type Men = { total: number; inField: number; inCity: number; free: number }
