import { Capability } from '../components/khyberKnives.js'
import { SpecialAction } from '../components/modes.js'
import type { Region } from '../components/regions.js'
import { ActionType } from '../definition/actions.js'
import type { Affairs } from './affairs.js'
import { spendBadal } from './badal.js'
import { BAGGAGE_COST, TargetKind, baggageDue, needsBaggage } from './campaign.js'
import { EffectKind, RupeeReason } from './effects.js'
import type { HydratedPaxGameState } from './gameState.js'
import type { CampaignPlan, SpecialPlan } from './held.js'
import { spendSpecial } from './limits.js'
import { paymentsOf, rightmostDue } from './market.js'
import { StandingOrder, type CapabilityOrder } from './playerState.js'
import { KOH_I_NOOR_COST } from './powers.js'
import { ASSASSINATION_COST, bribeCost, costProblem } from './specials.js'

// The capabilities that stop another player's action, and what their owner has said about being asked.

export const SUPPLY_RAID_COST = 2

// The orders a capability takes from its owner, from the least to the most.
export const ORDERS_FOR: ReadonlyMap<Capability, readonly StandingOrder[]> = new Map([
    [Capability.SupplyRaid, [StandingOrder.None, StandingOrder.Mine, StandingOrder.Always]],
    [Capability.ManOnTheInside, [StandingOrder.None, StandingOrder.Mine, StandingOrder.Always]],
    [Capability.KohINoor, [StandingOrder.None, StandingOrder.Pay]]
])

// Dealt with the game instead of assumed where there is no order, so that a game begun without them
// plays on as it was.
export const STARTING_ORDERS: readonly CapabilityOrder[] = [
    { capability: Capability.SupplyRaid, order: StandingOrder.Mine },
    { capability: Capability.ManOnTheInside, order: StandingOrder.Mine }
]

// The capabilities a player can leave orders for now. Koh-i-Noor needs none once it is paid for.
export function commandable(state: HydratedPaxGameState, playerId: string): Capability[] {
    return (state.getPlayerState(playerId).capabilities ?? [])
        .filter(({ cardId, awake }) => ORDERS_FOR.has(cardId) && !(paysToWake(cardId) && awake))
        .map(({ cardId }) => cardId)
}

function paysToWake(capability: Capability): boolean {
    return capability === Capability.KohINoor
}

export function orderProblem(
    state: HydratedPaxGameState,
    playerId: string,
    capability: Capability,
    order: StandingOrder
): string | undefined {
    if (!commandable(state, playerId).includes(capability)) {
        return 'You have no capability that takes such an order'
    }
    if (!ORDERS_FOR.get(capability)?.includes(order)) return 'That capability takes no such order'
    return state.getPlayerState(playerId).orderFor(capability) === order
        ? 'That is your order already'
        : undefined
}

// Koh-i-Noor is paid for just before a Topple counts, by an owner who asked for that and can. Where
// two market cards stand level for the last rupee, the upper one takes it.
export function payStandingOrders(affairs: Affairs) {
    const { state } = affairs
    const capability = Capability.KohINoor
    for (const player of state.players) {
        const asleep = player.capabilities?.some(
            ({ cardId, awake }) => cardId === capability && !awake
        )
        if (!asleep || costProblem(state, player.playerId, KOH_I_NOOR_COST)) continue
        if (player.orderFor(capability) !== StandingOrder.Pay) continue
        const due = rightmostDue(state.market, KOH_I_NOOR_COST)
        affairs.payMarket(player, paymentsOf(due, due.either[0]))
        affairs.effects.push({
            kind: EffectKind.Rupees,
            playerId: player.playerId,
            amount: -KOH_I_NOOR_COST,
            reason: RupeeReason.KohINoor
        })
        affairs.wake(player, capability)
    }
}

export function interruptOf(plan: SpecialPlan): Capability {
    return plan.type === ActionType.Campaign ? Capability.SupplyRaid : Capability.ManOnTheInside
}

// Whether a plan does anything a player could want to stop.
function isIdle(plan: SpecialPlan): boolean {
    switch (plan.type) {
        case ActionType.Campaign:
            return plan.to === undefined && (plan.targets ?? []).length === 0
        case ActionType.Travel:
            return plan.legs.length === 0
        case ActionType.CounterEspionage:
            return plan.removed.length === 0
        case ActionType.Bribe:
        case ActionType.Assassinate:
            return false
    }
}

// Whether a plan costs a player a cube, a card or a cylinder of their empire, or sends a spy to a
// card of theirs.
export function touches(state: HydratedPaxGameState, plan: SpecialPlan, playerId: string): boolean {
    const owns = (cardId: number) => state.ownerOf(cardId)?.playerId === playerId
    const watches = (cardId: number) =>
        state.spySeats(playerId).some(({ card }) => card.cardId === cardId)
    switch (plan.type) {
        case ActionType.Campaign: {
            const own = plan.defender === state.getPlayerState(playerId).loyalty
            return (plan.targets ?? []).some((target) =>
                target.kind === TargetKind.Tribe ? target.playerId === playerId : own
            )
        }
        case ActionType.Travel:
            return plan.legs.some(({ to }) => owns(to.cardId))
        case ActionType.CounterEspionage:
            return plan.removed.some((spy) => spy.playerId === playerId)
        case ActionType.Bribe:
            return owns(plan.targetId)
        case ActionType.Assassinate:
            return owns(plan.targetId) || watches(plan.targetId)
    }
}

export function interruptProblem(
    state: HydratedPaxGameState,
    playerId: string,
    capability: Capability
): string | undefined {
    if (capability === Capability.SupplyRaid) return costProblem(state, playerId, SUPPLY_RAID_COST)
    return state.spySeats(playerId).length === 0 ? 'You have no spy to send home' : undefined
}

// The player to ask before a plan is carried out: one who can stop it and wants to be asked. Their
// orders are read last, so that the action of anybody else's game never waits for the host.
export function interrupter(state: HydratedPaxGameState, plan: SpecialPlan): string | undefined {
    const capability = interruptOf(plan)
    const player = state.players.find(
        (each) => each.playerId !== plan.playerId && each.commands(capability)
    )
    if (!player || isIdle(plan)) return undefined
    const { playerId } = player
    if (interruptProblem(state, playerId, capability) !== undefined) return undefined
    const order = player.orderFor(capability)
    const asked =
        order === StandingOrder.Always ||
        (order === StandingOrder.Mine && touches(state, plan, playerId))
    return asked ? playerId : undefined
}

export function baggageOf(state: HydratedPaxGameState, plan: CampaignPlan): number {
    const { from, to } = plan
    if (from === undefined || to === undefined) return 0
    const empire = state.getPlayerState(plan.playerId).empire()
    return needsBaggage(state, empire, from, to) ? BAGGAGE_COST : 0
}

const SPECIAL_OF: Record<SpecialPlan['type'], SpecialAction> = {
    [ActionType.Campaign]: SpecialAction.Campaign,
    [ActionType.Travel]: SpecialAction.Travel,
    [ActionType.CounterEspionage]: SpecialAction.CounterEspionage,
    [ActionType.Bribe]: SpecialAction.Bribe,
    [ActionType.Assassinate]: SpecialAction.Assassinate
}

function costOf(state: HydratedPaxGameState, plan: SpecialPlan): number {
    switch (plan.type) {
        case ActionType.Campaign:
            return baggageOf(state, plan)
        case ActionType.Bribe:
            return bribeCost(state, plan.targetId)
        case ActionType.Assassinate:
            return ASSASSINATION_COST
        case ActionType.Travel:
        case ActionType.CounterEspionage:
            return 0
    }
}

// An action that is stopped costs its player all it would have, and does nothing.
export function forfeit(affairs: Affairs, plan: SpecialPlan) {
    const { state } = affairs
    const cost = costOf(state, plan)
    if (cost > 0) {
        const payeeId = 'payeeId' in plan ? plan.payeeId : undefined
        const due =
            plan.type === ActionType.Campaign
                ? baggageDue(state, false)
                : rightmostDue(state.market, cost)
        affairs.payMarket(state.getPlayerState(plan.playerId), paymentsOf(due, payeeId))
        affairs.effects.push({
            kind: EffectKind.Rupees,
            playerId: plan.playerId,
            amount: -cost,
            reason: RupeeReason.Forfeit
        })
    }
    const wazir: Region | undefined = 'wazir' in plan ? plan.wazir : undefined
    if ('badal' in plan) spendBadal(state, plan.playerId, plan.cardId, plan.badal)
    spendSpecial(state, plan.cardId, SPECIAL_OF[plan.type], wazir)
}
