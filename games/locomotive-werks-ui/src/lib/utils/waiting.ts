import type { GameAction } from '@tabletop/common'
import {
    MachineState,
    PassOverReason,
    PhaseName,
    isExpandCapacity,
    isPassDevelopment,
    locomotiveData,
    type HydratedLwGameState,
    type LocomotiveId
} from '@tabletop/locomotive-werks'
import { turnLines, type HistoryLine } from './describeAction.js'
import { historyRounds, type HistoryTurn } from './history.js'
import { OrderMark, type OrderEntry } from './sellingOrder.js'

// What the seat on the clock is doing, as the waiting box's NOW names it.
export enum WaitingFor {
    Developing = 'developing',
    BuyingCapacity = 'buyingCapacity',
    FirstSale = 'firstSale'
}

export type PreviewPrice = { locomotiveId: LocomotiveId; cost: number }
export type PreviewSale = { locomotiveId: LocomotiveId; income: number }

// The viewer's options as the state stands: the locomotives they can afford to develop, or the
// werks they can buy a unit in, the cheapest upgrade, and under Buy and Ship the sales they could
// make.
export type WaitingPreview = {
    develop: PreviewPrice[]
    buys: PreviewPrice[]
    upgradeFrom?: number
    sales: PreviewSale[]
}

// Someone else's turn in Development, Production Capacity or Capacity & First Sale, as the viewer
// waits for theirs: who acts and what they are doing; each confirmed move of the phase so far, as
// History tells it; the viewer's place in Player Order (none once they have played, or while the
// engine would pass them over, `passes`); and a preview of their options. `asItStands` marks what
// an earlier player can still change in a turn still to come: the locomotives open to develop, and
// the sales. A seat with no turn left has no preview and nothing as it stands.
export type WaitingTurn = {
    actorId: string
    phase: PhaseName
    doing: WaitingFor
    moves: HistoryTurn[]
    place?: { next: boolean; seat: number }
    passes: boolean
    preview: WaitingPreview
    asItStands: { options: boolean; sales: boolean }
}

const PHASES: readonly string[] = [
    PhaseName.Development,
    PhaseName.ProductionCapacity,
    PhaseName.CapacityAndFirstShipment
]

function isWaitingPhase(name: string | undefined): name is PhaseName {
    return name !== undefined && PHASES.includes(name)
}

// The confirmed moves of the phase in progress, one per player turn, from History's grouping.
function phaseMoves(
    state: HydratedLwGameState,
    actions: readonly GameAction[],
    phase: PhaseName
): HistoryTurn[] {
    const round = historyRounds(
        actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0)),
        state.roundManager.series,
        state.phaseManager.series
    ).findLast((candidate) => candidate.number === state.round())
    return (round?.entries ?? []).filter(
        (entry): entry is HistoryTurn => entry.kind === 'turn' && entry.phase === phase
    )
}

// A turn in which the seat chose nothing: it developed nothing, or bought nothing and (under Buy
// and Ship) then had nothing to sell. A purchase list emptied by automatic selling is a choice.
function choseNothing(turn: HistoryTurn): boolean {
    const [first, second, ...more] = turn.items
    if (first?.kind !== 'action' || more.length > 0) {
        return false
    }
    const action = first.action
    const nothing =
        isPassDevelopment(action) ||
        (isExpandCapacity(action) && action.purchases.length === 0 && !action.autoShip)
    return (
        nothing &&
        (second === undefined ||
            (second.kind === 'passOver' && second.passOver.reason === PassOverReason.NothingToSell))
    )
}

const PASSED: HistoryLine = { text: ['Passed'], quiet: true }

// THIS PHASE's lines for one turn: History's, except that a seat which chose nothing reads
// Passed, as the Player Order strip marks it, where History says what it did not do.
export function waitingLines(turn: HistoryTurn): HistoryLine[] {
    return choseNothing(turn) ? [PASSED] : turnLines(turn)
}

function preview(
    state: HydratedLwGameState,
    viewerId: string,
    developing: boolean,
    buyAndShip: boolean
): WaitingPreview {
    if (developing) {
        return {
            develop: state
                .developOptions(viewerId)
                .filter((option) => option.affordable)
                .map((option) => ({
                    locomotiveId: option.locomotive.id,
                    cost: option.locomotive.developmentCost
                })),
            buys: [],
            sales: []
        }
    }
    const plants = state.getPlayerState(viewerId).plants
    const upgrades = plants.flatMap((from) =>
        plants
            .filter((to) => state.canShift(viewerId, from.locomotiveId, to.locomotiveId, 1))
            .map((to) => state.shiftCost(from.locomotiveId, to.locomotiveId))
    )
    return {
        develop: [],
        buys: plants
            .filter((plant) => state.canBuyCapacity(viewerId, plant.locomotiveId, 1))
            .map((plant) => ({
                locomotiveId: plant.locomotiveId,
                cost: locomotiveData(plant.locomotiveId).productionCost
            })),
        ...(upgrades.length > 0 ? { upgradeFrom: Math.min(...upgrades) } : {}),
        sales: buyAndShip
            ? state.shipments(viewerId).map((shipment) => ({
                  locomotiveId: shipment.locomotiveId,
                  income: shipment.income
              }))
            : []
    }
}

// The waiting box's content, or nothing outside those phases, when the viewer is not seated or
// is the one acting. Who has a turn ahead comes from the Player Order strip, which asks the engine.
export function waitingTurn(
    state: HydratedLwGameState,
    actions: readonly GameAction[],
    viewerId: string,
    buyAndShip: boolean,
    strip: readonly OrderEntry[]
): WaitingTurn | undefined {
    const phase = state.phaseManager.currentPhase?.name
    const actorId = state.turnManager.currentTurn()?.playerId
    if (
        !isWaitingPhase(phase) ||
        actorId === undefined ||
        actorId === viewerId ||
        !state.findPlayerState(viewerId)
    ) {
        return undefined
    }
    const developing = state.machineState === MachineState.Developing
    const doing = developing
        ? WaitingFor.Developing
        : state.machineState === MachineState.ExpandingCapacity
          ? WaitingFor.BuyingCapacity
          : state.machineState === MachineState.Shipping
            ? WaitingFor.FirstSale
            : undefined
    if (doing === undefined) {
        return undefined
    }
    const seat = strip.findIndex((entry) => entry.playerId === viewerId)
    const mark = strip[seat]?.mark
    const turnAhead = mark === OrderMark.Next || mark === OrderMark.Waiting
    return {
        actorId,
        phase,
        doing,
        moves: phaseMoves(state, actions, phase),
        ...(turnAhead ? { place: { next: mark === OrderMark.Next, seat: seat + 1 } } : {}),
        passes: mark === OrderMark.Passes,
        preview: turnAhead
            ? preview(state, viewerId, developing, buyAndShip)
            : { develop: [], buys: [], sales: [] },
        asItStands: {
            options: developing && turnAhead,
            sales: buyAndShip && turnAhead
        }
    }
}
