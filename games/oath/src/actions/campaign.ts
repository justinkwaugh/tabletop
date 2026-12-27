import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import { HydratedOathGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { PlayerStatus } from '../model/oathEnums.js'
import {
    CampaignTarget,
    type CampaignKillPath,
    type CampaignState,
    CampaignTargetKind,
    LossSource,
    type WarbandGroup
} from '../model/campaign.js'
import type { CampaignDeclaration } from '../model/pendingCampaign.js'
import { ConsentRequestKind } from '../model/consent.js'
import { BattlePlanUse, BattlePlanUses } from '../model/battlePlanUse.js'
import { turnOrderFrom } from '../util/questions.js'
import {
    applyDiceDelta,
    collectAttackingForce,
    collectDefensePool,
    declaredParties,
    defendersOpenTo,
    poolsAfterTargets,
    reasonCannotChooseDefender,
    reasonCannotDeclareTargets,
    scopeOf,
    sitesAddingDefenseDice,
    suspendedImperialsFor,
    type CampaignParties,
    type DicePools
} from '../util/campaign.js'
import { attackDiceFromSites } from '../util/sitePowers.js'
import { isImperialPlayer } from '../util/rule.js'
import {
    freeActionOutOfTurnOfferedTo,
    holdTurnForFreeActionOutOfTurn,
    holdTurnForSneakAttack,
    sneakAttackOfferedTo
} from '../util/sneakAttack.js'
import { reasonPersistentForbidsCampaign } from '../util/persistent.js'
import { forceTotal } from '../util/force.js'
import { BattlePlanSide } from '../data/cardPowers.js'
import {
    applyBattlePlans,
    banditBattlePlans,
    BANDITS_PLAN_USER,
    resolveBattlePlans,
    usableBattlePlans,
    defendingPlayerIds,
    plansTargetSiteRelics
} from '../util/battlePlans.js'
import {
    campaignStepRevealsInfo,
    reasonLossOrderOutsideForce,
    rollCampaign
} from '../util/campaignRoll.js'
import {
    attackingSiteOf,
    forceSitesOf,
    sitesWithTargets,
    targetedSiteIds
} from '../util/campaignSite.js'
import { pawnSiteId } from '../util/pawn.js'
import { flipSecretFacedown, reasonSitesForbidTargets } from '../util/siteTravel.js'
import { secretPayment } from '../util/actionPayment.js'
import { isAtLeastOathRevision, OathRevision } from '../util/revision.js'
import {
    campaignAsIfSiteNow,
    clearFreeCampaign,
    freeCampaignNowGrantedBy,
    recordsFreeActionGrants
} from '../util/freeActions.js'
import { BurnedFavorRecord } from '../model/burnedFavor.js'
import { applyRecordingBurnedFavor } from '../util/burn.js'

/**
 * R-11.4-H1 — the pools the attacker's plans meet: as Step 2 leaves them. R-X.4: a game created
 * before revision 13 added the site dice after the plans, and its plans' checks read the pools as zero.
 */
function stepTwoPoolsFor(
    state: HydratedOathGameState,
    parties: CampaignParties,
    attackDice: number
): DicePools | undefined {
    return isAtLeastOathRevision(state, OathRevision.EngineFixes9)
        ? poolsAfterTargets(state, parties, attackDice)
        : undefined
}

/** R-5.5.3, R-7.5.1 — the attacker's plans against the sides as they stand; Relic Hunter must be among them to target a facedown relic. */
export function reasonAttackerPlansInvalid(
    state: HydratedOathGameState,
    playerId: string,
    parties: CampaignParties,
    targets: readonly CampaignTarget[],
    attackDice: number,
    plans: readonly BattlePlanUse[] | undefined,
    /** The Hidden Place — the secret flipped with the declaration is not there to pay a plan. */
    flipSecret = false
): string | undefined {
    const resolved = resolveBattlePlans(state, playerId, BattlePlanSide.Attacker, plans, parties, {
        spentFirst: flipSecret ? secretPayment(1) : undefined,
        pools: stepTwoPoolsFor(state, parties, attackDice)
    })
    if (resolved.reason) return resolved.reason
    if (
        targets.some((t) => t.kind === CampaignTargetKind.SiteRelic) &&
        !resolved.active.some((p) => p.hooks.targetsSiteRelics)
    ) {
        return 'a facedown relic at a site can be targeted only with Relic Hunter declared'
    }
    return undefined
}

/** R-5.5.1 */
export const CAMPAIGN_SUPPLY_COST = 2

/** R-5.5.1 */
export type CampaignDefender = Type.Static<typeof CampaignDefender>
export const CampaignDefender = Type.Union([
    Type.Object({ kind: Type.Literal('player'), playerId: Type.String() }),
    /** R-5.5.1 — available only when no player rules your site. */
    Type.Object({ kind: Type.Literal('bandits') })
])

/** R-5.5.3 to R-5.5.5 — the battle as mustered and, unless the defending side still has plans to use, rolled. */
export type CampaignBattleMetadata = Type.Static<typeof CampaignBattleMetadata>
export const CampaignBattleMetadata = Type.Object({
    attackPool: Type.Number(),
    defensePool: Type.Number(),
    /** R-5.5.4 */
    defense: Type.Number(),
    /** R-5.5.5 — before any sacrifice. */
    swords: Type.Number(),
    /** R-5.5.5 — before the sacrifice decision. */
    skullsKilled: Type.Number(),
    /** R-5.5.3 — the bandits' compelled plans included. */
    plansUsed: Type.Optional(Type.Array(Type.String())),
    /** R-11.4 */
    siteDice: Type.Optional(
        Type.Array(Type.Object({ siteId: Type.String(), attack: Type.Number() }))
    ),
    planNotes: Type.Optional(Type.Array(Type.String())),
    /** Sprawling Rampart — the targeted sites it added a defense die to; absent when it added none. */
    defenseBonusSites: Type.Optional(Type.Array(Type.String())),
    awaitingDefender: Type.Optional(Type.Boolean()),
    /** R-5.5.4-H1 — the attack dice held for the defender's reroll, as they will be rolled. */
    heldAttackDice: Type.Optional(Type.Number())
})

export type CampaignMetadata = Type.Static<typeof CampaignMetadata>
export const CampaignMetadata = Type.Object({
    ...BurnedFavorRecord.properties,
    supplySpent: Type.Number(),
    /**
     * The card whose free Campaign this was: Second Wind out of turn (revision 7); from revision 27 any grant
     * (Knights Errant, Hunting Party, Second Wind, Captains, Wild Allies).
     */
    freeActionOf: Type.Optional(Type.String()),
    /** From revision 27 — the Campaign is a Sneak Attack, out of turn and for no Supply. */
    sneakAttack: Type.Optional(Type.Literal(true)),
    /** R-5.5.2.a — Citizens are asked whether to join the defence before anything is mustered. */
    awaitingAllies: Type.Optional(Type.Boolean()),
    battle: Type.Optional(CampaignBattleMetadata)
})

export type Campaign = Type.Static<typeof Campaign>
export const Campaign = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Campaign),
            playerId: Type.String(),
            defender: CampaignDefender,
            /** R-5.5.2 */
            targets: Type.Array(CampaignTarget, { maxItems: 64 }),
            /** R-11.13 — to target The Hidden Place. */
            flipSecret: Type.Optional(Type.Boolean()),
            /** R-5.5.2 — up to the warbands on the attacker's board. */
            attackDice: Type.Integer({ minimum: 0, maximum: 999 }),
            /** R-5.5.3 — used once each. */
            plans: BattlePlanUses,
            /**
             * R-5.5.5 — where the skulls' kills come from first; the rest follow the default. From
             * revision 7 a non-empty order is refused: the attacker picks after the roll.
             */
            skullLossOrder: Type.Optional(Type.Array(LossSource, { maxItems: 16 })),
            metadata: Type.Optional(CampaignMetadata)
        })
    ])
)

export const CampaignValidator = Compile(Campaign)

export function isCampaign(action?: GameAction): action is Campaign {
    return action?.type === ActionType.Campaign
}

export class HydratedCampaign extends HydratableAction<typeof Campaign> implements Campaign {
    declare type: ActionType.Campaign
    declare playerId: string
    declare defender: CampaignDefender
    declare targets: CampaignTarget[]
    declare flipSecret?: boolean
    declare attackDice: number
    declare plans?: BattlePlanUse[]
    declare skullLossOrder?: LossSource[]
    declare metadata?: CampaignMetadata

    constructor(data: Campaign) {
        super(data, CampaignValidator)
    }

    apply(state: HydratedOathGameState, _context?: MachineContext) {
        applyRecordingBurnedFavor(
            state,
            () => this.applyRules(state),
            () => this.metadata
        )
    }

    private applyRules(state: HydratedOathGameState) {
        this.revealsInfo = false
        const reason = HydratedCampaign.reasonCannotCampaign(state, this.playerId, this)
        if (reason) {
            throw Error(`Cannot campaign: ${reason}`)
        }

        const attacker = state.getPlayerState(this.playerId)
        const parties = HydratedCampaign.partiesFor(state, this.playerId, this)
        const toAsk = HydratedCampaign.optionalAllies(state, parties)
        // R-11.13
        if (this.flipSecret) flipSecretFacedown(state, this.playerId)

        // R-5.5.1 — or nothing, right after a Knights Errant Muster / Hunting
        // Party Search, or as a Sneak Attack.
        const supplyCost = HydratedCampaign.supplyCostFor(state, this.playerId)
        const sneakAttack = sneakAttackOfferedTo(state, this.playerId) !== undefined
        // Second Wind out of turn (revision 7) — the Campaign is the holder's answer to "Campaign now?".
        const outOfTurnOf = freeActionOutOfTurnOfferedTo(
            state,
            this.playerId,
            ActionType.Campaign
        )?.cardId
        // As `supplyCostFor` judges it: a Sneak Attack is free for its own sake.
        const freeActionOf =
            outOfTurnOf ??
            (sneakAttack ? undefined : freeCampaignNowGrantedBy(state, this.playerId))
        const recorded = {
            supplySpent: supplyCost,
            freeActionOf,
            ...(sneakAttack && recordsFreeActionGrants(state) ? { sneakAttack: true as const } : {})
        }
        if (sneakAttack) holdTurnForSneakAttack(state, this.playerId)
        if (outOfTurnOf) {
            holdTurnForFreeActionOutOfTurn(state, this.playerId, ActionType.Campaign)
        }
        attacker.spendSupply(supplyCost)
        clearFreeCampaign(state, this.playerId)
        // Wild Allies, Captains — acting from elsewhere, with the warbands there
        // in the force; Vow of Union — the warbands at every site you rule.
        const asIfSiteId = campaignAsIfSiteNow(state, this.playerId)
        const forceSiteIds = forceSitesOf(state, this.playerId)
        delete attacker.campaignAsIf

        const declaration: CampaignDeclaration = {
            attackerPlayerId: this.playerId,
            defenderPlayerId: parties.defenderPlayerId,
            targets: this.targets,
            attackDice: this.attackDice,
            plans: this.plans,
            skullLossOrder: this.skullLossOrder,
            attackerSiteId: asIfSiteId ?? attacker.siteId,
            forceSiteIds,
            asIfSiteId,
            allyPlayerIds: [...parties.allyPlayerIds]
        }

        if (toAsk.length > 0) {
            state.pendingCampaign = { declaration, toAsk }
            HydratedCampaign.askToJoinDefence(state)
            // R-X.3 — the roll this has committed to, once the Citizens have answered.
            this.revealsInfo = true
            this.metadata = { ...recorded, awaitingAllies: true }
            return
        }

        const battle = HydratedCampaign.muster(state, declaration)
        // R-X.3 — the PRNG moves now, or at the roll this has committed to; R-5.5.5.b-H1 — unless
        // a plan decided the Campaign.
        this.revealsInfo = campaignStepRevealsInfo(state)
        this.metadata = { ...recorded, battle }
    }

    /** R-5.5.2.a — the sides as declared, with the Citizens who joined. */
    static partiesOfDeclaration(
        state: HydratedOathGameState,
        declaration: CampaignDeclaration
    ): CampaignParties {
        return {
            attackerPlayerId: declaration.attackerPlayerId,
            defenderPlayerId: declaration.defenderPlayerId,
            allyPlayerIds: declaration.allyPlayerIds,
            nonImperialPlayerIds: suspendedImperialsFor(
                state,
                declaration.attackerPlayerId,
                declaration.defenderPlayerId
            ),
            targets: declaration.targets,
            attackerSiteId: HydratedCampaign.declaredSiteOf(state, declaration),
            forceSiteIds: declaration.forceSiteIds,
            asIfSiteId: declaration.asIfSiteId
        }
    }

    /** R-X.4 — before revision 5 the attacker's plans were judged from the pawn's site, not the one Wild Allies or Captains named. */
    private static declaredSiteOf(
        state: HydratedOathGameState,
        declaration: CampaignDeclaration
    ): string {
        if (!isAtLeastOathRevision(state, OathRevision.EngineFixes2)) {
            return pawnSiteId(state, declaration.attackerPlayerId)
        }
        assertExists(declaration.attackerSiteId, 'a Campaign records the site it acts from')
        return declaration.attackerSiteId
    }

    /** R-5.5.3 to R-5.5.5 */
    static muster(
        state: HydratedOathGameState,
        declaration: CampaignDeclaration
    ): CampaignBattleMetadata {
        const attackerPlayerId = declaration.attackerPlayerId
        const parties = HydratedCampaign.partiesOfDeclaration(state, declaration)

        // R-5.5.2, R-11.4-H1 — a targeted Plains or Mountain changes the attack pool when the targets
        // are declared, before any battle plan.
        const stepTwo = stepTwoPoolsFor(state, parties, declaration.attackDice)
        let pools = stepTwo ?? {
            attackPool: declaration.attackDice,
            defensePool: collectDefensePool(state, parties)
        }

        // R-5.5.3, R-5.5.3-H1 — Step 3: the attacker's plans first, then the bandits' compelled ones.
        const resolved = resolveBattlePlans(
            state,
            attackerPlayerId,
            BattlePlanSide.Attacker,
            declaration.plans,
            parties,
            { pools: stepTwo }
        )
        assert(
            resolved.reason === undefined,
            `the declared battle plans were checked against every possible ally: ${resolved.reason}`
        )
        const kills: CampaignKillPath = {
            attackerPlayerId,
            defenderPlayerId: parties.defenderPlayerId,
            killRedirects: []
        }
        const attackerPlans = applyBattlePlans(
            state,
            attackerPlayerId,
            resolved.active,
            pools,
            { parties, side: BattlePlanSide.Attacker },
            kills
        )
        pools = attackerPlans.pools
        // Specialist — "your enemy cannot use battle plans", the bandits included.
        const bandits =
            declaration.defenderPlayerId === undefined && !attackerPlans.locksEnemyPlans
                ? applyBattlePlans(
                      state,
                      undefined,
                      banditBattlePlans(state, parties),
                      pools,
                      { parties, side: BattlePlanSide.Defender },
                      kills
                  )
                : undefined
        if (bandits) pools = bandits.pools

        const siteDice = attackDiceFromSites(state, sitesWithTargets(state, parties))
        const defenseBonusSites = sitesAddingDefenseDice(state, parties)
        // R-X.4 — a game created before revision 13 adds the site dice after the plans.
        if (!stepTwo) {
            for (const delta of siteDice) {
                pools = applyDiceDelta(pools, { attack: delta.attack })
            }
        }

        const plansUsed = [...attackerPlans.used, ...(bandits?.used ?? [])]
        const discardAtEnd = [...attackerPlans.discardAtEnd, ...(bandits?.discardAtEnd ?? [])]
        const rollRules = { ...attackerPlans.rollRules, ...(bandits?.rollRules ?? {}) }
        const planNotes = [...attackerPlans.notes, ...(bandits?.notes ?? [])]

        const campaign: CampaignState = {
            attackerPlayerId,
            defenderPlayerId: parties.defenderPlayerId,
            nonImperialPlayerIds: [...parties.nonImperialPlayerIds],
            allyPlayerIds: [...parties.allyPlayerIds],
            targets: declaration.targets,
            attackPool: pools.attackPool,
            defensePool: pools.defensePool,
            attackRoll: [],
            defenseRoll: [],
            defense: 0,
            swords: 0,
            defendingForce: [],
            defendingBandits: 0,
            plansUsed,
            ignoreSkulls: attackerPlans.ignoreSkulls || undefined,
            discardAtEnd,
            plansUsedBy: {
                ...(attackerPlans.used.length > 0
                    ? { [attackerPlayerId]: attackerPlans.used }
                    : {}),
                ...(bandits && bandits.used.length > 0 ? { [BANDITS_PLAN_USER]: bandits.used } : {})
            },
            rollRules,
            sacrificeWorth: 1,
            // Specialist — "the defender cannot use battle plans" (the whole
            // defending side, per its entry: R-10.28-H1).
            defenderPlansLocked: attackerPlans.locksEnemyPlans || undefined,
            forceSiteIds: declaration.forceSiteIds,
            asIfSiteId: declaration.asIfSiteId,
            attackerSiteId: declaration.attackerSiteId,
            decidedVictor: attackerPlans.decidesVictor ? 'attacker' : undefined,
            ignoreDefeatKills:
                attackerPlans.ignoreDefeatKills || bandits?.ignoreDefeatKills || undefined,
            killRedirects: kills.killRedirects,
            heldForHospital: kills.heldForHospital,
            enemyWarbandsKilled: kills.enemyWarbandsKilled
        }
        state.campaign = campaign

        const answering = campaign.defenderPlansLocked
            ? []
            : defendingPlayerIds(parties).filter(
                  (id) => usableBattlePlans(state, id, BattlePlanSide.Defender, parties).length > 0
              )
        const awaitingDefender = answering.length > 0

        let skullKills: WarbandGroup[] = []
        if (awaitingDefender) {
            campaign.pendingDefenderPlans = {
                skullLossOrder: declaration.skullLossOrder,
                queue: answering
            }
        } else {
            skullKills = rollCampaign(state, campaign, declaration.skullLossOrder)
        }

        return {
            attackPool: pools.attackPool,
            defensePool: pools.defensePool,
            defense: campaign.defense,
            swords: campaign.swords,
            skullsKilled: forceTotal(skullKills),
            plansUsed: campaign.plansUsed.length > 0 ? campaign.plansUsed : undefined,
            siteDice: siteDice.length > 0 ? siteDice : undefined,
            planNotes: planNotes.length > 0 ? planNotes : undefined,
            defenseBonusSites: defenseBonusSites.length > 0 ? defenseBonusSites : undefined,
            awaitingDefender: awaitingDefender || undefined,
            heldAttackDice: campaign.pendingAttackRoll ? campaign.attackPool : undefined
        }
    }

    /** R-5.5.1.a, R-5.5.2.a — before any Citizen joins. */
    static partiesFor(
        state: HydratedOathGameState,
        playerId: string,
        choice: { defender: CampaignDefender; targets: CampaignTarget[] }
    ): CampaignParties {
        const defenderPlayerId =
            choice.defender.kind === 'player' ? choice.defender.playerId : undefined
        return declaredParties(state, playerId, defenderPlayerId, choice.targets)
    }

    static reasonCannotCampaign(
        state: HydratedOathGameState,
        playerId: string,
        choice: {
            defender: CampaignDefender
            targets: CampaignTarget[]
            attackDice: number
            plans?: readonly BattlePlanUse[]
            flipSecret?: boolean
            skullLossOrder?: readonly LossSource[]
        }
    ): string | undefined {
        if (state.campaign || state.pendingCampaign) {
            // R-4.2 — finish one action before starting the next.
            return 'a Campaign is already under way'
        }

        const attacker = state.getPlayerState(playerId)
        // R-7.1.4 — Vow of Peace: "you cannot campaign".
        const sworn = reasonPersistentForbidsCampaign(state, playerId)
        if (sworn) return sworn
        const supplyCost = HydratedCampaign.supplyCostFor(state, playerId)
        if (attacker.supply < supplyCost) {
            return `costs ${supplyCost} Supply, player has ${attacker.supply}`
        }

        const defenderReason = HydratedCampaign.reasonCannotChooseDefender(
            state,
            playerId,
            choice.defender
        )
        if (defenderReason) return defenderReason

        const parties = HydratedCampaign.partiesFor(state, playerId, choice)

        if (choice.attackDice < 0) {
            return 'must declare at least 0 attack dice'
        }
        const most = HydratedCampaign.maxAttackDice(state, parties)
        if (choice.attackDice > most) {
            return `can add at most ${most} attack dice, one per warband in your force`
        }
        // R-5.5.5 — from revision 7 the attacker picks where the skulls kill once they are rolled.
        if (
            isAtLeastOathRevision(state, OathRevision.EngineFixes3) &&
            (choice.skullLossOrder?.length ?? 0) > 0
        ) {
            return 'the losses to skulls are picked after the roll, not declared'
        }
        const lossOrderReason = reasonLossOrderOutsideForce(
            state,
            parties,
            forceSitesOf(state, playerId),
            choice.skullLossOrder
        )
        if (lossOrderReason) return lossOrderReason

        const targetReason = reasonCannotDeclareTargets(state, parties)
        if (targetReason) return targetReason
        // R-11.8, R-11.13 — the Narrow Pass's must and The Hidden Place's cannot.
        const barred = reasonSitesForbidTargets(state, parties, choice.flipSecret === true)
        if (barred) return barred

        // R-5.5.2 then R-5.5.3 — with Citizens to ask, the attacker's plans wait for their answers.
        if (HydratedCampaign.optionalAllies(state, parties).length > 0) {
            if ((choice.plans?.length ?? 0) > 0) {
                return 'battle plans are declared once the Citizens asked to join have answered'
            }
            // Relic Hunter — its target is declared now and the plan once they have answered.
            const hunter = plansTargetSiteRelics(
                state,
                usableBattlePlans(state, playerId, BattlePlanSide.Attacker, parties)
            )
            return choice.targets.some((t) => t.kind === CampaignTargetKind.SiteRelic) && !hunter
                ? 'a facedown relic at a site can be targeted only with Relic Hunter to declare'
                : undefined
        }
        return reasonAttackerPlansInvalid(
            state,
            playerId,
            parties,
            choice.targets,
            choice.attackDice,
            choice.plans,
            choice.flipSecret === true
        )
    }

    /** R-5.5.1, R-5.5.2 */
    static legalDefenders(state: HydratedOathGameState, playerId: string): CampaignDefender[] {
        return defendersOpenTo(state, playerId).filter(
            (defender) =>
                HydratedCampaign.reasonCannotChooseDefender(state, playerId, defender) === undefined
        )
    }

    static canDoCampaign(state: HydratedOathGameState, playerId: string): boolean {
        if (state.campaign || state.pendingCampaign) return false
        if (reasonPersistentForbidsCampaign(state, playerId)) return false
        const attacker = state.getPlayerState(playerId)
        if (attacker.supply < HydratedCampaign.supplyCostFor(state, playerId)) return false
        return HydratedCampaign.legalDefenders(state, playerId).length > 0
    }

    static supplyCostFor(state: HydratedOathGameState, playerId: string): number {
        if (sneakAttackOfferedTo(state, playerId)) return 0
        const player = state.getPlayerState(playerId)
        return player.freeCampaignAtAction === state.actionCount ? 0 : CAMPAIGN_SUPPLY_COST
    }

    /** R-5.5.2 — one attack die per warband in the force: the board and the sites it reaches. */
    static maxAttackDice(state: HydratedOathGameState, parties: CampaignParties): number {
        return forceTotal(collectAttackingForce(state, parties))
    }

    /** R-5.5.2.a, R-10.2-H1 — clockwise from the attacker. */
    static optionalAllies(state: HydratedOathGameState, parties: CampaignParties): string[] {
        const defenderId = parties.defenderPlayerId
        if (!defenderId || !isImperialPlayer(state, defenderId, scopeOf(parties))) return []
        const sites = targetedSiteIds(parties)
        const attackerSiteId = attackingSiteOf(state, parties.attackerPlayerId)
        return turnOrderFrom(state, parties.attackerPlayerId).filter((playerId) => {
            if (playerId === parties.attackerPlayerId || playerId === defenderId) return false
            if (parties.allyPlayerIds.includes(playerId)) return false
            if (state.getPlayerState(playerId).status !== PlayerStatus.Citizen) return false
            const siteId = pawnSiteId(state, playerId)
            return siteId === attackerSiteId || sites.includes(siteId)
        })
    }

    /** R-5.5.2.a */
    static askToJoinDefence(state: HydratedOathGameState): void {
        const pending = state.pendingCampaign
        assertExists(pending, 'Citizens are asked only while a Campaign is held for them')
        state.pendingConsent = {
            request: { kind: ConsentRequestKind.JoinDefence, citizenPlayerId: pending.toAsk[0] },
            askingPlayerId: pending.declaration.attackerPlayerId,
            askedPlayerId: pending.toAsk[0]
        }
    }

    /** R-5.5.1, and Sneak Attack's "if you declare them as the defender". */
    private static reasonCannotChooseDefender(
        state: HydratedOathGameState,
        attackerId: string,
        defender: CampaignDefender
    ): string | undefined {
        const defenderPlayerId = defender.kind === 'player' ? defender.playerId : undefined
        const offer = sneakAttackOfferedTo(state, attackerId)
        if (offer && defenderPlayerId !== offer.defenderPlayerId) {
            return `a Sneak Attack must declare ${offer.defenderPlayerId} as the defender`
        }
        return reasonCannotChooseDefender(state, attackerId, defenderPlayerId)
    }
}
