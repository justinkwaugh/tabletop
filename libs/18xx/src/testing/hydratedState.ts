import * as Type from 'typebox'
import { CompanyTranche, OwnershipLimitExemption } from '../company/companyState.js'
import { FinanceFields } from '../finance/finance.js'
import {
    RailwayFields,
    RailwayMachineStates,
    composeEighteenXXState,
    defineEighteenXXState,
    type ComposedStateSchema,
    type HydratedEighteenXXState
} from '../game/eighteenXXState.js'
import { minimalRailwayMap, minimalTileSet } from './minimalMap.js'
import { minimalTrainRules } from './minimalRules.js'
import { TestMarket } from './minimalState.js'

const MinimalRailwayFields = {
    ...RailwayFields,
    ...FinanceFields,
    tranches: Type.Optional(Type.Array(CompanyTranche)),
    ownershipLimitExemptions: Type.Optional(Type.Array(OwnershipLimitExemption))
}
type MinimalRailwaySchema = ComposedStateSchema<
    typeof MinimalRailwayFields,
    (typeof RailwayMachineStates)[number]
>
const MinimalRailway = defineEighteenXXState(
    composeEighteenXXState(MinimalRailwayFields, RailwayMachineStates),
    []
)

/**
 * A railway state without the identity, randomness and history fields every game state has, in
 * any of the railway's machine states.
 */
export type MinimalRailwayData = Omit<
    Type.Static<MinimalRailwaySchema>,
    | 'id'
    | 'gameId'
    | 'actionCount'
    | 'actionChecksum'
    | 'prng'
    | 'winningPlayerIds'
    | 'machineState'
> & { machineState: string }

/** The state as the engine hands it to Actions and state handlers, checked only against its schema. */
export function hydratedRailwayState(
    data: MinimalRailwayData
): HydratedEighteenXXState<MinimalRailwaySchema> {
    return MinimalRailway.hydrate(
        {
            id: 'state',
            gameId: 'game',
            actionCount: 0,
            actionChecksum: 0,
            prng: { seed: 1, invocations: 0 },
            winningPlayerIds: [],
            ...data
        },
        {
            map: minimalRailwayMap,
            tileSet: minimalTileSet,
            depot: minimalTrainRules.depot,
            market: TestMarket
        }
    )
}
