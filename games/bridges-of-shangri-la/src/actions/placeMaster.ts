import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { HydratedBridgesGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { SCHOLARS_PER_DISCIPLINE } from '../definition/discipline.js'
import { Placement } from '../components/gameBoard.js'

const FEW_PLAYERS_LIMITS = { perPlayer: 1, perVillage: 2 }
const FOUR_PLAYERS_LIMITS = { perPlayer: 2, perVillage: 3 }

export type PlaceMaster = Type.Static<typeof PlaceMaster>
export const PlaceMaster = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.PlaceMaster),
            playerId: Type.String(),
            placement: Placement
        })
    ])
)

export const PlaceMasterValidator = Compile(PlaceMaster)

export function isPlaceMaster(action?: GameAction): action is PlaceMaster {
    return action?.type === ActionType.PlaceMaster
}

export class HydratedPlaceMaster
    extends HydratableAction<typeof PlaceMaster>
    implements PlaceMaster
{
    declare type: ActionType.PlaceMaster
    declare playerId: string
    declare placement: Placement

    constructor(data: PlaceMaster) {
        super(data, PlaceMasterValidator)
    }

    apply(state: HydratedBridgesGameState) {
        const playerState = state.getPlayerState(this.playerId)
        const { valid, reason } = HydratedPlaceMaster.isValidPlacement(
            state,
            this.playerId,
            this.placement
        )

        if (!valid) {
            throw Error(reason)
        }

        const village = state.board.villages[this.placement.village]
        village.addMaster(this.placement.masterType, this.playerId)
        playerState.removePiece(this.placement.masterType)
        state.score()
    }

    static isValidPlacement(
        state: HydratedBridgesGameState,
        playerId: string,
        placement: Placement
    ): { valid: boolean; reason: string } {
        const playerState = state.getPlayerState(playerId)
        if (!playerState.hasPiece(placement.masterType)) {
            return { valid: false, reason: `Player ${playerId} has no master to place` }
        }

        if (
            state.isDeploying(playerId) &&
            playerState.pieces[placement.masterType] < SCHOLARS_PER_DISCIPLINE
        ) {
            return {
                valid: false,
                reason: `Player ${playerId} must place one of every master to start`
            }
        }

        const board = state.board
        if (!board.hasVillage(placement.village)) {
            return { valid: false, reason: `Invalid Village ${placement.village}` }
        }

        const selectedVillage = board.villages[placement.village]
        if (selectedVillage.isAtPeace()) {
            return { valid: false, reason: `Village ${selectedVillage} is at peace` }
        }

        if (selectedVillage.hasMaster(placement.masterType)) {
            return {
                valid: false,
                reason: `Village ${selectedVillage} already has a ${placement.masterType}`
            }
        }

        const limits = state.players.length <= 3 ? FEW_PLAYERS_LIMITS : FOUR_PLAYERS_LIMITS
        if (
            state.isDeploying(playerId) &&
            (selectedVillage.numberOfMastersForPlayer(playerId) >= limits.perPlayer ||
                selectedVillage.numberOfMasters() >= limits.perVillage)
        ) {
            return {
                valid: false,
                reason: `Player ${playerId} has already placed enough masters in this village, or the village is too full`
            }
        }

        if (
            !state.isDeploying(playerId) &&
            selectedVillage.numberOfMastersForPlayer(playerId) === 0
        ) {
            return {
                valid: false,
                reason: `Player ${playerId} has no existing masters in this village`
            }
        }

        return { valid: true, reason: '' }
    }
}
