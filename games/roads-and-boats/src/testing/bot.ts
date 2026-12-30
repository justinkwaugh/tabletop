import { assertExists, type Prng } from '@tabletop/common'
import { BuildingType } from '../components/buildings.js'
import { Good, totalIn } from '../components/goods.js'
import { Mixture } from '../components/mines.js'
import { Terrain } from '../components/terrain.js'
import { TransporterKind, isBoat } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { isFillingLots, lowestBid, goodsInPlay } from '../model/auction.js'
import { buildersAt } from '../model/access.js'
import { openSubjects, productionChoices } from '../model/choices.js'
import { blockers, groundOfWork, producersOn, rivals } from '../model/conflicts.js'
import {
    WorkKind,
    knownMixtures,
    openSchoolSites,
    worksFrom,
    type Work
} from '../model/construction.js'
import { exchangeProblem, exchangeWaitsFor, partnersOf } from '../model/exchange.js'
import { strandedBoats } from '../model/drought.js'
import { isEndangered, newHomes, refuges, rescuersOf, sinks } from '../model/flood.js'
import { tileOf, type Land, type PlaceId } from '../model/land.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'
import { countedAs, leavingSites, mustUnload } from '../model/fleet.js'
import { homePlaces } from '../model/homes.js'
import { managersToAnnounce } from '../model/managers.js'
import { geeseThatMustFollow, waysOf, willingGeese } from '../model/movement.js'
import { freeSlots, isAnnouncing, isOnlyAskedForOrder, settingOf } from '../model/order.js'
import { Phase } from '../model/phases.js'
import { lastIdlePhase } from '../model/planning.js'
import { trainStops, faresFor } from '../model/rails.js'
import { plain } from '../model/stacks.js'
import type { TileId } from '../model/tiles.js'
import { loadableFrom } from '../model/transfer.js'
import { hasMoved, isAloft, isCaravan, roomOn, type Transporter } from '../model/transporter.js'
import { fuelFor, plantsAskedNow } from '../model/turn.js'
import { brickCost, canBuyBrick } from '../model/wonder.js'
import { sourcesAt, joinPayment, suggestPayment, type Payment } from '../model/payment.js'
import { bargainProblem, goodsToTrade } from '../model/trade.js'
import { landingPlaces, mayTakeOff } from '../model/flight.js'
import { boardProblem, unloadOptions } from '../model/carrying.js'

export type BotMove = { type: ActionType } & Record<string, unknown>

type State = HydratedRoadsAndBoatsGameState

function pick<T>(items: readonly T[], random: Prng): T {
    const item = items[random.randInt(items.length)]
    assertExists(item, 'There is something to pick')
    return item
}

function isOpen(state: State, playerId: string, tiles: readonly TileId[], land: Land): boolean {
    return blockers(state, playerId, tiles, land).length === 0
}

// Plays well enough to reach most rules over a few games, not to win.
export function botMove(state: State, playerId: string, random: Prng): BotMove {
    switch (state.machineState) {
        case MachineState.Auctioning:
            return auctionMove(state, random)
        case MachineState.ChoosingHomes:
            return { type: ActionType.ChooseHome, place: bestHome(state, random) }
        case MachineState.FiringPlants:
            return plantMove(state, playerId)
        case MachineState.Working:
            return workMove(state, playerId, random)
        case MachineState.SettingOrder:
            return settingOf(state).asked.length > 0
                ? { type: ActionType.AnswerPrayer, stays: random.randInt(2) === 0 }
                : { type: ActionType.ChooseSlot, slot: pick(freeSlots(state), random) }
        case MachineState.Trading:
            return tradeMove(state, playerId, random)
        case MachineState.BuildingWonder:
            return wonderMove(state, playerId, random)
        case MachineState.Fleeing:
            return fleeingMove(state, playerId, random)
        case MachineState.GivingUpBoats:
            return {
                type: ActionType.GiveUpBoats,
                transporterIds: strandedBoats(state, playerId)
                    .filter(() => random.randInt(2) === 0)
                    .map(({ id }) => id)
            }
        default:
            throw Error(`Nothing to do in ${state.machineState}`)
    }
}

function auctionMove(state: State, random: Prng): BotMove {
    const { id: lotId } = pick(state.lots, random)
    return isFillingLots(state)
        ? { type: ActionType.AddToLot, lotId, good: pick(goodsInPlay(state), random) }
        : { type: ActionType.Bid, lotId, price: lowestBid(state, lotId) }
}

function bestHome(state: State, random: Prng): PlaceId {
    const land = state.land()
    const wanted = [Terrain.Woods, Terrain.Rock, Terrain.Pasture]
    const worth = (place: PlaceId) => {
        const near = land.neighbors(tileOf(place))
        const terrains = [...near, ...near.flatMap((id) => land.neighbors(id))].map((id) =>
            land.terrain(id)
        )
        return wanted.filter((terrain) => terrains.includes(terrain)).length
    }
    const places = homePlaces(state, land)
    const best = Math.max(...places.map(worth))
    return pick(
        places.filter((place) => worth(place) === best),
        random
    )
}

function plantMove(state: State, playerId: string): BotMove {
    const firing = plantsAskedNow(state).find((asked) => asked.playerId === playerId)
    assertExists(firing, 'The player is asked about a plant')
    const [fuel] = fuelFor(state, playerId, state.building(firing.plantId))
    return { type: ActionType.FirePlant, plantId: firing.plantId, ...fuel }
}

function workMove(state: State, playerId: string, random: Prng): BotMove {
    const player = state.getPlayerState(playerId)
    const land = state.land()
    const [asked] = state.exchanges.filter(({ toId }) => toId === playerId)
    if (asked) {
        const isOpen =
            exchangeProblem(state, asked, land) === undefined &&
            exchangeWaitsFor(state, asked, land).length === 0
        const accepted = isOpen && random.randInt(3) > 0
        const type = accepted ? ActionType.AcceptExchange : ActionType.DeclineExchange
        return { type, exchangeId: asked.id }
    }
    if (!state.solo && !player.acceptsOrder && !isAnnouncing(state, player)) {
        if (random.randInt(12) === 0) return { type: ActionType.CallForOrder }
        if (player.phase === Phase.Wonder || isOnlyAskedForOrder(state, player)) {
            return { type: ActionType.LetOrderStand }
        }
    }
    const pending = managersToAnnounce(state).find((owner) => owner.playerId === playerId)
    if (pending) {
        const type = random.randInt(3) > 0 ? ActionType.UseManager : ActionType.LeaveManager
        return { type, tile: pending.tile }
    }
    const favor = random.randInt(8) === 0 ? exchangeMove(state, playerId, land, random) : undefined
    if (favor) return favor
    const ride = random.randInt(12) === 0 ? boardMove(state, playerId, land) : undefined
    if (ride) return ride
    const move =
        player.phase === Phase.Production
            ? productionMove(state, playerId, land, random)
            : player.phase === Phase.Movement
              ? movementMove(state, playerId, land, random)
              : buildingMove(state, playerId, land, random)
    if (move) return move
    if (rivals(state, playerId, land).length > 0 && random.randInt(3) === 0) {
        return { type: ActionType.Wait }
    }
    const through = lastIdlePhase(state, playerId)
    return { type: ActionType.EndPhase, phase: player.phase, ...(through ? { through } : {}) }
}

function exchangeMove(
    state: State,
    playerId: string,
    land: Land,
    random: Prng
): BotMove | undefined {
    for (const own of state.transportersOf(playerId)) {
        const [other] = partnersOf(state, own, land)
        if (other === undefined) continue
        const [wanted] = plain(other.cargo)
        const [offered] = plain(own.cargo)
        const handovers = [
            ...(wanted ? [{ from: other.id, to: own.id, goods: [{ ...wanted, count: 1 }] }] : []),
            ...(offered && random.randInt(2) === 0
                ? [{ from: own.id, to: other.id, goods: [{ ...offered, count: 1 }] }]
                : [])
        ]
        const toId = other.playerId
        const terms = {
            fromId: playerId,
            toId,
            transporterId: own.id,
            otherId: other.id,
            handovers
        }
        const open = state.exchanges.some(
            ({ transporterId, otherId }) => transporterId === own.id && otherId === other.id
        )
        if (open || exchangeProblem(state, terms, land) !== undefined) continue
        if (exchangeWaitsFor(state, terms).length > 0) continue
        return {
            type: ActionType.OfferExchange,
            transporterId: own.id,
            otherId: other.id,
            handovers
        }
    }
    return undefined
}

function boardMove(state: State, playerId: string, land: Land): BotMove | undefined {
    const fleet = state.transportersOf(playerId)
    for (const carrier of fleet) {
        const passenger = fleet.find(
            (candidate) => boardProblem(state, candidate, carrier, land) === undefined
        )
        if (passenger && isOpen(state, playerId, [tileOf(carrier.place)], land)) {
            return {
                type: ActionType.Board,
                transporterId: passenger.id,
                carrierId: carrier.id
            }
        }
    }
    return undefined
}

function productionMove(
    state: State,
    playerId: string,
    land: Land,
    random: Prng
): BotMove | undefined {
    const { goods, fleet, research, upgrades, breeding, managers } = productionChoices(
        state,
        playerId,
        land
    )
    const moves: BotMove[] = []
    const add = (tiles: TileId[], move: BotMove) => {
        if (isOpen(state, playerId, tiles, land)) moves.push(move)
    }
    for (const tile of managers) add([tile], { type: ActionType.UseManager, tile })
    for (const { building, recipe } of goods) {
        const { inputs, output } = recipe
        const payment = suggestPayment(sourcesAt(state, playerId, building.place, land), inputs)
        const boat = state
            .transportersOn(tileOf(building.place))
            .find((one) => one.playerId === playerId && one.kind !== TransporterKind.Plane)
        const to = output.good === Good.Pearl ? boat?.id : building.place
        add([tileOf(building.place)], {
            type: ActionType.Produce,
            buildingId: building.id,
            good: output.good,
            payment,
            to
        })
    }
    for (const { building, payment, donkeys, sites, toRetire, kind } of fleet) {
        const donkey = donkeys?.find((donkey) => !mustUnload(kind, donkey))
        if (donkeys && !donkey) continue
        const retired = toRetire?.find(({ id }) => id !== donkey?.id)
        const isOneTooMany = toRetire !== undefined && retired === undefined
        if (isOneTooMany && random.randInt(4) > 0) continue
        add([tileOf(building.place), ...(retired ? [tileOf(retired.place)] : [])], {
            type: ActionType.MakeTransporter,
            buildingId: building.id,
            payment,
            ...(donkey ? { donkeyId: donkey.id } : {}),
            ...(sites ? { at: pick(sites, random) } : {}),
            ...(retired ? { retireId: retired.id, ...leaving(state, retired, land) } : {}),
            ...(isOneTooMany ? { scrapped: true } : {}),
            ...countedAs(state, playerId, building.id)
        })
    }
    for (const { place, payment } of research) {
        const subject = pick(openSubjects(state, playerId), random)
        add([tileOf(place)], { type: ActionType.Research, place, subject, payment })
    }
    for (const { building, to } of upgrades) {
        add([tileOf(building.place)], {
            type: ActionType.UpgradeFactory,
            buildingId: building.id,
            to
        })
    }
    for (const { tile, toRetire } of breeding) {
        if (toRetire === undefined) add([tile], { type: ActionType.BreedDonkeys, tile })
    }
    return moves.length > 0 ? pick(moves, random) : undefined
}

function leaving(state: State, transporter: Transporter, land: Land) {
    const [leaveAt] = leavingSites(state, transporter, land)
    return leaveAt ? { leaveAt } : {}
}

function movementMove(
    state: State,
    playerId: string,
    land: Land,
    random: Prng
): BotMove | undefined {
    const plane = state.transportersOf(playerId).find(isAloft)
    if (plane) return flightMove(state, plane, land, random)
    const fleet = state.transportersOf(playerId).filter((transporter) => !hasMoved(transporter))
    for (const transporter of fleet) {
        const move = tripMove(state, transporter, land, random)
        if (move) return move
    }
    return undefined
}

function flightMove(state: State, plane: Transporter, land: Land, random: Prng): BotMove {
    const { id: transporterId, playerId, place, cargo, flock = [] } = plane
    const [good] = cargo
    const geese = totalIn(flock)
    const isOverLand = !land.isSea(tileOf(place)) && isOpen(state, playerId, [tileOf(place)], land)
    if (isOverLand && good && random.randInt(2) === 0) {
        const goods = [{ good: good.good, count: 1 }]
        return { type: ActionType.DropGoods, transporterId, to: place, goods, geese: 0 }
    }
    if (isOverLand && geese > 0 && random.randInt(2) === 0) {
        return { type: ActionType.DropGoods, transporterId, to: place, goods: [], geese }
    }
    if (random.randInt(4) === 0) {
        const to = pick(land.neighbors(tileOf(place)), random)
        return { type: ActionType.Fly, transporterId, to, geese: 0 }
    }
    const open = openLandings(state, playerId, land)
    return open.length > 0
        ? { type: ActionType.LandPlane, transporterId, to: pick(open, random) }
        : { type: ActionType.Wait }
}

function openLandings(state: State, playerId: string, land: Land): PlaceId[] {
    return landingPlaces(state, land).filter((to) => isOpen(state, playerId, [tileOf(to)], land))
}

function tripMove(
    state: State,
    transporter: Transporter,
    land: Land,
    random: Prng
): BotMove | undefined {
    const { id, playerId, place } = transporter
    const here = [tileOf(place)]
    const [site] = unloadOptions(state, transporter, land)
    if (site && producersOn(state, playerId, here).length === 0) {
        return { type: ActionType.Unload, transporterId: id, at: site }
    }
    const [source] = loadableFrom(state, transporter, land)
    const room = roomOn(transporter)
    if (source && room > 0 && !isCaravan(transporter) && random.randInt(3) > 0) {
        const { good, count } = pick(source.goods, random)
        if (isOpen(state, playerId, here, land)) {
            return {
                type: ActionType.MoveGoods,
                transporterId: id,
                from: source.holder,
                to: id,
                goods: [{ good, count: Math.min(count, room) }]
            }
        }
    }
    if (mayTakeOff(transporter)) {
        const open = openLandings(state, playerId, land)
        if (open.length === 0 || !isOpen(state, playerId, here, land)) return undefined
        const geese = willingGeese(state, transporter, land)
        const isBare = transporter.cargo.length === 0 && geese === 0
        return isBare
            ? { type: ActionType.LandPlane, transporterId: id, to: pick(open, random) }
            : {
                  type: ActionType.Fly,
                  transporterId: id,
                  to: pick(land.tiles, random).id,
                  geese
              }
    }
    const stops = trainStops(state, transporter, land)
    const [fare] = faresFor(state, transporter, land)
    if (stops.length > 0 && fare && random.randInt(3) === 0) {
        const to = pick(stops, random)
        if (isOpen(state, playerId, [...here, tileOf(to.place)], land)) {
            return {
                type: ActionType.TakeTrain,
                transporterId: id,
                to,
                fare: { from: fare.from, good: fare.goods[0].good },
                geese: geeseThatMustFollow(state, transporter, land)
            }
        }
    }
    return stepMove(state, transporter, land, random)
}

function stepMove(
    state: State,
    transporter: Transporter,
    land: Land,
    random: Prng
): BotMove | undefined {
    const { id, playerId } = transporter
    const ways = waysOf(state, transporter, land)
    if (ways.length === 0 || random.randInt(6) === 0) return undefined
    const { path, at } = pick(ways, random)
    const tiles = [tileOf(transporter.place), tileOf(at.place)]
    if (!isOpen(state, playerId, tiles, land)) return undefined
    const willing = willingGeese(state, transporter, land)
    const least = geeseThatMustFollow(state, transporter, land)
    const geese = least + (willing > least ? random.randInt(willing - least + 1) : 0)
    return { type: ActionType.Move, transporterId: id, path, geese }
}

const RARELY: readonly WorkKind[] = [
    WorkKind.Wall,
    WorkKind.Demolition,
    WorkKind.Bombing,
    WorkKind.Strengthening
]

const EAGERLY: readonly BuildingType[] = [
    BuildingType.Woodcutter,
    BuildingType.Quarry,
    BuildingType.Sawmill,
    BuildingType.ClayPit,
    BuildingType.Mine
]

function buildingMove(
    state: State,
    playerId: string,
    land: Land,
    random: Prng
): BotMove | undefined {
    const works = state
        .transportersOf(playerId)
        .flatMap((transporter) => worksFrom(state, transporter, land))
        .filter((work) => !RARELY.includes(work.kind) || random.randInt(8) === 0)
        .flatMap((work) => schoolsFor(state, work, land))
        .filter((work) => isOpen(state, playerId, groundOfWork(state, playerId, work, land), land))
    if (works.length === 0) return undefined
    const eager = works.filter(
        (work) => work.kind === WorkKind.Building && EAGERLY.includes(work.building)
    )
    if (eager.length === 0 && random.randInt(3) === 0) return undefined
    const work = pick(eager.length > 0 && random.randInt(4) > 0 ? eager : works, random)
    const isMine = work.kind === WorkKind.Building && work.building === BuildingType.Mine
    return {
        ...moveFor(work),
        ...(isMine ? { mixture: pick(knownMixtures(state, playerId), random) } : {})
    }
}

function schoolsFor(state: State, work: Work, land: Land): Work[] {
    if (work.kind !== WorkKind.Building || work.building !== BuildingType.BusinessSchool) {
        return [work]
    }
    return openSchoolSites(state, land, tileOf(work.place)).map((school) => ({ ...work, school }))
}

function moveFor(work: Work): BotMove {
    const { place, payment } = work
    switch (work.kind) {
        case WorkKind.Building:
            return {
                type: ActionType.Build,
                building: work.building,
                place,
                payment,
                ...(work.school ? { school: work.school } : {})
            }
        case WorkKind.Shaft:
            return {
                type: ActionType.DigShaft,
                buildingId: work.buildingId,
                mixture: Mixture.Normal,
                payment
            }
        case WorkKind.Strengthening:
            return { type: ActionType.Strengthen, buildingId: work.buildingId, payment }
        case WorkKind.Bombing:
            return { type: ActionType.BombBuilding, buildingId: work.buildingId, payment }
        case WorkKind.Road:
            return { type: ActionType.BuildRoad, lane: work.lane.id, from: place, payment }
        case WorkKind.PowerLine:
            return { type: ActionType.BuildPowerLine, lane: work.lane.id, from: place, payment }
        case WorkKind.Bridge:
            return { type: ActionType.BuildBridge, bridge: work.site.id, from: place, payment }
        case WorkKind.Wall:
            return { type: ActionType.BuildWall, edge: work.edge, from: place, payment }
        case WorkKind.Demolition:
            return { type: ActionType.BreakWall, edge: work.edge, from: place, payment }
    }
}

function tradeMove(state: State, playerId: string, random: Prng): BotMove {
    const offer = state.offers.find(({ toId }) => toId === playerId)
    if (offer) {
        const accepted = bargainProblem(state, offer) === undefined && random.randInt(2) === 0
        return {
            type: accepted ? ActionType.AcceptTrade : ActionType.DeclineTrade,
            offerId: offer.id
        }
    }
    const [good] = goodsToTrade(state, playerId)
    const other = state.players.find(
        (candidate) =>
            candidate.playerId !== playerId && totalIn(goodsToTrade(state, candidate.playerId)) > 0
    )
    if (good && other && random.randInt(3) === 0) {
        const bargain = {
            toId: other.playerId,
            give: [{ good: good.good, count: 1 }],
            take: goodsToTrade(state, other.playerId)
                .slice(0, 1)
                .map((amount) => ({ ...amount, count: 1 }))
        }
        if (bargainProblem(state, { fromId: playerId, ...bargain }) === undefined) {
            return { type: ActionType.OfferTrade, ...bargain }
        }
    }
    return { type: ActionType.FinishTrading }
}

function wonderMove(state: State, playerId: string, random: Prng): BotMove {
    const player = state.getPlayerState(playerId)
    if (!canBuyBrick(state, player) || player.home === undefined || random.randInt(3) === 0) {
        return { type: ActionType.PassWonder }
    }
    let missing = brickCost(state, player)
    const payment: Payment = []
    for (const { from, goods } of sourcesAt(
        state,
        playerId,
        player.home,
        state.land(),
        buildersAt
    )) {
        for (const { good, count } of goods) {
            const part = Math.min(missing, count)
            if (part > 0) payment.push({ from, goods: [{ good, count: part }] })
            missing -= part
        }
    }
    return { type: ActionType.BuyBrick, payment: joinPayment(payment) }
}

function fleeingMove(state: State, playerId: string, random: Prng): BotMove {
    const land = state.land()
    const moves: BotMove[] = newHomes(state, playerId, land).map((to) => ({
        type: ActionType.MoveHome,
        to
    }))
    for (const transporter of state.transportersOf(playerId)) {
        const { id: transporterId, place } = transporter
        if (!sinks(state, place)) continue
        for (const to of refuges(state, transporter, land)) {
            moves.push({ type: ActionType.Flee, transporterId, to })
        }
        for (const boat of rescuersOf(state, transporter, land)) {
            if (boardProblem(state, transporter, boat, land) !== undefined) continue
            moves.push({ type: ActionType.Board, transporterId, carrierId: boat.id })
        }
        const [source] = loadableFrom(state, transporter, land)
        if (!source || roomOn(transporter) === 0 || transporter.leftBehind) continue
        if (isCaravan(transporter) || (isEndangered(state, transporter) && moves.length === 0)) {
            continue
        }
        moves.push({
            type: ActionType.MoveGoods,
            transporterId,
            from: source.holder,
            to: transporterId,
            goods: [{ good: source.goods[0].good, count: 1 }]
        })
    }
    if (moves.length === 0 || random.randInt(12) === 0) return { type: ActionType.FinishFleeing }
    return pick(moves, random)
}

export function countBoats(state: State): number {
    return state.transporters.filter(({ kind }) => isBoat(kind)).length
}
