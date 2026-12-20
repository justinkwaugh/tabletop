import { ActionSource, type GameAction, type Prng } from '@tabletop/common'
import {
    chooseSpecialistBlock,
    godBlock,
    grantedTechnology,
    pricingRight,
    sunMonuments,
    useSpecialistBlock
} from '../actions/cards.js'
import { openStartCells } from '../actions/setup.js'
import { PRICES } from '../components/craftsmen.js'
import { GodId } from '../components/gods.js'
import { RESOURCES, type CellId } from '../components/map.js'
import { SPECIALIST_IDS, SpecialistId } from '../components/specialists.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { Board } from '../model/board.js'
import { craftsmanSites, heldTechnology, placeableTypes } from '../model/craftsmen.js'
import type { HydratedZimbabweGameState } from '../model/gameState.js'
import { generosityOf, largestGift, minimumGift } from '../model/generosity.js'
import { buildBlock, monumentSites } from '../model/monuments.js'
import { tableOf } from '../model/range.js'
import { Ritual, raiseBlock } from '../model/ritual.js'
import {
    resourceTilesLeft,
    touchAlongSide,
    type SpecialistPlacement
} from '../model/specialists.js'

type ActionFields = Record<string, unknown> & { type: ActionType }

function act(state: HydratedZimbabweGameState, playerId: string, fields: ActionFields): GameAction {
    const { type, ...rest } = fields
    const given = Object.entries(rest).filter(([, value]) => value !== undefined)
    return {
        id: `bot-${state.actionCount}`,
        gameId: state.gameId,
        source: ActionSource.User,
        playerId,
        type,
        ...Object.fromEntries(given)
    }
}

function pick<T>(random: Prng, choices: readonly T[]): T | undefined {
    return choices.length === 0 ? undefined : choices[random.randInt(choices.length)]
}

function gift(state: HydratedZimbabweGameState, playerId: string, random: Prng): GameAction {
    const least = minimumGift(generosityOf(state))
    const most = largestGift(state, playerId)
    if (most < least || least > 4 || random.random() < 0.45) {
        return act(state, playerId, { type: ActionType.PassBid })
    }
    return act(state, playerId, { type: ActionType.Bid, amount: least })
}

function placementFor(
    state: HydratedZimbabweGameState,
    id: SpecialistId,
    random: Prng
): SpecialistPlacement | undefined {
    if (id !== SpecialistId.Shaman && id !== SpecialistId.RainCeremony) return {}
    const empty = new Board(state).emptyLandCells()
    const cell = pick(random, empty)
    if (cell === undefined) return undefined
    if (id === SpecialistId.Shaman) {
        const resource = pick(
            random,
            RESOURCES.filter((candidate) => resourceTilesLeft(state, candidate) > 0)
        )
        return resource ? { cells: [cell], resource } : undefined
    }
    const beside = empty.find((other: CellId) => touchAlongSide(cell, other))
    return beside ? { cells: [cell, beside] } : undefined
}

function card(state: HydratedZimbabweGameState, playerId: string, random: Prng) {
    if (random.random() < 0.3) {
        const godId = pick(
            random,
            state.godsInPlay.filter((id) => godBlock(state, playerId, id) === undefined)
        )
        if (godId) {
            return act(state, playerId, {
                type: ActionType.ChooseGod,
                godId,
                cell:
                    godId === GodId.Anyanwu
                        ? pick(random, sunMonuments(state, playerId))?.cell
                        : undefined,
                price: grantedTechnology(godId) === undefined ? undefined : pick(random, PRICES)
            })
        }
    }
    const taking = random.random() < 0.15
    const specialistId = pick(
        random,
        SPECIALIST_IDS.filter((id) =>
            taking
                ? chooseSpecialistBlock(state, playerId, id) === undefined
                : useSpecialistBlock(state, playerId, id) === undefined
        )
    )
    if (!specialistId || (!taking && random.random() < 0.5)) return undefined
    const placement = placementFor(state, specialistId, random)
    if (!placement) return undefined
    return act(state, playerId, {
        type: taking ? ActionType.ChooseSpecialist : ActionType.UseSpecialist,
        specialistId,
        cells: placement.cells ? [...placement.cells] : undefined,
        resource: placement.resource
    })
}

function raise(state: HydratedZimbabweGameState, playerId: string) {
    const table = tableOf(state)
    for (const monument of state.monuments) {
        if (raiseBlock(state, playerId, monument) !== undefined) continue
        const ritual = new Ritual(state, playerId, monument, table)
        const offers = ritual.cheapest()
        if (!offers) continue
        return act(state, playerId, {
            type: ActionType.RaiseMonument,
            cell: monument.cell,
            goods: offers.map((offer) => offer.good),
            fromPlaque: ritual.plaqueShare(offers) || undefined
        })
    }
    return undefined
}

function craftsman(state: HydratedZimbabweGameState, playerId: string, random: Prng) {
    const type = pick(random, placeableTypes(state, playerId))
    if (!type) return undefined
    const site = pick(random, craftsmanSites(state, type))
    if (!site) return undefined
    return act(state, playerId, {
        type: ActionType.PlaceCraftsman,
        craftsmanType: type,
        cell: site.cell,
        turned: site.turned,
        price: heldTechnology(state, playerId, type) ? undefined : pick(random, PRICES)
    })
}

function monument(state: HydratedZimbabweGameState, playerId: string, random: Prng) {
    if (buildBlock(state, playerId) !== undefined) return undefined
    const cell = pick(random, monumentSites(state))
    return cell ? act(state, playerId, { type: ActionType.BuildMonument, cell }) : undefined
}

function prices(state: HydratedZimbabweGameState, playerId: string, random: Prng) {
    if (pricingRight(state, playerId) === undefined || random.random() < 0.8) return undefined
    const technology = pick(
        random,
        state.technologiesOf(playerId).filter((held) => held.price < 3)
    )
    if (!technology) return undefined
    return act(state, playerId, {
        type: ActionType.SetPrices,
        prices: [{ cardId: technology.cardId, price: technology.price + 1 }]
    })
}

function culture(state: HydratedZimbabweGameState, playerId: string, random: Prng): GameAction {
    const turn = state.cultureTurn()
    const roll = random.random()
    const taken =
        (roll < 0.25 ? card(state, playerId, random) : undefined) ??
        (turn.mainAction === undefined && roll < 0.35
            ? prices(state, playerId, random)
            : undefined) ??
        raise(state, playerId) ??
        (turn.mainAction === undefined || random.random() < 0.5
            ? random.random() < 0.5
                ? (craftsman(state, playerId, random) ?? monument(state, playerId, random))
                : (monument(state, playerId, random) ?? craftsman(state, playerId, random))
            : undefined)
    return taken ?? act(state, playerId, { type: ActionType.EndTurn })
}

export function botAction(
    state: HydratedZimbabweGameState,
    playerId: string,
    random: Prng
): GameAction {
    switch (state.machineState) {
        case MachineState.FirstMonuments:
            return act(state, playerId, {
                type: ActionType.PlaceFirstMonument,
                cell: pick(random, openStartCells(state))
            })
        case MachineState.Generosity:
            return gift(state, playerId, random)
        case MachineState.ReligionAndCulture:
            return culture(state, playerId, random)
        default:
            throw new Error(`Nobody acts in ${state.machineState}`)
    }
}
