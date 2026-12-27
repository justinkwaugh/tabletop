import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    Visibility,
    assert,
    assertExists,
    remove,
    type MachineContext
} from '@tabletop/common'
import { Empire } from '../components/empires.js'
import { loyaltySide } from '../components/setup.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { PlayerAction } from './shared.js'

export type ChooseLoyalty = Type.Static<typeof ChooseLoyalty>
export const ChooseLoyalty = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.ChooseLoyalty),
            playerId: Type.String(),
            // One of the two on the player's Loyalty card.
            empire: Visibility.protect(Type.Enum(Empire), {
                policy: Visibility.Policy.Actor
            })
        })
    ])
)

const ChooseLoyaltyValidator = Compile(ChooseLoyalty)

export function isChooseLoyalty(action?: GameAction): action is ChooseLoyalty {
    return action?.type === ActionType.ChooseLoyalty
}

export class HydratedChooseLoyalty
    extends HydratableAction<typeof ChooseLoyalty>
    implements ChooseLoyalty
{
    declare type: ActionType.ChooseLoyalty
    declare playerId: string
    declare empire: Empire

    constructor(data: ChooseLoyalty) {
        super(data, ChooseLoyaltyValidator)
    }

    apply(state: HydratedPaxGameState, _context?: MachineContext) {
        assert(
            state.machineState === MachineState.ChoosingLoyalty,
            'Loyalties have already been declared'
        )
        assert(state.activePlayerIds.includes(this.playerId), 'You have already chosen')
        const player = state.getPlayerState(this.playerId)
        assertExists(player.dealt, 'You were dealt a Loyalty card')
        player.chosenEmpire = loyaltySide(player.dealt, this.empire).empire
        remove(state.activePlayerIds, this.playerId)
    }
}

export type DeclareLoyaltiesMetadata = Type.Static<typeof DeclareLoyaltiesMetadata>
export const DeclareLoyaltiesMetadata = Type.Object({
    declared: Type.Array(
        Type.Object({
            playerId: Type.String(),
            empire: Type.Enum(Empire)
        })
    )
})

export type DeclareLoyalties = Type.Static<typeof DeclareLoyalties>
export const DeclareLoyalties = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.DeclareLoyalties),
            metadata: Type.Optional(DeclareLoyaltiesMetadata)
        })
    ])
)

const DeclareLoyaltiesValidator = Compile(DeclareLoyalties)

export function isDeclareLoyalties(action?: GameAction): action is DeclareLoyalties {
    return action?.type === ActionType.DeclareLoyalties
}

// Rule C6: the choices are turned up together, and the numbers beside them set the turn order.
export class HydratedDeclareLoyalties
    extends HydratableAction<typeof DeclareLoyalties>
    implements DeclareLoyalties
{
    declare type: ActionType.DeclareLoyalties
    declare metadata?: DeclareLoyaltiesMetadata

    constructor(data: DeclareLoyalties) {
        super(data, DeclareLoyaltiesValidator)
    }

    apply(state: HydratedPaxGameState, _context?: MachineContext) {
        const seated = state.players
            .map((player) => {
                assertExists(player.dealt, 'Every player was dealt a Loyalty card')
                assertExists(player.chosenEmpire, 'Every player has chosen a loyalty')
                const { empire, seat } = loyaltySide(player.dealt, player.chosenEmpire)
                player.loyalty = empire
                player.loyaltyCard = player.dealt
                player.dealt = undefined
                player.chosenEmpire = undefined
                return { playerId: player.playerId, empire, seat }
            })
            .toSorted((a, b) => a.seat - b.seat)
        state.turnManager.turnOrder = seated.map(({ playerId }) => playerId)
        state.turnManager.startTurn(seated[0].playerId, state.actionCount)
        this.metadata = { declared: seated.map(({ playerId, empire }) => ({ playerId, empire })) }
        this.revealsInfo = true
    }
}
