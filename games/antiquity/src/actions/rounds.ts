import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, GameResult, HydratableAction, assert } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedAntiquityGameState } from '../model/gameState.js'
import { FamineReport, sufferFamine } from '../model/famine.js'
import { HarvestReport, harvest } from '../model/harvest.js'
import { PollutionBill, chargePollution, pollutionBill } from '../model/pollution.js'
import { OrderReport, RevealReport, revealCities, setOrderOfPlay } from '../model/reveal.js'
import { SpoilReport, spoilGoods } from '../model/storing.js'
import { Verdict, judge } from '../model/victory.js'

export type RoundReport = Type.Static<typeof RoundReport>
export const RoundReport = Type.Object({ round: Type.Integer(), famine: Type.Integer() })

export type BurdenReport = Type.Static<typeof BurdenReport>
export const BurdenReport = Type.Object({
    famine: Type.Integer(),
    pollution: Type.Array(Type.Object({ playerId: Type.String(), bill: PollutionBill }))
})

function resultFor(winners: number): GameResult {
    if (winners === 0) return GameResult.Abandoned
    return winners === 1 ? GameResult.Win : GameResult.Draw
}

export type StartRound = Type.Static<typeof StartRound>
export const StartRound = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.StartRound),
            metadata: Type.Optional(RoundReport)
        })
    ])
)

const StartRoundValidator = Compile(StartRound)

export function isStartRound(action?: GameAction): action is StartRound {
    return action?.type === ActionType.StartRound
}

export class HydratedStartRound extends HydratableAction<typeof StartRound> implements StartRound {
    declare type: ActionType.StartRound
    declare metadata?: RoundReport

    constructor(data: StartRound) {
        super(data, StartRoundValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        if (state.rounds.currentRound) state.rounds.endRound(state.actionCount)
        state.rounds.startRound(state.actionCount)
        state.cathedralsBuilt = 0
        this.metadata = { round: state.round(), famine: state.famine }
    }
}

export type RevealCities = Type.Static<typeof RevealCities>
export const RevealCities = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.RevealCities),
            metadata: Type.Optional(RevealReport)
        })
    ])
)

const RevealCitiesValidator = Compile(RevealCities)

export function isRevealCities(action?: GameAction): action is RevealCities {
    return action?.type === ActionType.RevealCities
}

export class HydratedRevealCities
    extends HydratableAction<typeof RevealCities>
    implements RevealCities
{
    declare type: ActionType.RevealCities
    declare metadata?: RevealReport

    constructor(data: RevealCities) {
        super(data, RevealCitiesValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        this.metadata = revealCities(state)
        this.revealsInfo = true
    }
}

export type SetOrderOfPlay = Type.Static<typeof SetOrderOfPlay>
export const SetOrderOfPlay = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.SetOrderOfPlay),
            metadata: Type.Optional(OrderReport)
        })
    ])
)

const SetOrderOfPlayValidator = Compile(SetOrderOfPlay)

export function isSetOrderOfPlay(action?: GameAction): action is SetOrderOfPlay {
    return action?.type === ActionType.SetOrderOfPlay
}

export class HydratedSetOrderOfPlay
    extends HydratableAction<typeof SetOrderOfPlay>
    implements SetOrderOfPlay
{
    declare type: ActionType.SetOrderOfPlay
    declare metadata?: OrderReport

    constructor(data: SetOrderOfPlay) {
        super(data, SetOrderOfPlayValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        this.metadata = setOrderOfPlay(state)
    }
}

export type SpoilGoods = Type.Static<typeof SpoilGoods>
export const SpoilGoods = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.SpoilGoods),
            metadata: Type.Optional(SpoilReport)
        })
    ])
)

const SpoilGoodsValidator = Compile(SpoilGoods)

export function isSpoilGoods(action?: GameAction): action is SpoilGoods {
    return action?.type === ActionType.SpoilGoods
}

export class HydratedSpoilGoods extends HydratableAction<typeof SpoilGoods> implements SpoilGoods {
    declare type: ActionType.SpoilGoods
    declare metadata?: SpoilReport

    constructor(data: SpoilGoods) {
        super(data, SpoilGoodsValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        this.metadata = spoilGoods(state)
    }
}

export type Harvest = Type.Static<typeof Harvest>
export const Harvest = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.Harvest),
            metadata: Type.Optional(HarvestReport)
        })
    ])
)

const HarvestValidator = Compile(Harvest)

export function isHarvest(action?: GameAction): action is Harvest {
    return action?.type === ActionType.Harvest
}

export class HydratedHarvest extends HydratableAction<typeof Harvest> implements Harvest {
    declare type: ActionType.Harvest
    declare metadata?: HarvestReport

    constructor(data: Harvest) {
        super(data, HarvestValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        this.metadata = harvest(state)
    }
}

export type SufferFamine = Type.Static<typeof SufferFamine>
export const SufferFamine = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.SufferFamine),
            metadata: Type.Optional(FamineReport)
        })
    ])
)

const SufferFamineValidator = Compile(SufferFamine)

export function isSufferFamine(action?: GameAction): action is SufferFamine {
    return action?.type === ActionType.SufferFamine
}

export class HydratedSufferFamine
    extends HydratableAction<typeof SufferFamine>
    implements SufferFamine
{
    declare type: ActionType.SufferFamine
    declare metadata?: FamineReport

    constructor(data: SufferFamine) {
        super(data, SufferFamineValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        this.metadata = sufferFamine(state)
    }
}

export type RaiseFamine = Type.Static<typeof RaiseFamine>
export const RaiseFamine = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.RaiseFamine),
            metadata: Type.Optional(BurdenReport)
        })
    ])
)

const RaiseFamineValidator = Compile(RaiseFamine)

export function isRaiseFamine(action?: GameAction): action is RaiseFamine {
    return action?.type === ActionType.RaiseFamine
}

export class HydratedRaiseFamine
    extends HydratableAction<typeof RaiseFamine>
    implements RaiseFamine
{
    declare type: ActionType.RaiseFamine
    declare metadata?: BurdenReport

    constructor(data: RaiseFamine) {
        super(data, RaiseFamineValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        state.famine += 1
        chargePollution(state)
        this.metadata = {
            famine: state.famine,
            pollution: state
                .contenders()
                .map((player) => ({ playerId: player.playerId, bill: pollutionBill(player) }))
        }
    }
}

export type CheckVictory = Type.Static<typeof CheckVictory>
export const CheckVictory = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.CheckVictory),
            metadata: Type.Optional(Verdict)
        })
    ])
)

const CheckVictoryValidator = Compile(CheckVictory)

export function isCheckVictory(action?: GameAction): action is CheckVictory {
    return action?.type === ActionType.CheckVictory
}

export class HydratedCheckVictory
    extends HydratableAction<typeof CheckVictory>
    implements CheckVictory
{
    declare type: ActionType.CheckVictory
    declare metadata?: Verdict

    constructor(data: CheckVictory) {
        super(data, CheckVictoryValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const verdict = judge(state)
        this.metadata = verdict
        const { winnerIds, allLost } = verdict
        if (winnerIds.length === 0 && !allLost) return
        assert(state.result === undefined, 'The game has not been won before')
        state.winningPlayerIds = [...winnerIds]
        state.result = resultFor(winnerIds.length)
        state.activePlayerIds = []
    }
}
