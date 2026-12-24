import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    assert,
    assertExists,
    type MachineContext
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { Empire } from '../components/empires.js'
import { cardDefinition } from '../components/cards.js'
import { SpecialAction } from '../components/modes.js'
import { Region, connectionBetween } from '../components/regions.js'
import { rulesOf } from '../definition/gameConfig.js'
import {
    BAGGAGE_COST,
    Target,
    TargetKind,
    baggageDue,
    battleGroup,
    defensesOf,
    hasFavor,
    hasIntel,
    mayBoost,
    needsBaggage,
    strike,
    targetProblem,
    type Battle
} from '../model/campaign.js'
import { spendSpecial, specialProblem } from '../model/limits.js'
import { paymentsOf } from '../model/market.js'
import { costProblem } from '../model/specials.js'
import { TaskKind } from '../model/tasks.js'
import { EffectsMetadata, PlayerAction, affairsOf, assertNoProblem } from './shared.js'

export type CampaignMetadata = Type.Static<typeof CampaignMetadata>
export const CampaignMetadata = Type.Object({
    empire: Type.Enum(Empire),
    baggage: Type.Integer(),
    effects: EffectsMetadata.properties.effects
})

export type Campaign = Type.Static<typeof Campaign>
export const Campaign = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Campaign),
            playerId: Type.String(),
            cardId: Type.Integer(),
            // Where the battle group is; a campaign that neither marches nor attacks has none.
            from: Type.Optional(Type.Enum(Region)),
            to: Type.Optional(Type.Enum(Region)),
            armies: Type.Optional(Type.Integer({ minimum: 1 })),
            // The market card that takes the last rupee for baggage, where there is a choice.
            payeeId: Type.Optional(Type.Integer()),
            boosted: Type.Optional(Type.Literal(true)),
            defender: Type.Optional(Type.Enum(Empire)),
            // The units eliminated, in order.
            targets: Type.Optional(Type.Array(Target)),
            metadata: Type.Optional(CampaignMetadata)
        })
    ])
)

const CampaignValidator = Compile(Campaign)

export function isCampaign(action?: GameAction): action is Campaign {
    return action?.type === ActionType.Campaign
}

type Assault = {
    place: Region
    empire: Empire
    defender: Empire
    targets: readonly Target[]
    boosted: boolean
}

// Rule E12: a battle group may march to one neighboring region and then attack one empire there.
export class HydratedCampaign extends HydratableAction<typeof Campaign> implements Campaign {
    declare type: ActionType.Campaign
    declare playerId: string
    declare cardId: number
    declare from?: Region
    declare to?: Region
    declare armies?: number
    declare payeeId?: number
    declare boosted?: true
    declare defender?: Empire
    declare targets?: Target[]
    declare metadata?: CampaignMetadata

    constructor(data: Campaign) {
        super(data, CampaignValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(specialProblem(state, this.playerId, this.cardId, SpecialAction.Campaign))
        const player = state.getPlayerState(this.playerId)
        const empire = player.empire()
        const { favors } = rulesOf(context?.gameConfig)
        const affairs = affairsOf(state, context)
        const boosted = this.boosted === true
        let baggage = 0
        if (this.from !== undefined && this.to !== undefined) {
            assertExists(
                connectionBetween(this.from, this.to),
                'Armies march to a neighboring region'
            )
            assertExists(this.armies, 'Say how many armies march')
            assert(
                state.armies(this.from, empire) >= this.armies,
                'There are not that many armies there'
            )
            if (needsBaggage(state, empire, this.from, this.to)) {
                const cheap = hasFavor(state, this.playerId, Empire.Afghan, favors)
                baggage = cheap ? 1 : BAGGAGE_COST
                assertNoProblem(costProblem(state, this.playerId, baggage))
                const due = baggageDue(state, cheap)
                affairs.payMarket(player, paymentsOf(due, this.payeeId))
            }
            state.addArmies(this.from, empire, -this.armies)
            state.addArmies(this.to, empire, this.armies)
        } else {
            assert(this.to === undefined, 'Say where the armies march from')
        }
        // The rank is raised for the attack, so its rupee is due only after the march (B7, E12.1).
        if (boosted) {
            assert(
                mayBoost(state, player, this.cardId, favors),
                'You cannot raise the rank of that card'
            )
            player.rupees -= 1
        }
        const targets = this.targets ?? []
        const place = this.to ?? this.from
        if (targets.length > 0) {
            assertExists(place, 'Say where the armies attack')
            assertExists(this.defender, 'Say whom the armies attack')
            this.attack(state, { place, empire, defender: this.defender, targets, boosted })
        }
        spendSpecial(state, this.cardId, SpecialAction.Campaign)
        this.metadata = { empire, baggage, effects: affairs.settle() }
    }

    private attack(state: HydratedPaxGameState, assault: Assault) {
        const { place, empire, defender, targets, boosted } = assault
        assert(defender !== empire, 'You cannot attack your own empire')
        let battle: Battle = {
            attackers: battleGroup(state, empire, { from: place }),
            hits: cardDefinition(this.cardId).rank + (boosted ? 1 : 0),
            defenses: defensesOf(state, place, defender),
            intel: hasIntel(state, this.playerId, place)
        }
        const settled = Object.keys(battle.defenses.tribes)
        for (const target of targets) {
            assertNoProblem(targetProblem(battle, target))
            battle = strike(battle, target)
            switch (target.kind) {
                case TargetKind.Army:
                    state.addArmies(place, defender, -1)
                    state.addArmies(place, empire, -1)
                    break
                case TargetKind.Tribe:
                    state.addTribes(place, target.playerId, -1)
                    break
                case TargetKind.Road:
                    state.addRoads(target.connection, defender, -1)
            }
        }
        const overthrown = settled.filter((playerId) => state.tribes(place, playerId) === 0)
        state.tasks.push(
            ...overthrown.map((playerId) => ({
                kind: TaskKind.Overthrow as const,
                playerId,
                region: place
            }))
        )
    }
}
