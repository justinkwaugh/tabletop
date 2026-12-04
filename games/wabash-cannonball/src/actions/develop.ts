import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HexKind, mapHex } from '../components/map.js'
import { Decision, industrialCityAt, industrialIncome } from '../components/rules.js'
import { ActionType } from '../definition/actions.js'
import { canTakeDecision, takeDecision } from '../model/decisions.js'
import { DevelopmentEffect, developmentEffects, developmentRefusal } from '../model/development.js'
import type { HydratedWabashGameState } from '../model/gameState.js'

export type IndustryStep = Type.Static<typeof IndustryStep>
export const IndustryStep = Type.Object({
    from: Type.Integer(),
    to: Type.Integer()
})

export type DevelopMetadata = Type.Static<typeof DevelopMetadata>
export const DevelopMetadata = Type.Object({
    marker: Type.Integer(),
    developmentCube: Type.Boolean(),
    industryStep: Type.Optional(IndustryStep),
    effects: Type.Array(DevelopmentEffect)
})

export type Develop = Type.Static<typeof Develop>
export const Develop = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Develop),
            playerId: Type.String(),
            metadata: Type.Optional(DevelopMetadata),
            hexId: Type.Optional(Type.String())
        })
    ])
)

export const DevelopValidator = Compile(Develop)

export function isDevelop(action?: GameAction): action is Develop {
    return action?.type === ActionType.Develop
}

export class HydratedDevelop extends HydratableAction<typeof Develop> implements Develop {
    declare type: ActionType.Develop
    declare playerId: string
    declare metadata?: DevelopMetadata
    declare hexId?: string

    constructor(data: Develop) {
        super(data, DevelopValidator)
    }

    // Development: a cube on a timber, mine or city, or a step on an industrial city's track.
    apply(state: HydratedWabashGameState, _context?: MachineContext) {
        const marker = takeDecision(state, this.playerId, Decision.Development)
        if (this.hexId === undefined) {
            this.metadata = { marker, developmentCube: false, effects: [] }
            return
        }
        const refusal = developmentRefusal(state, this.hexId)
        if (refusal !== undefined) throw new Error(refusal)
        const effects = developmentEffects(state, this.hexId)
        for (const effect of effects) {
            state.railroad(effect.railroadId).treasury += effect.treasury
        }
        if (mapHex(this.hexId).kind === HexKind.IndustrialCity) {
            this.metadata = {
                marker,
                developmentCube: false,
                industryStep: this.stepIndustry(state, this.hexId),
                effects
            }
            return
        }
        state.developed.push(this.hexId)
        this.metadata = { marker, developmentCube: true, effects }
    }

    private stepIndustry(state: HydratedWabashGameState, hexId: string): IndustryStep {
        const city = industrialCityAt(hexId)
        const from = industrialIncome(city, state.industry[city])
        state.industry[city] += 1
        return { from, to: industrialIncome(city, state.industry[city]) }
    }

    static canDevelop(state: HydratedWabashGameState, playerId: string): boolean {
        return canTakeDecision(state, playerId, Decision.Development)
    }
}
