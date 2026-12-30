import { assertExists, type GameAction } from '@tabletop/common'
import {
    TRANSPORTER_NAMES,
    isBoard,
    isBombBuilding,
    isBreakWall,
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
    isMove,
    isMoveGoods,
    isPlaceHolder,
    isStrengthen,
    isTakeTrain,
    isUnload,
    type HydratedRoadsAndBoatsGameState,
    type MoveGoods
} from '@tabletop/roads-and-boats'
import { goodsWords } from './goodWords.js'
import { PHASE_VERBS, aBuilding } from './landWords.js'

type State = HydratedRoadsAndBoatsGameState

export function lostWords(state: State, action: GameAction): string {
    if (isEndPhase(action)) return `You cannot finish ${PHASE_VERBS[action.phase]} yet.`
    const journey = lostJourney(state, action)
    if (journey) {
        const { kind } = state.transporter(journey.transporterId)
        return `The ${TRANSPORTER_NAMES[kind]} can no longer ${journey.work}.`
    }
    const work = lostWork(action)
    assertExists(work, `Nothing says what ${action.type} was to do`)
    return `You can no longer ${work}.`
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
        const { kind } = state.transporter(action.carrierId)
        return by(action, `go onto the ${TRANSPORTER_NAMES[kind]}`)
    }
    return undefined
}

function lostTransfer({ from, to, goods }: MoveGoods): string {
    const what = goodsWords(goods)
    if (isPlaceHolder(from)) return `load ${what}`
    return isPlaceHolder(to) ? `unload ${what} there` : `pass on ${what}`
}

function lostWork(action: GameAction): string | undefined {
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
