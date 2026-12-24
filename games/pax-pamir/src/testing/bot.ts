import { ActionSource, assertExists, type GameAction, type Prng } from '@tabletop/common'
import type { Taking } from '../actions/special.js'
import { Side } from '../actions/standard.js'
import { cardDefinition, isTopple } from '../components/cards.js'
import { Empire } from '../components/empires.js'
import { Mode, SpecialAction, UnitKind } from '../components/modes.js'
import { connectionsOf, neighborsOf } from '../components/regions.js'
import { GIFTS } from '../components/setup.js'
import { ActionType } from '../definition/actions.js'
import { rulesOf, type Rules } from '../definition/gameConfig.js'
import {
    cardsByMode,
    debtOptions,
    overthrowOptions,
    rupeeSources,
    sourcesFor
} from '../model/affairs.js'
import {
    BAGGAGE_COST,
    availableTargets,
    baggageDue,
    battleGroup,
    defensesOf,
    hasFavor,
    hasIntel,
    needsBaggage,
    possibleDefenders,
    regionsWithArmies,
    strike,
    type Battle,
    type Target
} from '../model/campaign.js'
import { askProblem, counterOfferProblem, offered } from '../model/deals.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { favorHolder, supremeEmpire } from '../model/influence.js'
import { buyProblem, playProblem } from '../model/limits.js'
import { marketSlots, rightmostDue, type Due } from '../model/market.js'
import type { HydratedPaxPlayerState } from '../model/playerState.js'
import {
    ASSASSINATION_COST,
    assassinationProblem,
    availableSpecials,
    bribeCost,
    bribeProblem,
    costProblem,
    giftProblem,
    type CardAction
} from '../model/specials.js'
import { AskKind, TaskKind, type Ask, type Task } from '../model/tasks.js'
import { taxBase } from '../model/tax.js'
import { travelDestinations } from '../model/travel.js'
import { mustAct } from '../model/turn.js'
import { MachineState } from '../definition/states.js'

type Fields = Record<string, unknown> & { type: ActionType }

function pick<T>(random: Prng, choices: readonly T[]): T {
    const choice = choices[random.randInt(choices.length)]
    assertExists(choice, 'There is something to choose from')
    return choice
}

function payee({ either }: Due, random: Prng): { payeeId?: number } {
    return either.length > 0 ? { payeeId: pick(random, either) } : {}
}

function takings(sources: readonly Taking[], rank: number, random: Prng): Taking[] {
    let left = rank
    const taken: Taking[] = []
    for (const source of sources.toSorted(() => random.random() - 0.5)) {
        const rupees = Math.min(left, source.rupees)
        if (rupees > 0) taken.push({ ...source, rupees })
        left -= rupees
    }
    return taken
}

function campaign(
    state: HydratedPaxGameState,
    player: HydratedPaxPlayerState,
    cardId: number,
    random: Prng,
    rules: Rules
): Fields | undefined {
    const empire = player.empire()
    const places = regionsWithArmies(state, empire)
    if (places.length === 0) return undefined
    const from = pick(random, places)
    const marches = random.random() < 0.5
    const to = marches ? pick(random, neighborsOf(from)) : undefined
    const armies = state.armies(from, empire)
    let paid = {}
    if (to !== undefined && needsBaggage(state, empire, from, to)) {
        if (costProblem(state, player.playerId, BAGGAGE_COST)) return undefined
        const favored = hasFavor(state, player.playerId, Empire.Afghan, rules.favors)
        paid = payee(baggageDue(state, favored), random)
    }
    const place = to ?? from
    const defenders = possibleDefenders(state, place, empire)
    const march = to === undefined ? {} : { to, armies, ...paid }
    if (defenders.length === 0) {
        return to === undefined ? undefined : { type: ActionType.Campaign, cardId, from, ...march }
    }
    const defender = pick(random, defenders)
    let battle: Battle = {
        attackers: battleGroup(state, empire, { from, ...march }),
        hits: cardDefinition(cardId).rank,
        defenses: defensesOf(state, place, defender),
        intel: hasIntel(state, player.playerId, place)
    }
    const targets: Target[] = []
    for (let options = availableTargets(battle); options.length > 0;) {
        const target = pick(random, options)
        targets.push(target)
        battle = strike(battle, target)
        options = availableTargets(battle)
    }
    return {
        type: ActionType.Campaign,
        cardId,
        from,
        ...march,
        ...(targets.length > 0 ? { defender, targets } : {})
    }
}

function special(
    state: HydratedPaxGameState,
    player: HydratedPaxPlayerState,
    { cardId, action }: CardAction,
    random: Prng,
    rules: Rules
): Fields | undefined {
    const { playerId } = player
    const { rank, region } = cardDefinition(cardId)
    const spies = state.spySeats(playerId)
    const spiedOn = [...new Set(spies.map(({ card }) => card.cardId))]
    switch (action) {
        case SpecialAction.Campaign:
            return campaign(state, player, cardId, random, rules)
        case SpecialAction.Assassinate: {
            const targets = spiedOn.filter(
                (id) =>
                    !assassinationProblem(state, playerId, id) &&
                    state.ownerOf(id)?.playerId !== playerId
            )
            if (targets.length === 0) return undefined
            const targetId = pick(random, targets)
            const { prize } = cardDefinition(targetId)
            const takePrize =
                prize === player.loyalty || (prize !== undefined && random.random() < 0.2)
            return {
                type: ActionType.Assassinate,
                cardId,
                targetId,
                takePrize,
                ...payee(rightmostDue(state.market, ASSASSINATION_COST), random)
            }
        }
        case SpecialAction.Bribe: {
            const targets = spiedOn.filter((id) => !bribeProblem(state, playerId, id))
            if (targets.length === 0) return undefined
            const targetId = pick(random, targets)
            return {
                type: ActionType.Bribe,
                cardId,
                targetId,
                side: Side.Left,
                ...payee(rightmostDue(state.market, bribeCost(targetId)), random)
            }
        }
        case SpecialAction.CounterEspionage: {
            const removed = spiedOn
                .flatMap((id) =>
                    state
                        .tableauCard(id)
                        .spies.filter((spy) => spy.playerId !== playerId)
                        .map((spy) => ({ cardId: id, playerId: spy.playerId, post: spy.post }))
                )
                .slice(0, rank)
            if (removed.length === 0) return undefined
            return { type: ActionType.CounterEspionage, cardId, removed }
        }
        case SpecialAction.Travel: {
            if (spies.length === 0) return undefined
            const { card, post } = pick(random, spies)
            const from = { cardId: card.cardId, post }
            const destinations = travelDestinations(state, playerId, from, rank)
            if (destinations.length === 0) return undefined
            const to = pick(random, destinations).place
            return { type: ActionType.Travel, cardId, legs: [{ from, to }] }
        }
        case SpecialAction.Tax: {
            const base = taxBase(state, playerId, region)
            const taken = takings([...base.players, ...base.cards], rank, random)
            return taken.length > 0 ? { type: ActionType.Tax, cardId, takings: taken } : undefined
        }
        case SpecialAction.Commerce: {
            const sources = marketSlots(state.market)
                .filter(({ card }) => card.rupees > 0)
                .map(({ card }) => ({ cardId: card.cardId, rupees: card.rupees }))
            const taken = takings(sources, rank, random)
            return taken.length > 0
                ? { type: ActionType.Commerce, cardId, takings: taken }
                : undefined
        }
        case SpecialAction.Gift: {
            const gift = GIFTS.find((cost) => !giftProblem(state, playerId, cost))
            if (gift !== undefined) {
                const due = rightmostDue(state.market, gift)
                return { type: ActionType.BuyGift, cardId, gift, ...payee(due, random) }
            }
            if (player.rupees === 0 || random.random() < 0.7) return undefined
            const receiverId = pick(
                random,
                state.playersAfter(playerId).filter((id) => id !== playerId)
            )
            return { type: ActionType.GiveRupees, cardId, receiverId, rupees: 1 }
        }
    }
}

function request(state: HydratedPaxGameState, playerId: string, random: Prng): Fields | undefined {
    const [offer] = state.turn.offers
    if (offer && random.random() < 0.5) return { type: ActionType.DeclineOffer, ask: offer }
    const others = state.playersAfter(playerId).filter((id) => id !== playerId)
    const owner = state.getPlayerState(pick(random, others))
    const { region } = cardDefinition(
        pick(
            random,
            state.market
                .flat()
                .flatMap((card) => (card && !isTopple(card.cardId) ? [card.cardId] : []))
                .concat(1)
        )
    )
    const asks: Ask[] = [
        ...state.turn.offers,
        ...owner.hand.map((cardId): Ask => ({
            kind: AskKind.Card,
            playerId: owner.playerId,
            cardId,
            rupees: 1
        })),
        { kind: AskKind.Toll, playerId: owner.playerId, region, rupees: 0 },
        { kind: AskKind.Intel, playerId: owner.playerId, region }
    ]
    const ask = asks.find((candidate) => !askProblem(state, playerId, candidate))
    return ask ? { type: ActionType.AskPlayer, ask } : undefined
}

function wantsTopple(
    state: HydratedPaxGameState,
    player: HydratedPaxPlayerState,
    rules: Rules
): boolean {
    const empire = supremeEmpire(state)
    if (empire === undefined) return state.players.length * 6 < state.actionCount % 60
    return !rules.favors || favorHolder(state, empire)?.playerId === player.playerId
}

// The special action a player has to take with nothing else left, to as little effect as it can have.
function forced(state: HydratedPaxGameState, player: HydratedPaxPlayerState, random: Prng): Fields {
    const { playerId } = player
    const { cardId, action } = pick(random, availableSpecials(state, playerId))
    const targetsOf = (problem: typeof bribeProblem) =>
        state
            .spySeats(playerId)
            .map(({ card }) => card.cardId)
            .filter((targetId) => !problem(state, playerId, targetId))
    switch (action) {
        case SpecialAction.Campaign:
            return { type: ActionType.Campaign, cardId }
        case SpecialAction.CounterEspionage:
            return { type: ActionType.CounterEspionage, cardId, removed: [] }
        case SpecialAction.Travel:
            return { type: ActionType.Travel, cardId, legs: [] }
        case SpecialAction.Tax:
            return { type: ActionType.Tax, cardId, takings: [] }
        case SpecialAction.Commerce:
            return { type: ActionType.Commerce, cardId, takings: [] }
        case SpecialAction.Gift: {
            const [receiverId] = state.playersAfter(playerId)
            return { type: ActionType.GiveRupees, cardId, receiverId, rupees: 1 }
        }
        case SpecialAction.Bribe: {
            const targetId = pick(random, targetsOf(bribeProblem))
            const due = rightmostDue(state.market, bribeCost(targetId))
            const paid = payee(due, random)
            return { type: ActionType.Bribe, cardId, targetId, side: Side.Left, ...paid }
        }
        case SpecialAction.Assassinate: {
            const targetId = pick(random, targetsOf(assassinationProblem))
            const paid = payee(rightmostDue(state.market, ASSASSINATION_COST), random)
            return { type: ActionType.Assassinate, cardId, targetId, takePrize: false, ...paid }
        }
    }
}

function turn(
    state: HydratedPaxGameState,
    player: HydratedPaxPlayerState,
    random: Prng,
    rules: Rules
): Fields {
    const { playerId } = player
    const buys = marketSlots(state.market)
        .map(({ card }) => card.cardId)
        .filter((cardId) => !buyProblem(state, playerId, cardId))
    const topple = buys.find(isTopple)
    if (topple !== undefined && wantsTopple(state, player, rules)) {
        return { type: ActionType.BuyCard, cardId: topple }
    }
    if (random.random() < 0.05) {
        const asked = request(state, playerId, random)
        if (asked) return asked
    }
    const specials = availableSpecials(state, playerId)
        .toSorted(() => random.random() - 0.5)
        .filter(() => random.random() < 0.8)
    for (const choice of specials) {
        const fields = special(state, player, choice, random, rules)
        if (fields) return fields
    }
    const plays = player.hand.filter((cardId) => !playProblem(state, playerId, cardId))
    if (plays.length > 0 && random.random() < 0.95) {
        const side = random.random() < 0.5 ? Side.Left : Side.Right
        return { type: ActionType.PlayCard, cardId: pick(random, plays), side }
    }
    const cards = buys.filter((cardId) => !isTopple(cardId))
    if (cards.length > 0) return { type: ActionType.BuyCard, cardId: pick(random, cards) }
    if (!mustAct(state, playerId)) return { type: ActionType.EndTurn }
    if (player.hand.length > 0) {
        return { type: ActionType.DiscardCard, cardId: pick(random, player.hand) }
    }
    if (buys.length > 0) return { type: ActionType.BuyCard, cardId: pick(random, buys) }
    return forced(state, player, random)
}

function settle(
    state: HydratedPaxGameState,
    player: HydratedPaxPlayerState,
    task: Task,
    random: Prng
): Fields {
    switch (task.kind) {
        case TaskKind.Place: {
            const sources = sourcesFor(state, task)
            return {
                type: ActionType.PlaceUnit,
                ...(sources.length > 0 ? { moved: pick(random, sources) } : {}),
                ...(task.unit === UnitKind.Road
                    ? {
                          connection: pick(
                              random,
                              connectionsOf(cardDefinition(task.cardId).region)
                          )
                      }
                    : {})
            }
        }
        case TaskKind.PlaceGift:
            return { type: ActionType.PlaceUnit, moved: pick(random, sourcesFor(state, task)) }
        case TaskKind.Debt:
            return {
                type: ActionType.PayDebt,
                piece: pick(random, debtOptions(state, player.playerId))
            }
        case TaskKind.Overthrow:
            return {
                type: ActionType.LoseMinister,
                cardId: pick(random, overthrowOptions(state, task))
            }
        case TaskKind.Rupee: {
            const { cardIds, playerIds } = rupeeSources(state, player.playerId)
            return cardIds.length > 0
                ? { type: ActionType.TakeRupee, fromCardId: pick(random, cardIds) }
                : { type: ActionType.TakeRupee, fromPlayerId: pick(random, playerIds) }
        }
        case TaskKind.Keep:
            return {
                type: ActionType.KeepCards,
                cardIds: [...cardsByMode(player).values()].flatMap((cards) =>
                    cards.length > 0 ? [pick(random, cards)] : []
                )
            }
        case TaskKind.Shed:
            return {
                type: ActionType.ShedHand,
                cardIds: player.hand.filter(() => random.random() < 0.3)
            }
        case TaskKind.Trim: {
            const cards = player.tableau.map(({ cardId }) => cardId)
            const kept = cards.filter((cardId) => cardDefinition(cardId).mode !== Mode.Political)
            return {
                type: ActionType.TrimTableau,
                cardId: pick(random, kept.length > 0 ? kept : cards)
            }
        }
        case TaskKind.Answer: {
            const mood = random.random()
            const asking = offered(task.ask) + 1
            const counters = mood > 0.7 && !counterOfferProblem(state, task.ask, asking)
            return {
                type: ActionType.AnswerPlayer,
                agreed: mood < 0.5,
                ...(counters ? { asking } : {})
            }
        }
        default:
            throw new Error(`Nobody chooses anything for ${task.kind}`)
    }
}

function choose(state: HydratedPaxGameState, playerId: string, random: Prng, rules: Rules): Fields {
    const player = state.getPlayerState(playerId)
    if (state.machineState === MachineState.ChoosingLoyalty) {
        return { type: ActionType.ChooseLoyalty, empire: pick(random, player.loyaltyChoices()) }
    }
    const [task] = state.tasks
    return task ? settle(state, player, task, random) : turn(state, player, random, rules)
}

// Plays legally and with a little sense, enough to take a game to its end.
export function botAction(
    state: HydratedPaxGameState,
    playerId: string,
    random: Prng,
    rules: Rules = rulesOf(undefined)
): GameAction {
    return {
        id: `bot-${state.actionCount}`,
        gameId: state.gameId,
        source: ActionSource.User,
        playerId,
        ...choose(state, playerId, random, rules)
    }
}
