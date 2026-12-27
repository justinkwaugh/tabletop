import {
    BuildingType,
    MachineState,
    Phase,
    TRANSPORTER_NAMES,
    TransporterKind,
    hasMoved,
    isAtWork,
    type HydratedRoadsAndBoatsGameState
} from '@tabletop/roads-and-boats'
import { Travel } from '$lib/model/movementDesk.svelte.js'
import { isJob } from '$lib/model/productionDesk.svelte.js'
import type { RoadsAndBoatsGameSession } from '$lib/model/session.svelte.js'
import { goodName, goodsWords, joined } from './goodWords.js'
import { PHASE_NAMES, PHASE_VERBS, aBuilding, aTransporter, buildingName } from './landWords.js'

const GOES: Record<TransporterKind, string> = {
    [TransporterKind.Donkey]: 'walks',
    [TransporterKind.Wagon]: 'drives',
    [TransporterKind.Truck]: 'drives',
    [TransporterKind.Raft]: 'floats',
    [TransporterKind.Rowboat]: 'rows',
    [TransporterKind.Steamer]: 'steams',
    [TransporterKind.Plane]: 'lands',
    [TransporterKind.Caravan]: 'travels'
}

type Session = RoadsAndBoatsGameSession

export function promptFor(session: Session): string {
    const { auction, order, wonder, production } = session
    switch (session.machineState) {
        case MachineState.Auctioning:
            return auction.filling
                ? 'Choose a good, then the lot to add it to.'
                : 'Choose a lot, and the points you bid for it.'
        case MachineState.ChoosingHomes:
            return session.map.closeUp
                ? 'Choose the bank for your home, or another tile.'
                : 'Choose the tile for your home.'
        case MachineState.FiringPlants:
            return production.plants.length > 1
                ? 'Choose what your power plants burn.'
                : 'Choose what your power plant burns.'
        case MachineState.SettingOrder:
            return order.praying
                ? 'Choose whether you keep your place at the temple.'
                : 'Choose your place in the order of play.'
        case MachineState.Trading:
            return 'Choose what to trade, and with whom.'
        case MachineState.BuildingWonder:
            return wonder.missing > 0
                ? `Choose ${wonder.missing} more to give for a brick.`
                : 'Choose the goods to give for a brick.'
        case MachineState.GivingUpBoats:
            return 'The sea dries up. Choose the boats to give up.'
        case MachineState.Fleeing:
            return fleeing(session)
        default:
            return working(session)
    }
}

function working(session: Session): string {
    if (session.working === undefined) return 'Choose whether to accept the exchange.'
    if (session.working === Phase.Wonder) {
        return 'Choose whether the order stands.'
    }
    if (session.exchange.asking) return 'Choose the goods to exchange.'
    if (session.working === Phase.Movement) return moving(session)
    if (session.cargo.hand) return `Choose what the ${inHand(session)} loads or unloads.`
    return session.working === Phase.Production ? producing(session) : building(session)
}

function inHand({ cargo }: Session): string {
    return cargo.hand ? TRANSPORTER_NAMES[cargo.hand.kind] : ''
}

function fleeing({ flood, cargo }: Session): string {
    if (flood.movingHome) return 'Choose a new place for your home.'
    const { hand } = cargo
    if (hand && flood.refuges.length > 0) {
        return `Choose where the ${TRANSPORTER_NAMES[hand.kind]} flees.`
    }
    if (flood.toUnload.length > 0) {
        const pieces = flood.toUnload.map(({ kind }) => `the ${TRANSPORTER_NAMES[kind]}`)
        return `Unload ${joined(pieces)} first.`
    }
    if (hand && flood.canSaveGoods.includes(hand)) {
        return `Choose the goods that the ${TRANSPORTER_NAMES[hand.kind]} saves.`
    }
    if (flood.canBeSaved.length > 0) return 'The old pastures sink. Choose who flees.'
    if (flood.canSaveGoods.length > 0) return 'The old pastures sink. Choose who saves the goods.'
    return flood.canSwapGoods
        ? 'The old pastures sink. Choose what to save in place of other goods.'
        : 'The old pastures sink. Nothing is left to save.'
}

function producing({ production }: Session): string {
    const { job, jobs } = production
    if (jobs.length === 0) return 'Nothing is left to produce.'
    if (!job) return 'Choose a tile where you can produce.'
    if (production.leaving.length > 0) return 'Choose where its load stays.'
    if (production.launching.length > 0) return 'Choose where to launch the boat.'
    if (production.loaded) return 'Unload the donkey first. A caravan carries only art.'
    if (production.toRetire && !production.retired && !production.scraps) {
        return 'You are at the limit. Choose a transporter to give up.'
    }
    if (isJob(job, 'goods')) return making(production, name(job.building.type))
    if (isJob(job, 'fleet')) return `Choose whether to make ${aTransporter(job.offer.kind)}.`
    if (isJob(job, 'research')) return 'Choose a subject to research.'
    if (isJob(job, 'upgrade')) {
        return `Choose whether to turn the ${name(job.building.type)} into ${aBuilding(job.to)}.`
    }
    if (isJob(job, 'breeding')) return 'Choose whether the donkeys breed.'
    return 'Choose whether your manager works here this turn.'
}

function making({ ways, offers, recipe }: Session['production'], factory: string): string {
    if (offers.length > 1) return `Choose what the ${factory} makes.`
    if (ways.length > 1 || !recipe) return `Choose the goods for the ${factory}.`
    return `Choose whether the ${factory} makes ${goodName(recipe.output.good, 2)}.`
}

function name(type: BuildingType): string {
    return buildingName(type).toLowerCase()
}

function moving(session: Session): string {
    const { movement, cargo } = session
    const { hand } = cargo
    if (movement.rider) return 'Choose where to unload it.'
    if (session.chosen('landing')) return 'Choose the bank where the geese go ashore.'
    if (movement.dropping !== undefined) {
        return `Choose where to drop the ${goodName(movement.dropping)}.`
    }
    if (!hand) {
        return movement.movers.length === 0
            ? 'Nothing is left to move.'
            : 'Choose a transporter to move.'
    }
    const { destinations } = movement
    const piece = TRANSPORTER_NAMES[hand.kind]
    if (movement.canGoOn) {
        return movement.movers.length > 1
            ? 'Choose another transporter, or go on.'
            : `The ${piece} can still go on.`
    }
    if (destinations.length === 0) return `The ${piece} cannot go any farther.`
    if (movement.byTrain) return `Choose the station where the ${piece} gets off.`
    const onward = hasMoved(hand) ? ' on to' : ''
    const verb = destinations.some(({ travel }) => travel === Travel.Fly)
        ? GOES[TransporterKind.Plane]
        : GOES[hand.kind]
    return `Choose where the ${piece} ${verb}${onward}.`
}

function building({ construction, focus, cargo }: Session): string {
    const { project, works } = construction
    if (construction.shaft !== undefined) return 'Choose what the new shaft yields.'
    if (project !== undefined) {
        if (construction.banks.length > 0) return `Choose the bank for ${aBuilding(project)}.`
        if (construction.mixtures.length > 0) return 'Choose what the mine yields.'
        return 'Choose the kind of business school.'
    }
    if (construction.wish) return wishing(construction, construction.wish)
    if (works.length === 0) return 'Nothing is left to build with these goods.'
    if (construction.here.length === 0) {
        return focus !== undefined && cargo.crew.length > 0
            ? 'Nothing to build here. Choose another tile.'
            : 'Choose a tile to build on.'
    }
    if (construction.plans.length === 0) return 'Choose what to build on the map.'
    return construction.lines.length > 0
        ? 'Choose a building, or a line on the map.'
        : 'Choose a building.'
}

function wishing(construction: Session['construction'], building: BuildingType): string {
    return `You need ${goodsWords(construction.missingFor(building))} more for ${aBuilding(building)}.`
}

const DECISIONS: Partial<Record<MachineState, readonly [one: string, many: string]>> = {
    [MachineState.Auctioning]: ['is bidding for the lots', 'are bidding for the lots'],
    [MachineState.ChoosingHomes]: ['is choosing a home', 'are choosing homes'],
    [MachineState.FiringPlants]: [
        'is choosing what the power plant burns',
        'are choosing what the power plants burn'
    ],
    [MachineState.Trading]: ['is trading', 'are trading'],
    [MachineState.GivingUpBoats]: [
        'is choosing whether to give up boats',
        'are choosing whether to give up boats'
    ],
    [MachineState.Fleeing]: ['is leaving the old pastures', 'are leaving the old pastures'],
    [MachineState.BuildingWonder]: ['is building the wonder', 'are building the wonder']
}

export type Waiting = { readonly playerIds: readonly string[]; readonly words: string }

export function waitingFor(session: Session): Waiting[] {
    const { gameState, machineState } = session
    const playerIds = gameState.activePlayerIds.filter((id) => id !== session.me?.playerId)
    if (playerIds.length === 0) return []
    const many = Number(playerIds.length > 1)
    if (machineState === MachineState.SettingOrder) {
        const phase = gameState.setting?.phase ?? Phase.Production
        const words = `${many ? 'are' : 'is'} setting the order for ${PHASE_NAMES[phase].toLowerCase()}`
        return [{ playerIds, words }]
    }
    const decision = DECISIONS[machineState]
    if (decision) return [{ playerIds, words: decision[many] }]
    const byWork = new Map<string, string[]>()
    for (const playerId of playerIds) {
        const work = workOf(gameState, playerId)
        byWork.set(work, [...(byWork.get(work) ?? []), playerId])
    }
    return [...byWork].map(([work, ids]) => ({
        playerIds: ids,
        words: `${ids.length > 1 ? 'are' : 'is'} ${work}`
    }))
}

// Each of the others the table waits for, and how far they are.
export function waitingLines(session: Session): { playerId: string; words: string }[] {
    const { gameState } = session
    return waitingFor(session)
        .flatMap(({ playerIds, words }) => playerIds.map((playerId) => ({ playerId, words })))
        .map(({ playerId, words }) => ({
            playerId,
            words: howFar(gameState, playerId) ?? words.replace(/^(is|are) /, '')
        }))
}

function howFar(state: HydratedRoadsAndBoatsGameState, playerId: string): string | undefined {
    const player = state.getPlayerState(playerId)
    if (state.machineState !== MachineState.Working || !isAtWork(state, player)) return undefined
    if (player.phase !== Phase.Movement) return undefined
    const left = state.transportersOf(playerId).filter((one) => !hasMoved(one)).length
    return left === 0 ? undefined : `${left} to move`
}

function workOf(state: HydratedRoadsAndBoatsGameState, playerId: string): string {
    const player = state.getPlayerState(playerId)
    if (!isAtWork(state, player)) return 'choosing whether to exchange goods'
    return player.phase === Phase.Wonder
        ? 'choosing whether the order stands'
        : PHASE_VERBS[player.phase]
}
