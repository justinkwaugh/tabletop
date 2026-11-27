import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameResult,
    GameState,
    HydratableGameState,
    HydratedTurnManager,
    PrngState,
    type RandomState
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { HydratedWabashPlayerState, WabashPlayerState } from './playerState.js'

export type WabashGameState = Type.Static<typeof WabashGameState>
export const WabashGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(WabashPlayerState),
            machineState: Type.Enum(MachineState)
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

    constructor(data: WabashGameState) {
        super(data, WabashGameStateValidator)
        this.players = data.players.map((player) => new HydratedWabashPlayerState(player))
    }
}
