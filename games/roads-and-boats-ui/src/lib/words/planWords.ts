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
    isPassWonder,
    isPlaceHolder,
    isProduce,
    isResearch,
    isStrengthen,
    isTakeTrain,
    isUnload,
    isUpgradeFactory,
    type HydratedRoadsAndBoatsGameState,
    type Land,
    type MoveGoods,
    type TileId,
    type TransporterKind
} from '@tabletop/roads-and-boats'
import { traceOf } from '$lib/history/trace.js'
import { goodName, goodsWords } from './goodWords.js'
import { PHASE_VERBS, aBuilding, atTile, tileWords } from './landWords.js'

type State = HydratedRoadsAndBoatsGameState

// How a step names its tile and its piece, next to a button that shows them or without one.
type Naming = { readonly at: string; readonly to: string; readonly one: string }
const SHOWN: Naming = { at: ' there', to: ' there', one: 'that' }

/** What waits in a plan, with what the same transporter does in a row told together. */
export type WaitingSteps = {
    readonly transporterId?: string
    /** Undefined also for a transporter that is still to be made. */
    readonly kind?: TransporterKind
    readonly words: readonly string[]
}

export function waitingSteps(
    state: State,
    land: Land,
    steps: readonly { readonly action: GameAction; readonly tile?: TileId }[]
): WaitingSteps[] {
    const told: WaitingSteps[] = []
    for (const { action, tile } of steps) {
        const { transporterId, work } = waitingWork(state, land, action, tile)
        const last = told.at(-1)
        if (last && transporterId !== undefined && last.transporterId === transporterId) {
            told[told.length - 1] = { ...last, words: [...last.words, work] }
            continue
        }
        const kind = state.transporters.find(({ id }) => id === transporterId)?.kind
        told.push({ transporterId, kind, words: [work] })
    }
    return told
}

function waitingWork(
    state: State,
    land: Land,
    action: GameAction,
    tile: TileId | undefined
): { transporterId?: string; work: string } {
    if (isEndPhase(action)) return { work: `finish ${PHASE_VERBS[action.phase]}` }
    if (isPassWonder(action)) return { work: 'lay no more bricks' }
    if (isBuyBrick(action)) return { work: 'lay a brick' }
    if (isResearch(action)) return { work: 'do research' }
    const naming = (on: TileId | undefined): Naming => ({
        at: on === undefined ? '' : ` ${atTile(state, land, on)}`,
        to: on === undefined ? '' : ` to ${tileWords(state, land, on)}`,
        one: 'a'
    })
    // By then a transporter is no longer where it is now.
    const goal = traceOf(action, state).tiles.at(-1)
    const journey = journeyOf(state, action, naming(goal))
    if (journey) return journey
    const work = workOf(action, naming(tile))
    assertExists(work, `Nothing says what ${action.type} is to do`)
    return { work }
}

export function lostWords(state: State, action: GameAction): string {
    if (isEndPhase(action)) return `You cannot finish ${PHASE_VERBS[action.phase]} yet.`
    if (isBuyBrick(action) && state.getPlayerState(action.playerId).phase !== Phase.Wonder) {
        return 'You can build something before you lay the bricks you planned.'
    }
    const journey = journeyOf(state, action, SHOWN)
    if (journey) {
        return `The ${nameIn(state, journey.transporterId)} can no longer ${journey.work}.`
    }
    const work = workOf(action, SHOWN)
    assertExists(work, `Nothing says what ${action.type} was to do`)
    return `You can no longer ${work}.`
}

// It can be gone, or not have been made after all.
function nameIn({ transporters }: State, transporterId: string): string {
    const transporter = transporters.find(({ id }) => id === transporterId)
    return transporter ? TRANSPORTER_NAMES[transporter.kind] : 'transporter'
}

function journeyOf(
    state: State,
    action: GameAction,
    naming: Naming
): { transporterId: string; work: string } | undefined {
    const by = ({ transporterId }: { transporterId: string }, work: string) => ({
        transporterId,
        work
    })
    if (isMoveGoods(action)) return by(action, transferOf(action, naming))
    if (isMove(action)) return by(action, `go${naming.to}`)
    if (isFly(action)) return by(action, `fly${naming.to}`)
    if (isLandPlane(action)) return by(action, `land${naming.at}`)
    if (isTakeTrain(action)) return by(action, `take ${naming.one} train`)
    if (isDropGoods(action)) return by(action, `drop its goods${naming.at}`)
    if (isUnload(action)) return by(action, `be unloaded${naming.at}`)
    if (isBoard(action)) {
        return by(action, `go onto the ${nameIn(state, action.carrierId)}`)
    }
    return undefined
}

function transferOf({ from, to, goods }: MoveGoods, { at }: Naming): string {
    const what = goodsWords(goods)
    if (isPlaceHolder(from)) return `load ${what}`
    return isPlaceHolder(to) ? `unload ${what}${at}` : `pass on ${what}`
}

function workOf(action: GameAction, { at, one }: Naming): string | undefined {
    if (isProduce(action)) return `make ${goodName(action.good, 2)}${at}`
    if (isMakeTransporter(action)) return `make a transporter${at}`
    if (isResearch(action)) return 'do that research'
    if (isUpgradeFactory(action)) return `improve ${one} factory`
    if (isBreedDonkeys(action)) return `breed donkeys${at}`
    if (isBuild(action)) return `build ${aBuilding(action.building)}${at}`
    if (isDigShaft(action)) return `dig a new mine shaft${at}`
    if (isBuildRoad(action)) return `build ${one} road`
    if (isBuildBridge(action)) return `build ${one} bridge`
    if (isBuildPowerLine(action)) return `build ${one} power line`
    if (isBuildWall(action)) return `build ${one} wall`
    if (isBreakWall(action)) return `break ${one} wall`
    if (isStrengthen(action)) return `strengthen ${one} building`
    if (isBombBuilding(action)) return `bomb ${one} building`
    if (isBuyBrick(action)) return 'pay for the bricks you planned'
    return undefined
}
