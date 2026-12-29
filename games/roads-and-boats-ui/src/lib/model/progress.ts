import {
    MachineState,
    PHASES,
    Phase,
    phaseRank,
    type HydratedRoadsAndBoatsGameState
} from '@tabletop/roads-and-boats'

type State = HydratedRoadsAndBoatsGameState

const SETUP = [MachineState.Auctioning, MachineState.ChoosingHomes]
const PLAYER_BY_PLAYER = [MachineState.Working, MachineState.Resolving, MachineState.SettingOrder]
const AT_THE_WONDER = [
    MachineState.Trading,
    MachineState.BuildingWonder,
    MachineState.GivingUpBoats,
    MachineState.Fleeing
]

export function isSetup({ turn, machineState }: State): boolean {
    return turn === 0 || SETUP.includes(machineState)
}

export function playerAtTable({ oneAtATime, activePlayerIds }: State): string | undefined {
    return oneAtATime ? activePlayerIds.at(0) : undefined
}

// The plants are fired for the production of the turn to come.
export function turnOf({ turn, machineState }: State): number {
    return machineState === MachineState.FiringPlants ? turn + 1 : turn
}

export function phaseOf(state: State, playerId?: string): Phase {
    if (AT_THE_WONDER.includes(state.machineState)) return Phase.Wonder
    if (!PLAYER_BY_PLAYER.includes(state.machineState)) return Phase.Production
    return playerId === undefined ? unfinishedPhase(state) : state.getPlayerState(playerId).phase
}

function unfinishedPhase({ setting, players }: State): Phase {
    return setting?.phase ?? PHASES[Math.min(...players.map(({ phase }) => phaseRank(phase)))]
}
