import { assertExists, type GameAction } from '@tabletop/common'
import {
    Phase,
    TRANSPORTER_NAMES,
    isBoard,
    isBombBuilding,
    isBreakWall,
    isBreedDonkeys,
    isBuild,
    isBuildBridge,
    isBuildPowerLine,
    isBuildRoad,
    isBuildWall,
    isBuyBrick,
    isDigShaft,
    isDropGoods,
    isEndPhase,
    isFly,
    isLandPlane,
    isMakeTransporter,
    isMove,
    isMoveGoods,
    isPlaceHolder,
    isProduce,
    isResearch,
    isStrengthen,
    isTakeTrain,
    isUnload,
    isUpgradeFactory,
    type HydratedRoadsAndBoatsGameState,
    type MoveGoods
} from '@tabletop/roads-and-boats'
import { goodName, goodsWords } from './goodWords.js'
import { PHASE_VERBS, aBuilding } from './landWords.js'

type State = HydratedRoadsAndBoatsGameState

export function lostWords(state: State, action: GameAction): string {
    if (isEndPhase(action)) return `You cannot finish ${PHASE_VERBS[action.phase]} yet.`
    if (isBuyBrick(action) && state.getPlayerState(action.playerId).phase !== Phase.Wonder) {
        return 'You can build something before you lay the bricks you planned.'
    }
    const journey = lostJourney(state, action)
    if (journey) {
        return `The ${nameIn(state, journey.transporterId)} can no longer ${journey.work}.`
    }
    const work = lostWork(action)
    assertExists(work, `Nothing says what ${action.type} was to do`)
    return `You can no longer ${work}.`
}

// It can be gone, or not have been made after all.
function nameIn({ transporters }: State, transporterId: string): string {
    const transporter = transporters.find(({ id }) => id === transporterId)
    return transporter ? TRANSPORTER_NAMES[transporter.kind] : 'transporter'
}

function lostJourney(
    state: State,
    action: GameAction
): { transporterId: string; work: string } | undefined {
    const by = ({ transporterId }: { transporterId: string }, work: string) => ({
        transporterId,
        work
    })
    if (isMoveGoods(action)) return by(action, lostTransfer(action))
    if (isMove(action)) return by(action, 'go there')
    if (isFly(action)) return by(action, 'fly there')
    if (isLandPlane(action)) return by(action, 'land there')
    if (isTakeTrain(action)) return by(action, 'take that train')
    if (isDropGoods(action)) return by(action, 'drop its goods there')
    if (isUnload(action)) return by(action, 'be unloaded there')
    if (isBoard(action)) {
        return by(action, `go onto the ${nameIn(state, action.carrierId)}`)
    }
    return undefined
}

function lostTransfer({ from, to, goods }: MoveGoods): string {
    const what = goodsWords(goods)
    if (isPlaceHolder(from)) return `load ${what}`
    return isPlaceHolder(to) ? `unload ${what} there` : `pass on ${what}`
}

function lostWork(action: GameAction): string | undefined {
    if (isProduce(action)) return `make ${goodName(action.good, 2)} there`
    if (isMakeTransporter(action)) return 'make a transporter there'
    if (isResearch(action)) return 'do that research'
    if (isUpgradeFactory(action)) return 'improve that factory'
    if (isBreedDonkeys(action)) return 'breed donkeys there'
    if (isBuild(action)) return `build ${aBuilding(action.building)} there`
    if (isDigShaft(action)) return 'dig a new mine shaft there'
    if (isBuildRoad(action)) return 'build that road'
    if (isBuildBridge(action)) return 'build that bridge'
    if (isBuildPowerLine(action)) return 'build that power line'
    if (isBuildWall(action)) return 'build that wall'
    if (isBreakWall(action)) return 'break that wall'
    if (isStrengthen(action)) return 'strengthen that building'
    if (isBombBuilding(action)) return 'bomb that building'
    if (isBuyBrick(action)) return 'pay for the bricks you planned'
    return undefined
}
