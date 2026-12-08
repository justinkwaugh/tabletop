import {
    clearStagedSelectionAtOrAfter,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import type { CapacityPurchase, LocomotiveId } from '@tabletop/locomotive-werks'

// Production Capacity: the units the player means to add or upgrade, one press at a time. Done
// buying submits them. A step without `from` adds a unit; one with `from` moves a unit up.
export type CapacityStep = { locomotiveId: LocomotiveId; from?: LocomotiveId }

export function sameStep(a: CapacityStep, b: CapacityStep): boolean {
    return a.locomotiveId === b.locomotiveId && a.from === b.from
}

// The steps, the automatic shipping tick and, under Buy and Ship, going on to selling share one
// stage, so Undo takes back presses of any of them in the order they were made. The werk an
// upgrade moves from, picked before its target, is the stage after it: Undo takes the pick back
// first, and any press of the plan puts it down.
export type CapacityPlan = { steps: CapacityStep[]; autoShip: boolean; onToSelling?: boolean }

export type CapacitySelectionValues = {
    plan: CapacityPlan
    from: LocomotiveId
}

export type CapacitySelection = StagedSelectionState<CapacitySelectionValues>

export const CapacityStageOrder = [
    'plan',
    'from'
] as const satisfies readonly (keyof CapacitySelectionValues)[]

const EMPTY_PLAN: CapacityPlan = { steps: [], autoShip: false }

export function capacityPlan(selection: CapacitySelection): CapacityPlan {
    return selection.plan?.value ?? EMPTY_PLAN
}

function pushPlan(selection: CapacitySelection, plan: CapacityPlan) {
    return pushStagedSelectionValue<CapacitySelectionValues, 'plan'>(
        selection,
        CapacityStageOrder,
        'plan',
        plan
    )
}

export function addCapacityStep(selection: CapacitySelection, step: CapacityStep) {
    const plan = capacityPlan(selection)
    return pushPlan(selection, { ...plan, steps: [...plan.steps, step] })
}

export function setAutoShip(selection: CapacitySelection, autoShip: boolean) {
    return pushPlan(selection, { ...capacityPlan(selection), autoShip })
}

// Under Buy and Ship: the plan is made and the turn has gone on to selling, before anything is sent.
export function goOnToSelling(selection: CapacitySelection) {
    return pushPlan(selection, { ...capacityPlan(selection), onToSelling: true })
}

export function upgradeSource(selection: CapacitySelection): LocomotiveId | undefined {
    return selection.from?.value
}

export function chooseUpgradeSource(selection: CapacitySelection, from: LocomotiveId) {
    return setStagedSelectionValue(selection, CapacityStageOrder, 'from', from, 'manual')
}

export function clearUpgradeSource(selection: CapacitySelection) {
    return clearStagedSelectionAtOrAfter(selection, CapacityStageOrder, 'from')
}

// Runs of the same step become one purchase, in the order they were planned.
export function mergeCapacitySteps(steps: readonly CapacityStep[]): CapacityPurchase[] {
    const purchases: CapacityPurchase[] = []
    for (const step of steps) {
        const last = purchases.at(-1)
        if (last && sameStep(last, step)) {
            last.units += 1
        } else {
            purchases.push({ ...step, units: 1 })
        }
    }
    return purchases
}

// Locomotive Development: the locomotive chosen on the board, waiting for Develop to be pressed.
export type DevelopSelectionValues = {
    locomotive: LocomotiveId
}

export type DevelopSelection = StagedSelectionState<DevelopSelectionValues>

export const DevelopStageOrder = [
    'locomotive'
] as const satisfies readonly (keyof DevelopSelectionValues)[]

export function chooseLocomotive(selection: DevelopSelection, locomotive: LocomotiveId) {
    return setStagedSelectionValue(selection, DevelopStageOrder, 'locomotive', locomotive, 'manual')
}

// A selling turn: the locomotives the player keeps back and whether their later selling turns
// are taken for them. Both share one stage, so Undo takes back presses of either in order.
export type SaleChoice = { held: LocomotiveId[]; autoShip: boolean }

export type ShipSelectionValues = {
    plan: SaleChoice
}

export type ShipSelection = StagedSelectionState<ShipSelectionValues>

export const ShipStageOrder = ['plan'] as const satisfies readonly (keyof ShipSelectionValues)[]

const EMPTY_SALE: SaleChoice = { held: [], autoShip: false }

export function saleChoice(selection: ShipSelection): SaleChoice {
    return selection.plan?.value ?? EMPTY_SALE
}

function pushSale(selection: ShipSelection, plan: SaleChoice) {
    return pushStagedSelectionValue<ShipSelectionValues, 'plan'>(
        selection,
        ShipStageOrder,
        'plan',
        plan
    )
}

export function toggleHeld(selection: ShipSelection, locomotiveId: LocomotiveId) {
    const plan = saleChoice(selection)
    const held = plan.held.includes(locomotiveId)
        ? plan.held.filter((candidate) => candidate !== locomotiveId)
        : [...plan.held, locomotiveId]
    return pushSale(selection, { ...plan, held })
}

export function setSaleAutoShip(selection: ShipSelection, autoShip: boolean) {
    return pushSale(selection, { ...saleChoice(selection), autoShip })
}
