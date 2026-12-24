import {
    BAGGAGE_COST,
    Empire,
    SpyPost,
    TargetKind,
    availableTargets,
    baggageDue,
    battleGroup,
    cardDefinition,
    collectTakings,
    defensesOf,
    hasFavor,
    hasIntel,
    hasSpyOn,
    connectionBetween,
    costProblem,
    mayBoost,
    moveSpy,
    needsBaggage,
    neighborsOf,
    possibleDefenders,
    regionsWithArmies,
    sameSpyPlace,
    strike,
    taxBase,
    travelDestinations,
    HydratedPaxGameState,
    type Battle,
    type Region,
    type SpyPlace,
    type SpyRemoval,
    type Taking,
    type Target,
    type TravelDestination,
    type TravelLeg
} from '@tabletop/pax-pamir'
import { PressKind, latest, pressesOf, type Press, type RupeeSource } from './selection.js'

function copyOf(state: HydratedPaxGameState): HydratedPaxGameState {
    return new HydratedPaxGameState(state.dehydrate())
}

export function spyPlaces(state: HydratedPaxGameState, playerId: string): SpyPlace[] {
    const places: SpyPlace[] = []
    for (const { card, post } of state.spySeats(playerId)) {
        const place = { cardId: card.cardId, post }
        if (!places.some((known) => sameSpyPlace(known, place))) places.push(place)
    }
    return places
}

export type TravelPlan = {
    legs: TravelLeg[]
    stepsLeft: number
    // The table as it would stand after the legs so far.
    state: HydratedPaxGameState
    movable: SpyPlace[]
    held?: SpyPlace
    destinations: TravelDestination[]
}

export function travelPlan(
    state: HydratedPaxGameState,
    playerId: string,
    rank: number,
    presses: readonly Press[]
): TravelPlan {
    const after = copyOf(state)
    const legs: TravelLeg[] = []
    let stepsLeft = rank
    let held: SpyPlace | undefined
    const reach = (from: SpyPlace) => travelDestinations(after, playerId, from, stepsLeft)
    for (const press of presses) {
        if (press.kind === PressKind.PickSpy) {
            held = held && sameSpyPlace(held, press.place) ? undefined : press.place
        } else if (press.kind === PressKind.PostSpy && held) {
            const { place } = press
            const step = reach(held).find((destination) => sameSpyPlace(destination.place, place))
            if (!step) continue
            const leg = { from: held, to: place }
            moveSpy(after, playerId, leg)
            legs.push(leg)
            stepsLeft -= step.distance
            held = undefined
        }
    }
    const movable =
        stepsLeft > 0 ? spyPlaces(after, playerId).filter((place) => reach(place).length > 0) : []
    return {
        legs,
        stepsLeft,
        state: after,
        movable,
        ...(held ? { held } : {}),
        destinations: held ? reach(held) : []
    }
}

export type ExposurePlan = {
    removed: SpyRemoval[]
    left: number
    state: HydratedPaxGameState
    // Spies of other players on cards where the player has one, with how many stand there.
    exposed: { spy: SpyRemoval; count: number }[]
}

export function exposurePlan(
    state: HydratedPaxGameState,
    playerId: string,
    rank: number,
    presses: readonly Press[]
): ExposurePlan {
    const after = copyOf(state)
    const removed = pressesOf(presses, PressKind.ExposeSpy).map(({ spy }) => spy)
    for (const spy of removed) after.removeSpy(spy.cardId, spy.playerId, spy.post)
    const left = rank - removed.length
    const exposed: ExposurePlan['exposed'] = []
    for (const { cardId, spies } of after.players.flatMap((player) => player.tableau)) {
        if (left === 0 || !hasSpyOn(after, playerId, cardId)) continue
        for (const spy of spies.filter((each) => each.playerId !== playerId)) {
            const known = exposed.find(
                (each) =>
                    each.spy.cardId === cardId &&
                    each.spy.playerId === spy.playerId &&
                    each.spy.post === spy.post
            )
            if (known) known.count += 1
            else exposed.push({ spy: { cardId, ...spy }, count: 1 })
        }
    }
    return { removed, left, state: after, exposed }
}

export function sameSource(a: RupeeSource, b: RupeeSource): boolean {
    return 'cardId' in a
        ? 'cardId' in b && a.cardId === b.cardId
        : 'playerId' in b && a.playerId === b.playerId
}

export type TakingPlan = {
    takings: Taking[]
    taken: number
    left: number
    // Every source, with the rupees still there and those taken so far.
    sources: { source: RupeeSource; rupees: number; taken: number }[]
}

function takingPlan(
    available: { source: RupeeSource; rupees: number }[],
    rank: number,
    presses: readonly Press[]
): TakingPlan {
    const taken = pressesOf(presses, PressKind.Rupee)
    const sources = available.map(({ source, rupees }) => {
        const count = taken.filter((press) => sameSource(press.source, source)).length
        return { source, rupees: rupees - count, taken: count }
    })
    return {
        takings: sources
            .filter((each) => each.taken > 0)
            .map((each) => ({ ...each.source, rupees: each.taken })),
        taken: taken.length,
        left: rank - taken.length,
        sources
    }
}

export function commercePlan(
    state: HydratedPaxGameState,
    cardId: number,
    presses: readonly Press[]
): TakingPlan {
    const available = state.market
        .flat()
        .flatMap((card) =>
            card !== null && card.rupees > 0
                ? [{ source: { cardId: card.cardId }, rupees: card.rupees }]
                : []
        )
    return takingPlan(available, cardDefinition(cardId).rank, presses)
}

export function taxPlan(
    state: HydratedPaxGameState,
    playerId: string,
    cardId: number,
    presses: readonly Press[]
): TakingPlan {
    const card = cardDefinition(cardId)
    const { players, cards } = taxBase(state, playerId, card.region)
    const available = [
        ...players.map((each) => ({
            source: { playerId: each.playerId },
            rupees: each.rupees
        })),
        ...cards.map((each) => ({ source: { cardId: each.cardId }, rupees: each.rupees }))
    ]
    return takingPlan(available, card.rank, presses)
}

export type CampaignPlan = {
    empire: Empire
    from?: Region
    to?: Region
    // Regions the armies in hand may march to.
    reachable: Region[]
    musters: Region[]
    most: number
    armies: number
    baggage: number
    baggageProblem?: string
    // The market cards of which the player chooses one for the last rupee of baggage.
    payees: number[]
    payeeId?: number
    mayBoost: boolean
    boosted: boolean
    place?: Region
    defenders: Empire[]
    defender?: Empire
    battle?: Battle
    targets: Target[]
    available: Target[]
}

export function campaignPlan(
    state: HydratedPaxGameState,
    playerId: string,
    cardId: number,
    favors: boolean,
    presses: readonly Press[]
): CampaignPlan {
    const player = state.getPlayerState(playerId)
    const empire = player.empire()
    const musters = regionsWithArmies(state, empire)
    const only = musters.length === 1 ? musters[0] : undefined

    // Each region pressed starts the plan again from there, unless it is where the armies go.
    // Pressed again, a region is let go, so that the armies can set out from a neighbor of it.
    let from: Region | undefined = only
    let to: Region | undefined
    let since = 0
    presses.forEach((press, index) => {
        if (press.kind !== PressKind.Region) return
        const { region } = press
        const marches = from !== undefined && connectionBetween(from, region) !== undefined
        if (region === from && to === undefined) from = only
        else if (region === from || region === to) to = undefined
        else if (marches && to === undefined) to = region
        else if (musters.includes(region)) {
            from = region
            to = undefined
        } else if (marches) to = region
        since = index
    })
    const place = to ?? from
    const most = from === undefined ? 0 : state.armies(from, empire)
    const after = presses.slice(since)
    const armies = to === undefined ? 0 : (latest(after, PressKind.Armies)?.armies ?? most)
    const cheap = hasFavor(state, playerId, Empire.Afghan, favors)
    const paysBaggage =
        from !== undefined && to !== undefined && needsBaggage(state, empire, from, to)
    const baggage = paysBaggage ? (cheap ? 1 : BAGGAGE_COST) : 0
    const baggageProblem = baggage > 0 ? costProblem(state, playerId, baggage) : undefined
    // The baggage is paid before the attack, and can cost the rupee or the Favor that raises it.
    const marched = copyOf(state)
    const purse = marched.getPlayerState(playerId)
    if (!baggageProblem) purse.rupees -= baggage
    const boostable = mayBoost(marched, purse, cardId, favors)
    const boosted = boostable && latest(presses, PressKind.Boost)?.boosted === true
    const payees = paysBaggage && !baggageProblem ? baggageDue(state, cheap).either : []
    const payeeId = payees.find((id) => id === latest(after, PressKind.Payee)?.cardId)

    const defenders = place === undefined ? [] : possibleDefenders(state, place, empire)
    const chosen = latest(after, PressKind.Foe)?.empire
    const defender =
        chosen !== undefined && defenders.includes(chosen)
            ? chosen
            : defenders.length === 1
              ? defenders[0]
              : undefined
    let battle: Battle | undefined
    const targets: Target[] = []
    if (place !== undefined && defender !== undefined && from !== undefined) {
        battle = {
            attackers: battleGroup(state, empire, { from, ...(to ? { to, armies } : {}) }),
            hits: cardDefinition(cardId).rank + (boosted ? 1 : 0),
            defenses: defensesOf(state, place, defender),
            intel: hasIntel(state, playerId, place)
        }
        const chosenAt = after.findLastIndex((press) => press.kind === PressKind.Foe)
        for (const { target } of pressesOf(after.slice(chosenAt + 1), PressKind.Strike)) {
            if (!availableTargets(battle).some((each) => sameTarget(each, target))) continue
            battle = strike(battle, target)
            targets.push(target)
        }
    }
    return {
        empire,
        musters,
        reachable: from === undefined ? [] : neighborsOf(from),
        most,
        armies,
        baggage,
        ...(from !== undefined ? { from } : {}),
        ...(to !== undefined ? { to } : {}),
        ...(place !== undefined ? { place } : {}),
        ...(baggageProblem !== undefined ? { baggageProblem } : {}),
        payees,
        ...(payeeId !== undefined ? { payeeId } : {}),
        mayBoost: boostable,
        boosted,
        defenders,
        ...(defender !== undefined ? { defender } : {}),
        ...(battle ? { battle } : {}),
        targets,
        available: battle ? availableTargets(battle) : []
    }
}

// The table with the rupees chosen so far already in the player's purse.
export function takingState(
    state: HydratedPaxGameState,
    playerId: string,
    { takings }: TakingPlan
): HydratedPaxGameState {
    const after = copyOf(state)
    collectTakings(after, playerId, takings)
    return after
}

// The table as it would stand after the campaign as planned so far.
export function campaignState(
    state: HydratedPaxGameState,
    { empire, from, to, armies, place, defender, targets }: CampaignPlan
): HydratedPaxGameState {
    const after = copyOf(state)
    if (from !== undefined && to !== undefined) {
        after.addArmies(from, empire, -armies)
        after.addArmies(to, empire, armies)
    }
    if (place === undefined || defender === undefined) return after
    for (const target of targets) {
        if (target.kind === TargetKind.Army) {
            after.addArmies(place, defender, -1)
            after.addArmies(place, empire, -1)
        } else if (target.kind === TargetKind.Tribe) after.addTribes(place, target.playerId, -1)
        else after.addRoads(target.connection, defender, -1)
    }
    return after
}

export function sameTarget(a: Target, b: Target): boolean {
    switch (a.kind) {
        case TargetKind.Army:
            return b.kind === TargetKind.Army
        case TargetKind.Tribe:
            return b.kind === TargetKind.Tribe && a.playerId === b.playerId
        case TargetKind.Road:
            return b.kind === TargetKind.Road && a.connection === b.connection
    }
}

export function soleOf<Item>(items: readonly Item[]): Item | undefined {
    return items.length === 1 ? items[0] : undefined
}

// The one place on a card a spy could go, when there is no choice of band to make.
export function soleDestination(
    destinations: readonly TravelDestination[],
    cardId: number
): SpyPlace | undefined {
    return soleOf(destinations.filter(({ place }) => place.cardId === cardId))?.place
}

export const POST_ORDER: readonly SpyPost[] = [SpyPost.Patriot, SpyPost.Card, SpyPost.Prize]
