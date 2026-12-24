import {
    Capability,
    KOH_I_NOOR_COST,
    OUTREACH_REGIONS,
    PieceKind,
    REGIONS,
    RECRUIT_COST,
    costProblem,
    hidingCost,
    intruders,
    overheadPaid,
    rightmostDue,
    rupeeSources,
    sameMapUnit,
    slotOf,
    terrorRupees,
    withdrawable,
    type Headline,
    type HydratedPaxGameState,
    type MapUnit,
    type Region,
    type SpyPlace,
    type SpyRemoval,
    type TaskKind,
    type TaskOf
} from '@tabletop/pax-pamir'
import { copyOf, soleOf, spyPlaces, takingPlan, type TakingPlan } from './plans.js'
import { PressKind, latest, pressesOf, type Power, type Press } from './selection.js'

// What a capability in hand can be aimed at, and what it is aimed at so far.
export type PowerPlan = Power & {
    regions: Region[]
    cardIds: number[]
    region?: Region
    cardId?: number
    // Spies the Dungeon can take, with how many of a player's stand in one place.
    prey: { spy: SpyRemoval; count: number }[]
    // The owners of the cubes in the Dungeon, and whose is to go free.
    prisonerIds: string[]
    prisonerId?: string
    cost: number
    terror?: TerrorPlan
}

export type TerrorPlan = {
    // Where the player's spies stand, one of which goes home.
    places: SpyPlace[]
    spy?: SpyPlace
    due: number
    taking: TakingPlan
}

function preyOf(state: HydratedPaxGameState, playerId: string): PowerPlan['prey'] {
    const cardIds = new Set(intruders(state, playerId).map(({ card }) => card.cardId))
    const prey: PowerPlan['prey'] = []
    for (const cardId of cardIds) {
        for (const spy of state.tableauCard(cardId).spies) {
            if (spy.playerId === playerId) continue
            const known = prey.find(
                (each) =>
                    each.spy.cardId === cardId &&
                    each.spy.playerId === spy.playerId &&
                    each.spy.post === spy.post
            )
            if (known) known.count += 1
            else prey.push({ spy: { cardId, playerId: spy.playerId, post: spy.post }, count: 1 })
        }
    }
    return prey
}

function terrorPlan(
    state: HydratedPaxGameState,
    playerId: string,
    presses: readonly Press[]
): TerrorPlan {
    const places = spyPlaces(state, playerId)
    const { cardIds, playerIds } = rupeeSources(state, playerId)
    const due = terrorRupees(state, playerId)
    const available = [
        ...playerIds.map((id) => ({
            source: { playerId: id },
            rupees: state.getPlayerState(id).rupees
        })),
        ...cardIds.map((cardId) => ({
            source: { cardId },
            rupees: slotOf(state.market, cardId)?.card.rupees ?? 0
        }))
    ]
    const spy = latest(presses, PressKind.PickSpy)?.place ?? soleOf(places)
    return { places, ...(spy ? { spy } : {}), due, taking: takingPlan(available, due, presses) }
}

export function powerPlan(
    state: HydratedPaxGameState,
    playerId: string,
    power: Power,
    presses: readonly Press[]
): PowerPlan {
    const player = state.getPlayerState(playerId)
    const region = latest(presses, PressKind.Region)?.region
    const cardId = latest(presses, PressKind.Card)?.cardId
    const mine = player.tableau.map((card) => card.cardId)
    const plan: PowerPlan = {
        ...power,
        regions: [],
        cardIds: [],
        prey: [],
        prisonerIds: [],
        cost: 0,
        ...(region === undefined ? {} : { region }),
        ...(cardId === undefined ? {} : { cardId })
    }
    if (power.release) {
        const prisonerIds = [...new Set(player.prisoners ?? [])]
        const prisonerId = latest(presses, PressKind.Player)?.playerId ?? soleOf(prisonerIds)
        return {
            ...plan,
            prisonerIds,
            cardIds: prisonerId === undefined ? [] : mine,
            ...(prisonerId === undefined ? {} : { prisonerId })
        }
    }
    switch (power.capability) {
        case Capability.Conscription:
            return { ...plan, regions: REGIONS.filter((each) => state.tribes(each, playerId) > 0) }
        case Capability.GhilzaiOutreach:
            return {
                ...plan,
                regions: [...OUTREACH_REGIONS],
                cost: region === undefined ? 0 : RECRUIT_COST
            }
        case Capability.SpyRecruiter:
            return { ...plan, cardIds: mine, cost: cardId === undefined ? 0 : RECRUIT_COST }
        case Capability.Hiding:
            return {
                ...plan,
                cardIds: mine.filter((id) => !costProblem(state, playerId, hidingCost(state, id))),
                cost: cardId === undefined ? 0 : hidingCost(state, cardId)
            }
        case Capability.Dungeon: {
            const prey = preyOf(state, playerId)
            return { ...plan, prey, cardIds: [...new Set(prey.map(({ spy }) => spy.cardId))] }
        }
        case Capability.TerrorTactics: {
            const terror = terrorPlan(state, playerId, presses)
            return { ...plan, terror, cardIds: terrorCards(terror) }
        }
        case Capability.KohINoor:
            return { ...plan, cost: KOH_I_NOOR_COST }
        default:
            return plan
    }
}

// First the card whose spy goes home, then the market cards that lose rupees.
function terrorCards({ spy, places, taking }: TerrorPlan): number[] {
    if (!spy) return places.map((place) => place.cardId)
    if (taking.left === 0) return []
    return taking.sources.flatMap(({ source, rupees }) =>
        'cardId' in source && rupees > 0 ? [source.cardId] : []
    )
}

// The table with the spy gone home and the rupees chosen so far gone.
export function terrorState(
    state: HydratedPaxGameState,
    playerId: string,
    { spy, taking }: TerrorPlan
): HydratedPaxGameState {
    const after = copyOf(state)
    if (spy) after.removeSpy(spy.cardId, playerId, spy.post)
    for (const { playerId: loserId, cardId, rupees } of taking.takings) {
        if (loserId !== undefined) after.getPlayerState(loserId).rupees -= rupees
        const slot = cardId === undefined ? undefined : slotOf(after.market, cardId)
        if (slot) slot.card.rupees -= rupees
    }
    return after
}

export type WithdrawPlan = {
    headline: Headline
    units: MapUnit[]
    left: number
    // The units still to choose from, with how many stand together.
    standing: { unit: MapUnit; count: number }[]
    state: HydratedPaxGameState
}

export function withdrawPlan(
    state: HydratedPaxGameState,
    task: TaskOf<TaskKind.Withdraw>,
    presses: readonly Press[]
): WithdrawPlan {
    const units = pressesOf(presses, PressKind.Withdraw).map(({ unit }) => unit)
    const left = task.count - units.length
    const after = copyOf(state)
    for (const unit of units) {
        if (unit.kind === PieceKind.Army) after.addArmies(unit.region, unit.empire, -1)
        else if (unit.kind === PieceKind.Road) after.addRoads(unit.connection, unit.empire, -1)
        else after.addTribes(unit.region, unit.playerId, -1)
    }
    const standing = withdrawable(state, task)
        .map(({ unit, count }) => ({
            unit,
            count: count - units.filter((each) => sameMapUnit(each, unit)).length
        }))
        .filter(({ count }) => left > 0 && count > 0)
    return { headline: task.cardId, units, left, standing, state: after }
}

export type OverheadPlan = {
    count: number
    held: Capability[]
    kept: Capability[]
    // The market cards of which the player chooses one for the last rupee.
    payees: number[]
    payeeId?: number
}

export function overheadPlan(
    state: HydratedPaxGameState,
    playerId: string,
    presses: readonly Press[]
): OverheadPlan {
    const held = (state.getPlayerState(playerId).capabilities ?? []).map(({ cardId }) => cardId)
    const count = overheadPaid(state, playerId)
    const chosen = pressesOf(presses, PressKind.Keep).reduce<Capability[]>(
        (kept, { capability }) =>
            kept.includes(capability)
                ? kept.filter((each) => each !== capability)
                : [...kept, capability],
        []
    )
    const payees = rightmostDue(state.market, count).either
    const payeeId = payees.find((id) => id === latest(presses, PressKind.Payee)?.cardId)
    return {
        count,
        held,
        kept: count === held.length ? held : chosen,
        payees,
        ...(payeeId === undefined ? {} : { payeeId })
    }
}
