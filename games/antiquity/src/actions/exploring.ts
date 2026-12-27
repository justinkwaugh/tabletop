import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedAntiquityGameState } from '../model/gameState.js'
import { Good, isFood } from '../components/goods.js'
import { exploreProblem } from '../model/exploring.js'
import { HexId } from '../model/hexes.js'
import { PlayerAction, actingPlayer, assertNoProblem } from './shared.js'

export type Discovery = Type.Static<typeof Discovery>
export const Discovery = Type.Object({ good: Type.Enum(Good), famine: Type.Integer() })

export type Explore = Type.Static<typeof Explore>
export const Explore = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Explore),
            hex: HexId,
            metadata: Type.Optional(Discovery)
        })
    ])
)

const ExploreValidator = Compile(Explore)

export function isExplore(action?: GameAction): action is Explore {
    return action?.type === ActionType.Explore
}

export class HydratedExplore extends HydratableAction<typeof Explore> implements Explore {
    declare type: ActionType.Explore
    declare playerId: string
    declare hex: HexId
    declare metadata?: Discovery

    constructor(data: Explore) {
        super(data, ExploreValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.Exploring)
        assertNoProblem(exploreProblem(state, player, this.hex))
        const good = state.buried.find(({ hex }) => hex === this.hex)?.good
        assert(good !== undefined, 'There is something to discover')
        state.countryside.cover([this.hex])
        state.discovered.push(good)
        player.estate.goods[good] += 1
        if (isFood(good)) state.famine += 1
        state.setIdle(this.playerId)
        this.metadata = { good, famine: state.famine }
        this.revealsInfo = true
    }
}

export type SkipExploring = Type.Static<typeof SkipExploring>
export const SkipExploring = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.SkipExploring)
        })
    ])
)

const SkipExploringValidator = Compile(SkipExploring)

export function isSkipExploring(action?: GameAction): action is SkipExploring {
    return action?.type === ActionType.SkipExploring
}

export class HydratedSkipExploring
    extends HydratableAction<typeof SkipExploring>
    implements SkipExploring
{
    declare type: ActionType.SkipExploring
    declare playerId: string

    constructor(data: SkipExploring) {
        super(data, SkipExploringValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        actingPlayer(state, this.playerId, MachineState.Exploring)
        state.setIdle(this.playerId)
    }
}
