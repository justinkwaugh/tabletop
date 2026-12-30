import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import type { HydratedHorselessGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { ExpectationsReport, advanceExpectations } from '../model/expectations.js'
import {
    MarketClose,
    OfficeReport,
    YearReport,
    closeMarket,
    printBrochures
} from '../model/year.js'

export type StartYear = Type.Static<typeof StartYear>
export const StartYear = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.StartYear),
            metadata: Type.Optional(YearReport)
        })
    ])
)

const StartYearValidator = Compile(StartYear)

export function isStartYear(action?: GameAction): action is StartYear {
    return action?.type === ActionType.StartYear
}

export class HydratedStartYear extends HydratableAction<typeof StartYear> implements StartYear {
    declare type: ActionType.StartYear
    declare metadata?: YearReport

    constructor(data: StartYear) {
        super(data, StartYearValidator)
    }

    apply(state: HydratedHorselessGameState) {
        state.year += 1
        this.metadata = { year: state.year }
    }
}

export type PrintBrochures = Type.Static<typeof PrintBrochures>
export const PrintBrochures = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.PrintBrochures),
            metadata: Type.Optional(OfficeReport)
        })
    ])
)

const PrintBrochuresValidator = Compile(PrintBrochures)

export function isPrintBrochures(action?: GameAction): action is PrintBrochures {
    return action?.type === ActionType.PrintBrochures
}

export class HydratedPrintBrochures
    extends HydratableAction<typeof PrintBrochures>
    implements PrintBrochures
{
    declare type: ActionType.PrintBrochures
    declare metadata?: OfficeReport

    constructor(data: PrintBrochures) {
        super(data, PrintBrochuresValidator)
    }

    apply(state: HydratedHorselessGameState) {
        this.metadata = printBrochures(state)
    }
}

export type CloseMarket = Type.Static<typeof CloseMarket>
export const CloseMarket = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.CloseMarket),
            metadata: Type.Optional(MarketClose)
        })
    ])
)

const CloseMarketValidator = Compile(CloseMarket)

export function isCloseMarket(action?: GameAction): action is CloseMarket {
    return action?.type === ActionType.CloseMarket
}

export class HydratedCloseMarket
    extends HydratableAction<typeof CloseMarket>
    implements CloseMarket
{
    declare type: ActionType.CloseMarket
    declare metadata?: MarketClose

    constructor(data: CloseMarket) {
        super(data, CloseMarketValidator)
    }

    apply(state: HydratedHorselessGameState) {
        this.metadata = closeMarket(state)
    }
}

export type AdvanceExpectations = Type.Static<typeof AdvanceExpectations>
export const AdvanceExpectations = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.AdvanceExpectations),
            metadata: Type.Optional(ExpectationsReport)
        })
    ])
)

const AdvanceExpectationsValidator = Compile(AdvanceExpectations)

export function isAdvanceExpectations(action?: GameAction): action is AdvanceExpectations {
    return action?.type === ActionType.AdvanceExpectations
}

export class HydratedAdvanceExpectations
    extends HydratableAction<typeof AdvanceExpectations>
    implements AdvanceExpectations
{
    declare type: ActionType.AdvanceExpectations
    declare metadata?: ExpectationsReport

    constructor(data: AdvanceExpectations) {
        super(data, AdvanceExpectationsValidator)
    }

    apply(state: HydratedHorselessGameState) {
        this.metadata = advanceExpectations(state)
    }
}
