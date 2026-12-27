import {
    CheckVictory,
    Harvest,
    RaiseFamine,
    RevealCities,
    SpoilGoods,
    StartRound,
    SufferFamine
} from '../actions/rounds.js'
import { PlacePollution } from '../actions/burdens.js'
import { isIntroductory } from '../definition/gameConfig.js'
import { MachineState } from '../definition/states.js'
import { explorableHexes } from '../model/exploring.js'
import { hasFieldwork } from '../model/fieldwork.js'
import { newFieldTurn } from '../model/gameState.js'
import type { HydratedAntiquityPlayerState } from '../model/playerState.js'
import { isPolluting, pollutableHexes, readyPolluters } from '../model/pollution.js'
import { mustChooseStores } from '../model/storing.js'
import type { AntiquityContext } from './handler.js'

export function startRound(context: AntiquityContext): MachineState {
    context.addSystemAction(StartRound)
    return MachineState.Resolving
}

export function openCityBuilding({ gameState }: AntiquityContext): MachineState {
    gameState.activePlayerIds = gameState.contenders().map(({ playerId }) => playerId)
    return MachineState.BuildingCities
}

export function closeCityBuilding(context: AntiquityContext): MachineState {
    if (context.gameState.activePlayerIds.length > 0) return MachineState.BuildingCities
    context.addSystemAction(RevealCities, { revealsInfo: true })
    return MachineState.Resolving
}

export function openCountryside(context: AntiquityContext): MachineState {
    const [first] = context.gameState.contenders()
    return first ? takeFieldTurn(context, first) : openStoring(context)
}

function takeFieldTurn(
    context: AntiquityContext,
    from: HydratedAntiquityPlayerState
): MachineState {
    const { gameState } = context
    gameState.fieldTurn = undefined
    const order = gameState.contenders()
    const next = order.slice(order.indexOf(from)).find((player) => hasFieldwork(gameState, player))
    if (!next) return openStoring(context)
    gameState.fieldTurn = newFieldTurn()
    gameState.activePlayerIds = [next.playerId]
    gameState.turnManager.startTurn(next.playerId, gameState.actionCount)
    return MachineState.WorkingCountryside
}

// The turn goes on with nothing left to build or clean, for the order of the harvests.
export function continueFieldTurn(context: AntiquityContext, playerId: string): MachineState {
    const { gameState } = context
    if (gameState.activePlayerIds.includes(playerId)) return MachineState.WorkingCountryside
    gameState.turnManager.endTurn(gameState.actionCount)
    const order = gameState.contenders()
    const next = order[order.indexOf(gameState.getPlayerState(playerId)) + 1]
    if (next) return takeFieldTurn(context, next)
    gameState.fieldTurn = undefined
    return openStoring(context)
}

function openStoring(context: AntiquityContext): MachineState {
    context.gameState.activePlayerIds = []
    context.addSystemAction(SpoilGoods)
    return MachineState.Resolving
}

export function chooseStores({ gameState }: AntiquityContext): boolean {
    gameState.activePlayerIds = gameState
        .contenders()
        .filter(mustChooseStores)
        .map(({ playerId }) => playerId)
    return gameState.activePlayerIds.length > 0
}

export function openHarvest(context: AntiquityContext): MachineState {
    context.addSystemAction(Harvest)
    return MachineState.Resolving
}

export function continueExploring(
    context: AntiquityContext,
    after?: HydratedAntiquityPlayerState
): MachineState {
    const { gameState } = context
    const order = gameState.contenders()
    const waiting = after ? order.slice(order.indexOf(after) + 1) : order
    const next = waiting.find((player) => explorableHexes(gameState, player).length > 0)
    gameState.activePlayerIds = next ? [next.playerId] : []
    if (next) return MachineState.Exploring
    context.addSystemAction(isIntroductory(context.gameConfig) ? CheckVictory : SufferFamine)
    return MachineState.Resolving
}

export function continueFamine(context: AntiquityContext): MachineState {
    const { gameState } = context
    gameState.activePlayerIds = gameState
        .contenders()
        .filter(({ gravesDue }) => gravesDue > 0)
        .map(({ playerId }) => playerId)
    if (gameState.activePlayerIds.length > 0) return MachineState.BuryingFamine
    context.addSystemAction(RaiseFamine)
    return MachineState.Resolving
}

export function continuePolluting(context: AntiquityContext): MachineState {
    const { gameState } = context
    const ready = readyPolluters(gameState)
    if (ready.length > 0) gameState.pollutionWaves += 1
    for (const player of ready) {
        const duty = player.pollution
        if (!duty) continue
        duty.wave = gameState.pollutionWaves
        gameState.setActive(player.playerId)
        const room = pollutableHexes(gameState, player)
        if (room.length > duty.amount) continue
        context.addSystemAction(PlacePollution, { playerId: player.playerId, hexes: room })
    }
    for (const player of gameState.contenders()) {
        if (player.gravesDue > 0) gameState.setActive(player.playerId)
    }
    if (gameState.contenders().some(isPolluting)) return MachineState.Polluting
    context.addSystemAction(CheckVictory)
    return MachineState.Resolving
}

export function afterJudgement(context: AntiquityContext): MachineState {
    return context.gameState.result === undefined ? startRound(context) : MachineState.EndOfGame
}
