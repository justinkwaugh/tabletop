import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameResult,
    GameState,
    HydratableGameState,
    HydratedPhaseManager,
    HydratedRoundManager,
    HydratedTurnManager,
    PhaseManager,
    PrngState,
    RoundManager,
    SimpleAuction,
    assertExists,
    type RandomState
} from '@tabletop/common'
import { Era, WaterworkKind } from '../components/eras.js'
import { KingdomId } from '../components/kingdoms.js'
import { Terrain, type HexId } from '../components/map.js'
import { NationId } from '../components/nations.js'
import { PRICE_TRACK } from '../components/prices.js'
import { MachineState } from '../definition/states.js'
import { HydratedUrPlayerState, UrPlayerState } from './playerState.js'
import { Autopass } from './autopassState.js'

export type LandMarker = Type.Static<typeof LandMarker>
export const LandMarker = Type.Object({
    playerId: Type.String(),
    // Sold land keeps its owner's flipped marker until another player buys it.
    flipped: Type.Boolean()
})

export type Crew = Type.Static<typeof Crew>
export const Crew = Type.Object({
    id: Type.String(),
    era: Type.Enum(Era),
    dug: Type.Boolean()
})

export type Kingdom = Type.Static<typeof Kingdom>
export const Kingdom = Type.Object({
    id: Type.Enum(KingdomId),
    active: Type.Boolean(),
    monarchId: Type.Optional(Type.String()),
    treasury: Type.Integer({ minimum: 0 }),
    crews: Type.Array(Crew)
})

export type Waterwork = Type.Static<typeof Waterwork>
export const Waterwork = Type.Object({
    hexId: Type.String(),
    kingdomId: Type.Enum(KingdomId),
    kind: Type.Enum(WaterworkKind),
    era: Type.Enum(Era)
})

export enum NationStatus {
    Independent = 'independent',
    Assimilated = 'assimilated',
    Dissolved = 'dissolved'
}

export type NationOffer = Type.Static<typeof NationOffer>
export const NationOffer = Type.Object({
    playerId: Type.String(),
    amount: Type.Integer({ minimum: 0 })
})

export type NationState = Type.Static<typeof NationState>
export const NationState = Type.Object({
    id: Type.Enum(NationId),
    status: Type.Enum(NationStatus),
    ownerPlayerId: Type.Optional(Type.String()),
    ownerKingdomId: Type.Optional(Type.Enum(KingdomId)),
    // Offers in the order their markers lie, left to right; only the last is held back.
    offers: Type.Array(NationOffer)
})

export type NationDivision = Type.Static<typeof NationDivision>
export const NationDivision = Type.Object({
    ashurPrice: Type.Integer({ minimum: 0 }),
    passesInRow: Type.Integer({ minimum: 0 }),
    auction: Type.Optional(
        Type.Object({
            nationId: Type.Enum(NationId),
            bidding: SimpleAuction
        })
    )
})

export type Primogeniture = Type.Static<typeof Primogeniture>
export const Primogeniture = Type.Object({
    holderId: Type.String(),
    bid: Type.Optional(Type.Integer({ minimum: 1 }))
})

export type SettlementSales = Type.Static<typeof SettlementSales>
export const SettlementSales = Type.Object({
    playerId: Type.String(),
    types: Type.Array(Type.Enum(Terrain)),
    kingdoms: Type.Array(Type.Enum(KingdomId))
})

export type Settlement = Type.Static<typeof Settlement>
export const Settlement = Type.Object({
    passesInRow: Type.Integer({ minimum: 0 }),
    // Lands a player may no longer buy this phase, because of what they sold.
    sales: Type.Array(SettlementSales),
    turn: Type.Object({
        bought: Type.Boolean(),
        acted: Type.Boolean()
    }),
    // Selling actions taken this phase, which an autopass watching for sales compares against.
    saleCount: Type.Optional(Type.Integer({ minimum: 0 })),
    // Players passing their turns for the rest of the phase.
    autopass: Type.Optional(Type.Array(Autopass))
})

export enum RequestKind {
    Pump = 'pump',
    Assimilation = 'assimilation'
}

export type PumpRequest = Type.Static<typeof PumpRequest>
export const PumpRequest = Type.Object({
    kind: Type.Literal(RequestKind.Pump),
    kingdomId: Type.Enum(KingdomId),
    hexId: Type.String(),
    landownerId: Type.String(),
    // Calah's free waterwork: the card is discarded instead of paid for.
    free: Type.Boolean()
})

export type AssimilationRequest = Type.Static<typeof AssimilationRequest>
export const AssimilationRequest = Type.Object({
    kind: Type.Literal(RequestKind.Assimilation),
    kingdomId: Type.Enum(KingdomId),
    nationId: Type.Enum(NationId),
    price: Type.Integer({ minimum: 0 }),
    answeringPlayerId: Type.String()
})

export type DevelopmentRequest = Type.Static<typeof DevelopmentRequest>
export const DevelopmentRequest = Type.Union([PumpRequest, AssimilationRequest])

export type Development = Type.Static<typeof Development>
export const Development = Type.Object({
    order: Type.Array(Type.Enum(KingdomId)),
    // The states that have finished their turn.
    finished: Type.Array(Type.Enum(KingdomId)),
    eriduDone: Type.Boolean(),
    // Whether the Barahshum owner has been asked before the current state's turn.
    barahshumAsked: Type.Boolean(),
    // Once a state builds, hires or assimilates, it can dig no more this turn.
    building: Type.Boolean(),
    request: Type.Optional(DevelopmentRequest)
})

export type WaterFrame = Type.Static<typeof WaterFrame>
export const WaterFrame = Type.Object({
    // The waterwork's area after those of the frames that sent the water, one root at a time.
    id: Type.String(),
    hexId: Type.String(),
    amount: Type.Integer({ minimum: 0 }),
    // Pumps this water has already been at.
    visited: Type.Array(Type.String()),
    // Whether the waterwork has decided where its water goes.
    decided: Type.Boolean(),
    // The frame that sent this water, which takes back what cannot be used.
    parentId: Type.Optional(Type.String())
})

export enum RainStage {
    RiverOne = 'riverOne',
    RiverTwo = 'riverTwo',
    RiverThree = 'riverThree',
    Lower = 'lower',
    Mouth = 'mouth'
}

export type Rain = Type.Static<typeof Rain>
export const Rain = Type.Object({
    stage: Type.Enum(RainStage),
    // The river area of the stage the water last reached; none before it reaches the first.
    reached: Type.Optional(Type.String()),
    water: Type.Integer({ minimum: 0 }),
    // Water waiting at junction 4 and junction 5.
    atJunctionFour: Type.Integer({ minimum: 0 }),
    atJunctionFive: Type.Integer({ minimum: 0 }),
    frames: Type.Array(WaterFrame),
    irrigated: Type.Array(Type.Object({ hexId: Type.String(), kingdomId: Type.Enum(KingdomId) })),
    outflow: Type.Optional(Type.Integer({ minimum: 0 }))
})

export type Harvest = Type.Static<typeof Harvest>
export const Harvest = Type.Object({
    kingdomId: Type.Enum(KingdomId),
    amount: Type.Integer({ minimum: 0 }),
    decided: Type.Boolean()
})

export enum EndReason {
    Revolution = 'revolution',
    Invasion = 'invasion'
}

export type UrGameState = Type.Static<typeof UrGameState>
export type CardsLeft = Type.Static<typeof CardsLeft>
export const CardsLeft = Type.Object({
    [Era.One]: Type.Integer({ minimum: 0 }),
    [Era.Two]: Type.Integer({ minimum: 0 }),
    [Era.Three]: Type.Integer({ minimum: 0 }),
    [Era.Four]: Type.Integer({ minimum: 0 })
})

// A price as printed on the land price bar.
const Price = Type.Integer({
    minimum: PRICE_TRACK[0],
    maximum: PRICE_TRACK[PRICE_TRACK.length - 1]
})

export const UrGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(UrPlayerState),
            machineState: Type.Enum(MachineState),
            rounds: RoundManager,
            phases: PhaseManager,
            land: Type.Record(Type.String(), LandMarker),
            // The printed price each land type's marker stands on.
            prices: Type.Object({
                [Terrain.Hills]: Price,
                [Terrain.Forest]: Price,
                [Terrain.Savannah]: Price,
                [Terrain.Desert]: Price
            }),
            kingdoms: Type.Array(Kingdom),
            nations: Type.Array(NationState),
            waterworks: Type.Array(Waterwork),
            canals: Type.Array(Type.String()),
            // Cards left in each era's stack; the Millennium stack never runs out.
            cardsLeft: CardsLeft,
            era: Type.Enum(Era),
            nextCrewNumber: Type.Integer({ minimum: 1 }),
            primogeniture: Primogeniture,
            division: Type.Optional(NationDivision),
            settlement: Type.Optional(Settlement),
            development: Type.Optional(Development),
            rain: Type.Optional(Rain),
            harvests: Type.Optional(Type.Array(Harvest)),
            // States that revolted this round; the game ends after its rainy season.
            revolutions: Type.Array(Type.Enum(KingdomId)),
            endReasons: Type.Array(Type.Enum(EndReason))
        })
    ])
)

export const UrGameStateValidator = Compile(UrGameState)

export class HydratedUrGameState
    extends HydratableGameState<typeof UrGameState, HydratedUrPlayerState>
    implements UrGameState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare protectedPrng?: RandomState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedUrPlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare rounds: HydratedRoundManager
    declare phases: HydratedPhaseManager
    declare land: Record<HexId, LandMarker>
    declare prices: UrGameState['prices']
    declare kingdoms: Kingdom[]
    declare nations: NationState[]
    declare waterworks: Waterwork[]
    declare canals: string[]
    declare cardsLeft: CardsLeft
    declare era: Era
    declare nextCrewNumber: number
    declare primogeniture: Primogeniture
    declare division?: NationDivision
    declare settlement?: Settlement
    declare development?: Development
    declare rain?: Rain
    declare harvests?: Harvest[]
    declare revolutions: KingdomId[]
    declare endReasons: EndReason[]

    constructor(data: UrGameState) {
        super(data, UrGameStateValidator)
        this.players = data.players.map((player) => new HydratedUrPlayerState(player))
        this.rounds = new HydratedRoundManager(data.rounds)
        this.phases = new HydratedPhaseManager(data.phases)
    }

    get seatOrder(): string[] {
        return this.turnManager.turnOrder
    }

    kingdom(id: KingdomId): Kingdom {
        const kingdom = this.kingdoms.find((candidate) => candidate.id === id)
        assertExists(kingdom, `No state ${id}`)
        return kingdom
    }

    nation(id: NationId): NationState {
        const nation = this.nations.find((candidate) => candidate.id === id)
        assertExists(nation, `No nation ${id}`)
        return nation
    }

    waterworkAt(hexId: HexId): Waterwork | undefined {
        return this.waterworks.find((waterwork) => waterwork.hexId === hexId)
    }

    marker(hexId: HexId): LandMarker | undefined {
        return this.land[hexId]
    }

    // Land owned by a player: an unflipped marker.
    ownerOf(hexId: HexId): string | undefined {
        const marker = this.land[hexId]
        return marker && !marker.flipped ? marker.playerId : undefined
    }

    money(playerId: string): number {
        return this.getPlayerState(playerId).money
    }
}
