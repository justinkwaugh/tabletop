import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameResult,
    GameState,
    HydratableGameState,
    HydratedTurnManager,
    PrngState,
    assertExists,
    type RandomState
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import type { RailroadId } from '../maps/types.js'
import { ShareAuction } from './auction.js'
import { CardCounts } from './cards.js'
import { DrawDeck, HydratedDrawDeck } from './drawDeck.js'
import { HydratedPrairiePlayerState, PrairiePlayerState } from './playerState.js'
import { BuiltLink, BuiltWesternBuild, RailroadState } from './railroadState.js'
import { CardInPlay, Delegation, FreeBuildDue, Growth } from './turn.js'

export const CURRENT_PRAIRIE_REVISION = 1

export type PrairieGameState = Type.Static<typeof PrairieGameState>
export const PrairieGameState = Type.Object({
    ...Type.Omit(GameState, ['players', 'machineState']).properties,
    players: Type.Array(PrairiePlayerState),
    machineState: Type.Enum(MachineState),
    // The rules revision the game was created under; a game keeps its revision's rules.
    prairieRevision: Type.Number(),
    railroads: Type.Array(RailroadState),
    track: Type.Array(BuiltLink),
    westernBuilds: Type.Array(BuiltWesternBuild),
    grown: Type.Array(Type.String()),
    drawDeck: DrawDeck,
    used: CardCounts,
    dividendsPlayed: Type.Number(),
    cardInPlay: Type.Optional(CardInPlay),
    growth: Type.Optional(Growth),
    auction: Type.Optional(ShareAuction),
    freeBuild: Type.Optional(FreeBuildDue),
    delegation: Type.Optional(Delegation)
})

export const PrairieGameStateValidator = Compile(PrairieGameState)

export class HydratedPrairieGameState
    extends HydratableGameState<typeof PrairieGameState, HydratedPrairiePlayerState>
    implements PrairieGameState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare protectedPrng?: RandomState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedPrairiePlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare prairieRevision: number
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare railroads: RailroadState[]
    declare track: BuiltLink[]
    declare westernBuilds: BuiltWesternBuild[]
    declare grown: string[]
    declare drawDeck: HydratedDrawDeck
    declare used: CardCounts
    declare dividendsPlayed: number
    declare cardInPlay?: CardInPlay
    declare growth?: Growth
    declare auction?: ShareAuction
    declare freeBuild?: FreeBuildDue
    declare delegation?: Delegation

    constructor(data: PrairieGameState) {
        super(data, PrairieGameStateValidator)
        this.players = data.players.map((player) => new HydratedPrairiePlayerState(player))
        this.drawDeck = new HydratedDrawDeck(data.drawDeck)
    }

    railroad(railroadId: RailroadId): RailroadState {
        const railroad = this.railroads.find((candidate) => candidate.id === railroadId)
        assertExists(railroad, `Unknown railroad ${railroadId}`)
        return railroad
    }

    turnPlayerId(): string {
        const playerId = this.turnManager.currentTurn()?.playerId
        assertExists(playerId, 'No turn in progress')
        return playerId
    }
}
