import * as Type from 'typebox'
import { Empire } from '../components/empires.js'
import { Region } from '../components/regions.js'
import { ActionType } from '../definition/actions.js'
import { Target } from './campaign.js'
import { Side, SpyRemoval } from './pieces.js'
import { TravelLeg } from './travel.js'

// The special actions another player may stop, each as its player lays it out.

export type TravelPlan = Type.Static<typeof TravelPlan>
export const TravelPlan = Type.Object({
    type: Type.Literal(ActionType.Travel),
    playerId: Type.String(),
    cardId: Type.Integer(),
    // The region whose Wazir lends the card the action, where it is not the card's own.
    wazir: Type.Optional(Type.Enum(Region)),
    // Badal tokens spent, for one star more each.
    badal: Type.Optional(Type.Integer({ minimum: 1 })),
    legs: Type.Array(TravelLeg)
})

export type CounterEspionagePlan = Type.Static<typeof CounterEspionagePlan>
export const CounterEspionagePlan = Type.Object({
    type: Type.Literal(ActionType.CounterEspionage),
    playerId: Type.String(),
    cardId: Type.Integer(),
    badal: Type.Optional(Type.Integer({ minimum: 1 })),
    removed: Type.Array(SpyRemoval)
})

export type BribePlan = Type.Static<typeof BribePlan>
export const BribePlan = Type.Object({
    type: Type.Literal(ActionType.Bribe),
    playerId: Type.String(),
    cardId: Type.Integer(),
    targetId: Type.Integer(),
    side: Type.Enum(Side),
    // The market card that takes the last rupee, where two stand level for it.
    payeeId: Type.Optional(Type.Integer())
})

export type AssassinatePlan = Type.Static<typeof AssassinatePlan>
export const AssassinatePlan = Type.Object({
    type: Type.Literal(ActionType.Assassinate),
    playerId: Type.String(),
    cardId: Type.Integer(),
    targetId: Type.Integer(),
    takePrize: Type.Boolean(),
    // With a Safe House, the tableau card the assassin's spy returns to.
    refugeId: Type.Optional(Type.Integer()),
    payeeId: Type.Optional(Type.Integer())
})

export type CampaignPlan = Type.Static<typeof CampaignPlan>
export const CampaignPlan = Type.Object({
    type: Type.Literal(ActionType.Campaign),
    playerId: Type.String(),
    cardId: Type.Integer(),
    wazir: Type.Optional(Type.Enum(Region)),
    badal: Type.Optional(Type.Integer({ minimum: 1 })),
    // Where the battle group is; a campaign that neither marches nor attacks has none.
    from: Type.Optional(Type.Enum(Region)),
    to: Type.Optional(Type.Enum(Region)),
    armies: Type.Optional(Type.Integer({ minimum: 1 })),
    // Tribes that march as armies do, with Jihad.
    tribes: Type.Optional(Type.Integer({ minimum: 1 })),
    // How many of the attackers that fall are tribes, where that is not as few as can be.
    tribesLost: Type.Optional(Type.Integer({ minimum: 1 })),
    // The market card that takes the last rupee for baggage, where there is a choice.
    payeeId: Type.Optional(Type.Integer()),
    boosted: Type.Optional(Type.Literal(true)),
    defender: Type.Optional(Type.Enum(Empire)),
    // The units eliminated, in order.
    targets: Type.Optional(Type.Array(Target))
})

export type SpecialPlan = Type.Static<typeof SpecialPlan>
export const SpecialPlan = Type.Union([
    TravelPlan,
    CounterEspionagePlan,
    BribePlan,
    AssassinatePlan,
    CampaignPlan
])

// Set on an action that waited for a player who could stop it. If they let it pass, it is recorded
// again as it is carried out.
export const HeldUp = Type.Object({ heldUp: Type.Optional(Type.Literal(true)) })
