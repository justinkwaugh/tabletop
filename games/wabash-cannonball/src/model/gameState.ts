import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameResult,
    GameState,
    HydratableGameState,
    HydratedRoundManager,
    HydratedTurnManager,
    PassableBidding,
    PrngState,
    RoundManager,
    SimpleAuction,
    assertExists,
    type RandomState
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { DETROIT, PITTSBURGH, WHEELING } from '../components/map.js'
import { RailroadId } from '../components/railroads.js'
import {
    DECISION_STEPS_TO_END,
    Decision,
    INDUSTRIAL_CITY_TRACKS,
    type IndustrialCity
} from '../components/rules.js'
import { HydratedWabashPlayerState, WabashPlayerState } from './playerState.js'
import { developmentCubesLeft } from './development.js'
import { findRailroad } from './network.js'
import { RailroadState } from './railroadState.js'

export enum ShareAuctionKind {
    Initial = 'Initial',
    Capitalization = 'Capitalization',
    Wabash = 'Wabash'
}

export type ShareAuction = Type.Static<typeof ShareAuction>
export const ShareAuction = Type.Object({
    kind: Type.Enum(ShareAuctionKind),
    railroadId: Type.Enum(RailroadId),
    bidding: SimpleAuction
})

export type ExpansionInProgress = Type.Static<typeof ExpansionInProgress>
export const ExpansionInProgress = Type.Object({
    railroadId: Type.Enum(RailroadId),
    built: Type.Array(Type.String())
})

function decisionMarker(decision: Decision) {
    return Type.Integer({ minimum: 0, maximum: DECISION_STEPS_TO_END[decision] })
}

function industryMarker(city: IndustrialCity) {
    return Type.Integer({ minimum: 0, maximum: INDUSTRIAL_CITY_TRACKS[city].length - 1 })
}

export type DecisionMarkers = Type.Static<typeof DecisionMarkers>
export const DecisionMarkers = Type.Object({
    [Decision.Capitalization]: decisionMarker(Decision.Capitalization),
    [Decision.Development]: decisionMarker(Decision.Development),
    [Decision.Expansion]: decisionMarker(Decision.Expansion)
})

export type IndustryMarkers = Type.Static<typeof IndustryMarkers>
export const IndustryMarkers = Type.Object({
    [DETROIT]: industryMarker(DETROIT),
    [WHEELING]: industryMarker(WHEELING),
    [PITTSBURGH]: industryMarker(PITTSBURGH)
})

export type WabashGameState = Type.Static<typeof WabashGameState>
export const WabashGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(WabashPlayerState),
            machineState: Type.Enum(MachineState),
            railroads: Type.Array(RailroadState),
            decisions: DecisionMarkers,
            industry: IndustryMarkers,
            developed: Type.Array(Type.String()),
            shareAuction: Type.Optional(ShareAuction),
            expansion: Type.Optional(ExpansionInProgress),
            chicagoDividendRailroadId: Type.Optional(Type.Enum(RailroadId)),
            // The dividend cycles: each runs from a Decision turn to the General Dividends that
            // end it; the first starts with the first Decision turn.
            cycles: RoundManager
        })
    ])
)

export const WabashGameStateValidator = Compile(WabashGameState)

export class HydratedWabashGameState
    extends HydratableGameState<typeof WabashGameState, HydratedWabashPlayerState>
    implements WabashGameState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare protectedPrng?: RandomState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedWabashPlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare railroads: RailroadState[]
    declare decisions: DecisionMarkers
    declare industry: IndustryMarkers
    declare developed: string[]
    declare shareAuction?: ShareAuction
    declare expansion?: ExpansionInProgress
    declare chicagoDividendRailroadId?: RailroadId
    declare cycles: HydratedRoundManager

    constructor(data: WabashGameState) {
        super(data, WabashGameStateValidator)
        this.players = data.players.map((player) => new HydratedWabashPlayerState(player))
        this.cycles = new HydratedRoundManager(data.cycles)
    }

    // The seats in turn order, as the turn manager holds it.
    get seatOrder(): string[] {
        return this.turnManager.turnOrder
    }

    railroad(id: RailroadId): RailroadState {
        return findRailroad(this, id)
    }

    isOpen(id: RailroadId): boolean {
        return this.railroad(id).track.length > 0
    }

    developmentCubesLeft(): number {
        return developmentCubesLeft(this)
    }

    bidding(): PassableBidding {
        const auction = this.shareAuction
        assertExists(auction, 'No share auction in progress')
        return new PassableBidding(auction.bidding)
    }

    turnPlayerId(): string {
        const turn = this.turnManager.currentTurn()
        assertExists(turn, 'No turn is in progress')
        return turn.playerId
    }

    isTurnPlayer(playerId: string): boolean {
        return (
            this.machineState === MachineState.ChoosingDecision &&
            this.turnManager.currentTurn()?.playerId === playerId
        )
    }

    // End of the game: the most cash wins, and every player tied on it shares the win.
    richestPlayerIds(): string[] {
        const most = Math.max(...this.players.map((player) => player.cash))
        return this.players
            .filter((player) => player.cash === most)
            .map((player) => player.playerId)
    }

    isExpanding(playerId: string): boolean {
        return (
            this.machineState === MachineState.Expanding &&
            this.turnManager.currentTurn()?.playerId === playerId
        )
    }
}
