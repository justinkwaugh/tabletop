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
import { isExpanded, type HydratedPaxGameState } from '../model/gameState.js'
import type { HydratedPaxPlayerState } from '../model/playerState.js'
import { Empire } from '../components/empires.js'
import { SpecialAction } from '../components/modes.js'
import { Region, connectionBetween } from '../components/regions.js'
import { rulesOf } from '../definition/gameConfig.js'
import { spendBadal } from '../model/badal.js'
import {
    BAGGAGE_COST,
    type Target,
    TargetKind,
    baggageDue,
    battleGroup,
    defensesOf,
    fightersIn,
    hasFavor,
    hasIntel,
    isUnscathed,
    mayBoost,
    needsBaggage,
    strike,
    strikesBack,
    targetProblem,
    tribeLosses,
    type Battle
} from '../model/campaign.js'
import { CampaignPlan, HeldUp } from '../model/held.js'
import { spendSpecial, specialProblem } from '../model/limits.js'
import { paymentsOf } from '../model/market.js'
import { costProblem } from '../model/specials.js'
import { TaskKind } from '../model/tasks.js'
import { applyUnlessHeld } from './holding.js'
import { EffectsMetadata, PlayerAction, affairsOf, assertNoProblem } from './shared.js'

export type CampaignMetadata = Type.Static<typeof CampaignMetadata>
export const CampaignMetadata = Type.Object({
    empire: Type.Enum(Empire),
    baggage: Type.Integer(),
    // The attackers that fell, with Khyber Knives, where that does not follow from the armies they
    // eliminated.
    fallen: Type.Optional(Type.Object({ armies: Type.Integer(), tribes: Type.Integer() })),
    effects: EffectsMetadata.properties.effects
})

export type Campaign = Type.Static<typeof Campaign>
export const Campaign = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        CampaignPlan,
        HeldUp,
        Type.Object({ metadata: Type.Optional(CampaignMetadata) })
    ])
)

const CampaignValidator = Compile(Campaign)

export function isCampaign(action?: GameAction): action is Campaign {
    return action?.type === ActionType.Campaign
}

type Assault = {
    place: Region
    player: HydratedPaxPlayerState
    defender: Empire
    targets: readonly Target[]
    hits: number
}

// Rule E12: a battle group may march to one neighboring region and then attack one empire there.
export class HydratedCampaign extends HydratableAction<typeof Campaign> implements Campaign {
    declare type: ActionType.Campaign
    declare playerId: string
    declare cardId: number
    declare wazir?: Region
    declare badal?: number
    declare from?: Region
    declare to?: Region
    declare armies?: number
    declare tribes?: number
    declare tribesLost?: number
    declare payeeId?: number
    declare boosted?: true
    declare defender?: Empire
    declare targets?: Target[]
    declare heldUp?: true
    declare metadata?: CampaignMetadata

    constructor(data: Campaign) {
        super(data, CampaignValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        applyUnlessHeld(this, state, context)
    }

    carryOut(state: HydratedPaxGameState, context?: MachineContext) {
        assertNoProblem(
            specialProblem(state, this.playerId, this.cardId, SpecialAction.Campaign, this.wazir)
        )
        const player = state.getPlayerState(this.playerId)
        const empire = player.empire()
        const { favors } = rulesOf(context?.gameConfig)
        const affairs = affairsOf(state, context)
        const boosted = this.boosted === true
        const rank = spendBadal(state, this.playerId, this.cardId, this.badal)
        let baggage = 0
        if (this.from !== undefined && this.to !== undefined) {
            assertExists(
                connectionBetween(this.from, this.to),
                'Armies march to a neighboring region'
            )
            const { from, to, armies = 0, tribes = 0 } = this
            assert(armies + tribes > 0, 'Say how many armies march')
            assert(state.armies(from, empire) >= armies, 'There are not that many armies there')
            assert(
                fightersIn(state, player, from) >= tribes,
                'There are not that many tribes there that fight'
            )
            if (needsBaggage(state, empire, from, to)) {
                const cheap = hasFavor(state, this.playerId, Empire.Afghan, favors)
                baggage = cheap ? 1 : BAGGAGE_COST
                assertNoProblem(costProblem(state, this.playerId, baggage))
                const due = baggageDue(state, cheap)
                affairs.payMarket(player, paymentsOf(due, this.payeeId))
            }
            state.addArmies(from, empire, -armies)
            state.addArmies(to, empire, armies)
            state.addTribes(from, this.playerId, -tribes)
            state.addTribes(to, this.playerId, tribes)
        } else {
            assert(this.to === undefined, 'Say where the armies march from')
        }
        // The rank is raised for the attack, so its rupee is due only after the march (B7, E12.1).
        if (boosted) {
            assert(
                mayBoost(state, player, this.cardId, favors, this.badal),
                'You cannot raise the rank of that card'
            )
            player.rupees -= 1
        }
        const targets = this.targets ?? []
        const place = this.to ?? this.from
        let fallen = { armies: 0, tribes: 0 }
        if (targets.length > 0) {
            assertExists(place, 'Say where the armies attack')
            assertExists(this.defender, 'Say whom the armies attack')
            const hits = rank + (boosted ? 1 : 0)
            const { defender } = this
            fallen = this.attack(state, { place, player, defender, targets, hits })
            if (isExpanded(state)) {
                state.turn.eliminated = (state.turn.eliminated ?? 0) + targets.length
            }
            affairs.harm(
                ...targets.flatMap((target) =>
                    target.kind === TargetKind.Tribe ? [target.playerId] : []
                )
            )
        }
        spendSpecial(state, this.cardId, SpecialAction.Campaign, this.wazir)
        this.metadata = {
            empire,
            baggage,
            ...(isExpanded(state) ? { fallen } : {}),
            effects: affairs.settle()
        }
    }

    private attack(state: HydratedPaxGameState, assault: Assault) {
        const { place, player, defender, targets, hits } = assault
        const empire = player.empire()
        assert(defender !== empire, 'You cannot attack your own empire')
        let battle: Battle = {
            attackers: battleGroup(state, player, { from: place }),
            hits,
            defenses: defensesOf(state, place, defender),
            intel: hasIntel(state, this.playerId, place),
            unscathed: isUnscathed(player, hits)
        }
        const settled = Object.keys(battle.defenses.tribes)
        let losses = 0
        for (const target of targets) {
            assertNoProblem(targetProblem(battle, target))
            if (strikesBack(battle, target)) losses += 1
            battle = strike(battle, target)
            switch (target.kind) {
                case TargetKind.Army:
                    state.addArmies(place, defender, -1)
                    break
                case TargetKind.Tribe:
                    state.addTribes(place, target.playerId, -1)
                    break
                case TargetKind.Road:
                    state.addRoads(target.connection, defender, -1)
            }
        }
        const fallen = this.casualties(state, { place, player, losses })
        state.addArmies(place, empire, -fallen.armies)
        state.addTribes(place, player.playerId, -fallen.tribes)
        const overthrown = settled.filter((playerId) => state.tribes(place, playerId) === 0)
        state.tasks.push(
            ...overthrown.map((playerId) => ({
                kind: TaskKind.Overthrow as const,
                playerId,
                region: place
            }))
        )
        return fallen
    }

    // Rule E12.1.5: any of the battle group can fall.
    private casualties(
        state: HydratedPaxGameState,
        { place, player, losses }: { place: Region; player: HydratedPaxPlayerState; losses: number }
    ) {
        const { least, most } = tribeLosses(state, player, place, losses)
        const tribes = this.tribesLost ?? least
        assert(tribes >= least && tribes <= most, 'That many tribes cannot fall')
        return { armies: losses - tribes, tribes }
    }
}
