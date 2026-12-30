import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, Visibility } from '@tabletop/common'
import type { HydratedHorselessGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import {
    DemandReport,
    OpeningReport,
    cardProblem,
    growDemand,
    openMarket
} from '../model/demand.js'
import { Quadrant } from '../model/gameState.js'
import { PlayerAction, actingPlayer, assertNoProblem } from './shared.js'

export type PlayCard = Type.Static<typeof PlayCard>
export const PlayCard = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlayCard),
            cardId: Visibility.protect(Type.String(), { policy: Visibility.Policy.Actor }),
            quadrant: Quadrant
        })
    ])
)

const PlayCardValidator = Compile(PlayCard)

export function isPlayCard(action?: GameAction): action is PlayCard {
    return action?.type === ActionType.PlayCard
}

export class HydratedPlayCard extends HydratableAction<typeof PlayCard> implements PlayCard {
    declare type: ActionType.PlayCard
    declare playerId: string
    declare cardId: string
    declare quadrant: Quadrant

    constructor(data: PlayCard) {
        super(data, PlayCardValidator)
    }

    apply(state: HydratedHorselessGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.PlayingCards)
        assertNoProblem(cardProblem(state, player, this.cardId))
        const { playerId, cardId, quadrant } = this
        state.cardsInPlay.push({ playerId, cardId, quadrant })
        state.setIdle(playerId)
    }
}

export type GrowDemand = Type.Static<typeof GrowDemand>
export const GrowDemand = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.GrowDemand),
            metadata: Type.Optional(DemandReport)
        })
    ])
)

const GrowDemandValidator = Compile(GrowDemand)

export function isGrowDemand(action?: GameAction): action is GrowDemand {
    return action?.type === ActionType.GrowDemand
}

export class HydratedGrowDemand extends HydratableAction<typeof GrowDemand> implements GrowDemand {
    declare type: ActionType.GrowDemand
    declare metadata?: DemandReport

    constructor(data: GrowDemand) {
        super(data, GrowDemandValidator)
    }

    apply(state: HydratedHorselessGameState) {
        this.metadata = growDemand(state)
    }
}

export type OpenMarket = Type.Static<typeof OpenMarket>
export const OpenMarket = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.OpenMarket),
            metadata: Type.Optional(OpeningReport)
        })
    ])
)

const OpenMarketValidator = Compile(OpenMarket)

export function isOpenMarket(action?: GameAction): action is OpenMarket {
    return action?.type === ActionType.OpenMarket
}

export class HydratedOpenMarket extends HydratableAction<typeof OpenMarket> implements OpenMarket {
    declare type: ActionType.OpenMarket
    declare metadata?: OpeningReport

    constructor(data: OpenMarket) {
        super(data, OpenMarketValidator)
    }

    apply(state: HydratedHorselessGameState) {
        this.metadata = openMarket(state)
    }
}
