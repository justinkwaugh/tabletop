import {
    GameResult,
    GameState,
    HydratableGameState,
    HydratedTurnManager,
    PrngState
} from '@tabletop/common'
import { PrairiePlayerState, HydratedPrairiePlayerState } from './playerState.js'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { MachineState } from '../definition/states.js'

export const CURRENT_PRAIRIE_REVISION = 1

export type PrairieGameState = Type.Static<typeof PrairieGameState>
export const PrairieGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(PrairiePlayerState),
            machineState: Type.Enum(MachineState),
            prairieRevision: Type.Number()
        })
    ])
)

export const PrairieGameStateValidator = Compile(PrairieGameState)

export class HydratedPrairieGameState
    extends HydratableGameState<typeof PrairieGameState, HydratedPrairiePlayerState>
    implements PrairieGameState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedPrairiePlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare prairieRevision: number
    declare result?: GameResult
    declare winningPlayerIds: string[]

    constructor(data: PrairieGameState) {
        super(data, PrairieGameStateValidator)

        this.players = data.players.map((player) => new HydratedPrairiePlayerState(player))
    }
}
