import { PlanStanding } from '@tabletop/common'
import {
    MachineState,
    Phase,
    TRANSPORTER_NAMES,
    WorkKind,
    canStillMove,
    carriesMovedGoods,
    hasMoved,
    isAtWork,
    isFillingLots,
    type HydratedRoadsAndBoatsGameState
} from '@tabletop/roads-and-boats'
import { LineKind } from '$lib/model/constructionDesk.svelte.js'
import { Travel } from '$lib/model/movementDesk.svelte.js'
import { isJob } from '$lib/model/productionDesk.svelte.js'
import type { RoadsAndBoatsGameSession } from '$lib/model/session.svelte.js'
import { Doing, doingOf, stageOfOthers } from './doing.js'
import { goodName, joined } from './goodWords.js'
import { PHASE_VERBS, PHASE_WORDS, aBuilding, aTransporter, theBuilding } from './landWords.js'

type Session = RoadsAndBoatsGameSession

export function promptFor(session: Session): string {
    return [askingFor(session), ...pausedPlanWords(session)].join(' ')
}

function askingFor(session: Session): string {
    const { auction, order, wonder, plant } = session
    if (wonder.open) return paying(session)
    switch (session.machineState) {
        case MachineState.Auctioning:
            return auction.filling
                ? 'Choose a good, then the lot to add it to.'
                : 'Choose a lot and how many points to bid for it.'
        case MachineState.ChoosingHomes:
            return session.map.closeUp.value
                ? 'Choose a river bank for your home, or another tile.'
                : 'Choose a tile for your home.'
        case MachineState.FiringPlants:
            return plant.plants.length > 1
                ? 'Choose what to burn in your power plants.'
                : 'Choose what to burn in your power plant.'
        case MachineState.SettingOrder:
            return order.praying
                ? 'Choose whether to keep praying at the temple.'
                : 'Choose your place in the order of play.'
        case MachineState.Trading:
            return session.trade.open
                ? 'Choose whom to trade with and what to offer.'
                : answering(
                      session.trade.offers.filter(({ toId }) => toId === session.me?.playerId)
                  )
        case MachineState.GivingUpBoats:
            return `The sea has dried up. ${boatsToGiveUp(session)}`
        case MachineState.Fleeing:
            return fleeing(session)
        default:
            return working(session)
    }
}

function answering(offers: readonly unknown[]): string {
    return offers.length > 1
        ? 'Choose which offers to accept.'
        : 'Choose whether to accept the offer.'
}

function paying({ wonder }: Session): string {
    const { canLay, missing, cost, planned } = wonder
    if (canLay && missing > 0) {
        const goods = `${missing < cost ? 'more ' : ''}${missing === 1 ? 'good' : 'goods'}`
        return `Choose ${missing} ${goods} to pay for a brick.`
    }
    if (wonder.isAsked)
        return `Choose whether to lay your ${planned.length > 1 ? 'bricks' : 'brick'}.`
    if (planned.length === 0) {
        return wonder.mayDecideLater
            ? 'Choose the goods to pay for a brick, or decide later.'
            : 'Choose the goods to pay for a brick.'
    }
    if (wonder.isComplete) return 'Your brick completes the wonder. Choose Done.'
    return canLay
        ? 'Choose the goods for another brick, or Done.'
        : 'You have too few goods for another brick. Choose Done.'
}

function boatsToGiveUp({ drought }: Session): string {
    const [boat, ...others] = drought.boats
    return others.length > 0
        ? 'Choose which boats to give up.'
        : `Choose whether to give up the ${TRANSPORTER_NAMES[boat.kind]}.`
}

function working(session: Session): string {
    if (session.working === undefined) return answering(session.exchange.toAnswer)
    if (session.order.isAskedFirst) {
        return 'Choose whether to keep the order of play.'
    }
    if (session.exchange.asking) return 'Choose the goods to exchange.'
    if (session.working === Phase.Movement) return moving(session)
    if (session.cargo.hand) return loading(session)
    return session.working === Phase.Production ? producing(session) : building(session)
}

function loading(session: Session): string {
    const { cargo } = session
    if (cargo.hasWork) return `Choose what the ${inHand(session)} loads or unloads.`
    return cargo.ahead.length > 0
        ? othersFirst(session)
        : `The ${inHand(session)} has nothing to load or unload here.`
}

function inHand({ cargo }: Session): string {
    return cargo.hand ? TRANSPORTER_NAMES[cargo.hand.kind] : ''
}

function fleeing({ flood, cargo }: Session): string {
    if (flood.movingHome) return 'Choose a new place for your home.'
    const { hand } = cargo
    if (hand && flood.refuges.length > 0) {
        return `Choose a safe place for the ${TRANSPORTER_NAMES[hand.kind]}.`
    }
    if (flood.toUnload.length > 0) {
        const pieces = flood.toUnload.map(({ kind }) => `the ${TRANSPORTER_NAMES[kind]}`)
        return `Unload ${joined(pieces)} first.`
    }
    if (hand && flood.canSaveGoods.includes(hand)) {
        return `Choose the goods to save on the ${TRANSPORTER_NAMES[hand.kind]}.`
    }
    return `The old pastures are sinking. ${leftToSave(flood)}`
}

function leftToSave(flood: Session['flood']): string {
    if (flood.canBeSaved.length > 0) return 'Choose a transporter to save.'
    if (flood.canSaveGoods.length > 0) return 'Choose a transporter to save goods with.'
    return flood.canSwapGoods
        ? 'You can still choose other goods to save.'
        : 'There is nothing left to save.'
}

function producing(session: Session): string {
    const { production } = session
    const { job, jobs } = production
    if (jobs.length === 0) return 'You have nothing left to produce.'
    if (!job) return 'Choose a tile to produce on.'
    if (production.retired && production.leaving.length > 0) {
        return `Choose where to leave the ${TRANSPORTER_NAMES[production.retired.kind]}’s load.`
    }
    if (production.launching.length > 0) return 'Choose where to launch the boat.'
    if (production.loaded) return 'Unload the donkey first. A caravan can carry only art.'
    if (production.cannotRetireYet && !production.scraps) {
        return 'You are at the transporter limit, but you have to wait before you can give one up.'
    }
    if (production.toRetire && !production.retired && !production.scraps) {
        return 'You are at the transporter limit. Choose one to give up.'
    }
    if (production.ahead.length > 0) return othersFirst(session)
    if (isJob(job, 'goods')) return making(production, theBuilding(job.building.type))
    if (isJob(job, 'fleet')) return `You can make ${aTransporter(job.offer.kind)} here.`
    if (isJob(job, 'research')) return 'Choose what to research.'
    if (isJob(job, 'upgrade')) {
        return `You can turn ${theBuilding(job.building.type)} into ${aBuilding(job.to)}.`
    }
    if (isJob(job, 'breeding')) return 'Your two donkeys can breed a third.'
    return 'Choose whether your manager works here this turn.'
}

function othersFirst(session: Session): string {
    const { construction, production, working } = session
    const tiles = working === Phase.Production ? production.jobs : construction.tiles
    return tiles.length > 1
        ? `${whoMayCome(session)} Choose another tile, or wait.`
        : whoMayCome(session)
}

function whoMayCome({ order }: Session): string {
    return order.isOnlyUndecided
        ? 'The order of play for this phase can still change.'
        : 'Others could still come here first.'
}

function making({ ways, offers, recipe }: Session['production'], factory: string): string {
    if (offers.length > 1) return `Choose what to make in ${factory}.`
    if (!recipe) return `Choose the goods to use in ${factory}.`
    const products = goodName(recipe.output.good, 2)
    return ways.length > 1
        ? `Choose the goods to make ${products} from.`
        : `You can make ${products} here.`
}

const NOWHERE_TO_LAND = 'There is nowhere to land. Your plane crashes when you finish moving.'

function moving(session: Session): string {
    const { movement, cargo } = session
    const { hand } = cargo
    if (movement.rider) {
        return `Choose where to unload the ${TRANSPORTER_NAMES[movement.rider.kind]}.`
    }
    if (session.chosen('landing')) return 'Choose a river bank for the geese to go ashore.'
    if (movement.isFlying) return flying(session)
    if (!hand && movement.aloft) {
        return movement.crashes
            ? NOWHERE_TO_LAND
            : 'Your plane is still in the air. Choose it, then where it lands.'
    }
    if (!hand) {
        return movement.movers.length === 0
            ? 'You have nothing left to move.'
            : 'Choose a transporter to move.'
    }
    const { destinations } = movement
    const piece = TRANSPORTER_NAMES[hand.kind]
    if (movement.canGoOn) {
        return movement.movers.length > 1
            ? 'Choose another transporter, or go on with this one.'
            : `The ${piece} can still go farther.`
    }
    if (destinations.length === 0) {
        if (!hasMoved(hand) && carriesMovedGoods(hand)) {
            return `The ${piece} cannot go anywhere with goods that have already moved this turn.`
        }
        return movement.canTakeTrain
            ? `Choose whether the ${piece} takes the train.`
            : `The ${piece} cannot go ${hasMoved(hand) ? 'any farther' : 'anywhere from here'}.`
    }
    if (movement.byTrain) return `Choose where the ${piece} gets off the train.`
    if (movement.isTaxiing) return 'Choose where to taxi the plane.'
    if (destinations.some(({ travel }) => travel === Travel.Fly)) {
        return 'Choose the first tile for the plane to fly to.'
    }
    if (destinations.some(({ travel }) => travel === Travel.Land)) {
        return 'Choose where the plane lands.'
    }
    if (movement.unloads.length > 0 && cargo.passenger) {
        const passenger = TRANSPORTER_NAMES[cargo.passenger.kind]
        return `Unload the ${passenger}, or choose where the ${piece} goes.`
    }
    return `Choose where the ${piece} goes${hasMoved(hand) ? ' next' : ''}.`
}

function flying(session: Session): string {
    const { movement, cargo } = session
    if (movement.crashes && !movement.isLaden) {
        return NOWHERE_TO_LAND
    }
    const canLand = movement.landingProblem === undefined
    if (!movement.isLaden) {
        return `Choose where the plane lands${canLand ? ', here or on another tile' : ''}.`
    }
    if (cargo.ahead.length > 0) {
        return `${whoMayCome(session)} Choose another tile, or wait.`
    }
    const drops = cargo.canUnload || cargo.canLeaveGoose
    if (!drops) return `Choose another tile to fly to${canLand ? ', or land here' : ''}.`
    return canLand
        ? 'Choose what to drop here, land, or fly to another tile.'
        : 'Choose what to drop here, or another tile to fly to.'
}

function building(session: Session): string {
    const { construction, focus } = session
    const { project, works } = construction
    if (construction.shaft !== undefined) return 'Choose the ore for the new shaft.'
    if (project !== undefined) {
        if (construction.banks.length > 0) return `Choose a river bank for ${theBuilding(project)}.`
        if (construction.mixtures.length > 0) return 'Choose the ore for the mine.'
        return 'Choose which business school to build.'
    }
    if (works.length === 0)
        return `You cannot build anything ${session.me?.begun ? 'more ' : ''}now.`
    if (construction.here.length === 0) {
        return focus !== undefined && construction.buildersOn(focus).length > 0
            ? 'You cannot build anything here. Choose another tile.'
            : 'Choose a tile to build on.'
    }
    if (construction.ahead.length > 0) return othersFirst(session)
    const { plans, repairs, lineKind } = construction
    const line = lineKind && lineWords(construction, lineKind)
    if (plans.length + repairs.length === 0) return `Choose ${line}.`
    const what = `what to ${repairs.length > 0 ? 'do' : 'build'} here`
    return line ? `Choose ${what}, or ${line}.` : `Choose ${what}.`
}

function lineWords({ lines }: Session['construction'], kind: LineKind): string {
    if (kind === LineKind.PowerLines) return 'where to build a power line'
    if (kind === LineKind.Walls) return 'where to build a wall'
    if (kind === LineKind.Demolition) return 'which wall to break'
    const kinds = new Set(lines.map((work) => work.kind))
    if (!kinds.has(WorkKind.Bridge)) return 'where to build a road'
    return `where to build a ${kinds.has(WorkKind.Road) ? 'road or bridge' : 'bridge'}`
}

const DECISIONS: Partial<Record<MachineState, string>> = {
    [MachineState.Auctioning]: 'bidding on the lots',
    [MachineState.ChoosingHomes]: 'choosing a home',
    [MachineState.FiringPlants]: 'choosing what to burn in the power plants',
    [MachineState.Trading]: 'trading',
    [MachineState.GivingUpBoats]: 'choosing which boats to give up',
    [MachineState.Fleeing]: 'fleeing from the sea',
    [MachineState.BuildingWonder]: 'building the wonder'
}

type Waiting = { readonly playerIds: readonly string[]; readonly work: string }

export function requestWords(session: Session): string[] {
    return session.order.requests.map(({ callerId, phase }) => {
        const caller = callerId === session.me?.playerId ? 'You' : session.getPlayerName(callerId)
        return `${caller} asked for a new order of play for ${PHASE_WORDS[phase]}.`
    })
}

export function waitingWords(session: Session): string[] {
    const waiting = waitingFor(session).map(({ playerIds, work }) => {
        const names = playerIds.map((playerId) => session.getPlayerName(playerId))
        return `${joined(names)} ${playerIds.length > 1 ? 'are' : 'is'} ${work}.`
    })
    return [...requestWords(session), ...waiting, ...pausedPlanWords(session)]
}

// Where the game is about something else first, the table shows nothing of what the player has
// planned.
const BEFORE_PLANS: readonly MachineState[] = [
    MachineState.SettingOrder,
    MachineState.Trading,
    MachineState.Fleeing,
    MachineState.GivingUpBoats
]

function pausedPlanWords({ machineState, me }: Session): string[] {
    return BEFORE_PLANS.includes(machineState) && me?.plansAhead === PlanStanding.Waits
        ? ['Your plan goes on after that.']
        : []
}

function waitingFor(session: Session): Waiting[] {
    const { recordedGameState: state } = session
    const stage = stageOfOthers(state)
    const playerIds = state.activePlayerIds.filter((id) => id !== session.me?.playerId)
    if (playerIds.length === 0) return []
    if (stage === MachineState.SettingOrder) {
        const phase = state.setting?.phase ?? Phase.Production
        return [{ playerIds, work: `choosing the order of play for ${PHASE_WORDS[phase]}` }]
    }
    if (stage === MachineState.Auctioning && isFillingLots(state)) {
        return [{ playerIds, work: 'filling the lots' }]
    }
    const decision = DECISIONS[stage]
    if (decision) return [{ playerIds, work: decision }]
    const byWork = new Map<string, string[]>()
    for (const playerId of playerIds) {
        const work = workOf(state, playerId)
        byWork.set(work, [...(byWork.get(work) ?? []), playerId])
    }
    return [...byWork].map(([work, ids]) => ({ playerIds: ids, work }))
}

// Each of the others the table waits for, and how far they are.
export function waitingLines(session: Session): { playerId: string; words: string }[] {
    const { recordedGameState } = session
    return waitingFor(session).flatMap(({ playerIds, work }) =>
        playerIds.map((playerId) => ({
            playerId,
            words: howFar(recordedGameState, playerId) ?? work
        }))
    )
}

function howFar(state: HydratedRoadsAndBoatsGameState, playerId: string): string | undefined {
    const player = state.getPlayerState(playerId)
    if (stageOfOthers(state) !== MachineState.Working || !isAtWork(state, player)) return undefined
    if (player.phase !== Phase.Movement) return undefined
    const land = state.land()
    const left = state
        .transportersOf(playerId)
        .filter((one) => !hasMoved(one) && canStillMove(state, one, land)).length
    return left === 0 ? undefined : `moving, ${left} left`
}

function workOf(state: HydratedRoadsAndBoatsGameState, playerId: string): string {
    const player = state.getPlayerState(playerId)
    const doing = doingOf(state, player)
    if (doing === Doing.Waiting) return 'about to play on'
    if (doing !== Doing.Working) return 'answering an exchange offer'
    return player.phase === Phase.Wonder
        ? 'deciding on the order of play'
        : PHASE_VERBS[player.phase]
}
