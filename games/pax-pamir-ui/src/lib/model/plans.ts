import {
    BAGGAGE_COST,
    actingRank,
    Empire,
    CONSOLIDATE_COST_PER_UNIT,
    PieceKind,
    SpyPost,
    TargetKind,
    availableTargets,
    baggageDue,
    battleGroup,
    cardDefinition,
    collectTakings,
    consolidatePlaces,
    defensesOf,
    fightersIn,
    hasFavor,
    hasIntel,
    hasSpyOn,
    isUnscathed,
    connectionBetween,
    costProblem,
    mayBoost,
    moveSpy,
    musteringRegions,
    needsBaggage,
    neighborsOf,
    possibleDefenders,
    rightmostDue,
    samePiece,
    standUnit,
    sameSpyPlace,
    strike,
    strikesBack,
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
    type TravelLeg,
    type Unit
} from '@tabletop/pax-pamir'
import { PressKind, latest, pressesOf, type Press, type RupeeSource } from './selection.js'

export function copyOf(state: HydratedPaxGameState): HydratedPaxGameState {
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

export function takingPlan(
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
    rank: number,
    presses: readonly Press[]
): TakingPlan {
    const available = state.market
        .flat()
        .flatMap((card) =>
            card !== null && card.rupees > 0
                ? [{ source: { cardId: card.cardId }, rupees: card.rupees }]
                : []
        )
    return takingPlan(available, rank, presses)
}

export function taxPlan(
    state: HydratedPaxGameState,
    playerId: string,
    { cardId, rank }: { cardId: number; rank: number },
    presses: readonly Press[]
): TakingPlan {
    const { players, cards } = taxBase(state, playerId, cardDefinition(cardId).region)
    const available = [
        ...players.map((each) => ({
            source: { playerId: each.playerId },
            rupees: each.rupees
        })),
        ...cards.map((each) => ({ source: { cardId: each.cardId }, rupees: each.rupees }))
    ]
    return takingPlan(available, rank, presses)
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
    // Tribes that fight as armies do can march with them.
    mostTribes: number
    tribes: number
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
    // Units of the player's side that fall for them.
    losses: number
    // How many of them are tribes, and how few or many could be.
    tribeLosses: { least: number; most: number; chosen: number }
    available: Target[]
}

export function campaignPlan(
    state: HydratedPaxGameState,
    playerId: string,
    { cardId, badal = 0 }: { cardId: number; badal?: number },
    favors: boolean,
    presses: readonly Press[]
): CampaignPlan {
    const player = state.getPlayerState(playerId)
    const empire = player.empire()
    const rank = state.rankOf(cardId)
    const musters = musteringRegions(state, player)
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
    const mostTribes = from === undefined ? 0 : fightersIn(state, player, from)
    const after = presses.slice(since)
    const armies = to === undefined ? 0 : (latest(after, PressKind.Armies)?.armies ?? most)
    // Tribes march only when told to, unless there is nothing else to send.
    const tribes =
        to === undefined
            ? 0
            : (latest(after, PressKind.Tribes)?.tribes ?? (most === 0 ? mostTribes : 0))
    const cheap = hasFavor(state, playerId, Empire.Afghan, favors)
    const paysBaggage =
        from !== undefined && to !== undefined && needsBaggage(state, empire, from, to)
    const baggage = paysBaggage ? (cheap ? 1 : BAGGAGE_COST) : 0
    const baggageProblem = baggage > 0 ? costProblem(state, playerId, baggage) : undefined
    // The baggage is paid before the attack, and can cost the rupee or the Favor that raises it.
    const marched = copyOf(state)
    const purse = marched.getPlayerState(playerId)
    if (!baggageProblem) purse.rupees -= baggage
    const boostable = mayBoost(marched, purse, cardId, favors, badal)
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
    let losses = 0
    if (place !== undefined && defender !== undefined && from !== undefined) {
        const hits = actingRank(state, cardId, badal) + (boosted ? 1 : 0)
        battle = {
            attackers: battleGroup(state, player, { from, ...(to ? { to, armies, tribes } : {}) }),
            hits,
            defenses: defensesOf(state, place, defender),
            intel: hasIntel(state, playerId, place),
            unscathed: isUnscathed(player, hits)
        }
        const chosenAt = after.findLastIndex((press) => press.kind === PressKind.Foe)
        for (const { target } of pressesOf(after.slice(chosenAt + 1), PressKind.Strike)) {
            if (!availableTargets(battle).some((each) => sameTarget(each, target))) continue
            if (strikesBack(battle, target)) losses += 1
            battle = strike(battle, target)
            targets.push(target)
        }
    }
    const available = battle ? availableTargets(battle) : []
    // Badal tokens are spent only on units eliminated, so without more of those the campaign keeps
    // the rank of its card.
    if (battle && losses > 0 && targets.length <= rank && isUnscathed(player, rank)) {
        battle = { ...battle, attackers: battle.attackers + losses }
        losses = 0
    }
    const { armies: standing, tribes: fighting } =
        battle === undefined || place === undefined
            ? { armies: 0, tribes: 0 }
            : to === undefined
              ? { armies: most, tribes: mostTribes }
              : {
                    armies: state.armies(to, empire) + armies,
                    tribes: fightersIn(state, player, to) + tribes
                }
    const least = Math.max(0, losses - standing)
    const mostLost = Math.min(losses, fighting)
    const told = latest(after, PressKind.TribesLost)?.tribes ?? least
    return {
        empire,
        musters,
        reachable: from === undefined ? [] : neighborsOf(from),
        most,
        armies,
        mostTribes,
        tribes,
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
        losses,
        tribeLosses: {
            least,
            most: mostLost,
            chosen: Math.min(Math.max(told, least), mostLost)
        },
        available
    }
}

export type ConsolidatePlan = {
    region: Region
    units: Unit[]
    left: number
    cost: number
    // Every place a unit can go, with how many are bought for it.
    places: { unit: Unit; bought: number }[]
    // Why no further unit can be bought.
    problem?: string
    // The market cards of which the player chooses one for the last rupee.
    payees: number[]
    payeeId?: number
    state: HydratedPaxGameState
}

export function consolidatePlan(
    state: HydratedPaxGameState,
    playerId: string,
    { rank, wazir: region }: { rank: number; wazir: Region },
    presses: readonly Press[]
): ConsolidatePlan {
    const units = pressesOf(presses, PressKind.Unit).map(({ unit }) => unit)
    const left = rank - units.length
    const cost = units.length * CONSOLIDATE_COST_PER_UNIT
    const problem =
        left === 0
            ? 'That is a unit for every star of the card'
            : costProblem(state, playerId, cost + CONSOLIDATE_COST_PER_UNIT)
    const payees = rightmostDue(state.market, cost).either
    // Another unit moves the last rupee along, so only a choice made since the last one counts.
    const since = presses.findLastIndex((press) => press.kind === PressKind.Unit)
    const chosen = latest(presses.slice(since + 1), PressKind.Payee)?.cardId
    const payeeId = payees.find((id) => id === chosen)
    const after = copyOf(state)
    const empire = after.getPlayerState(playerId).empire()
    for (const unit of units) {
        const cylinder = unit.kind === PieceKind.Army || unit.kind === PieceKind.Road
        const supply = cylinder ? after.cylindersLeft(empire) : after.cubesLeft(playerId)
        // Which unit moves when none is left is chosen once they are paid for.
        if (supply > 0) standUnit(after, playerId, unit)
    }
    return {
        region,
        units,
        left,
        cost,
        places: consolidatePlaces(state, region).map((unit) => ({
            unit,
            bought: units.filter((each) => samePiece(each, unit)).length
        })),
        ...(problem ? { problem } : {}),
        payees,
        ...(payeeId === undefined ? {} : { payeeId }),
        state: after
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
    playerId: string,
    {
        empire,
        from,
        to,
        armies,
        tribes,
        place,
        defender,
        targets,
        losses,
        tribeLosses
    }: CampaignPlan
): HydratedPaxGameState {
    const after = copyOf(state)
    if (from !== undefined && to !== undefined) {
        after.addArmies(from, empire, -armies)
        after.addArmies(to, empire, armies)
        after.addTribes(from, playerId, -tribes)
        after.addTribes(to, playerId, tribes)
    }
    if (place === undefined || defender === undefined) return after
    for (const target of targets) {
        if (target.kind === TargetKind.Army) after.addArmies(place, defender, -1)
        else if (target.kind === TargetKind.Tribe) after.addTribes(place, target.playerId, -1)
        else after.addRoads(target.connection, defender, -1)
    }
    after.addArmies(place, empire, tribeLosses.chosen - losses)
    after.addTribes(place, playerId, -tribeLosses.chosen)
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
