import { assertExists } from '@tabletop/common'
import { KINGDOM_IDS, type KingdomId } from '../components/kingdoms.js'
import { NationId } from '../components/nations.js'
import { MachineState } from '../definition/states.js'
import { NationStatus, type HydratedUrGameState } from './gameState.js'
import { rivalsOf } from './land.js'
import { settlementOver } from './rounds.js'
import {
    AUTOPASS_STOPS,
    AutopassStop,
    type Autopass,
    type AutopassBaseline,
    type AutopassStopReason
} from './autopassState.js'

export * from './autopassState.js'

// Autopass passes a player's settlement turns for the rest of the phase (ADR 0007), until a
// change they asked to hear about happens.

export function declaredAutopass(
    state: HydratedUrGameState,
    playerId: string
): Autopass | undefined {
    return state.settlement?.autopass?.find((autopass) => autopass.playerId === playerId)
}

export function standingAutopass(
    state: HydratedUrGameState,
    playerId: string
): Autopass | undefined {
    const declared = declaredAutopass(state, playerId)
    return declared?.stopped ? undefined : declared
}

// Why a player may not declare or withdraw an autopass now. One declared in a turn they have
// bought or sold in starts on their next turn.
export function autopassBlock(state: HydratedUrGameState, playerId: string): string | undefined {
    if (state.machineState !== MachineState.Settlement || !state.settlement)
        return 'Autopass is for the settlement phase'
    if (!state.players.some((player) => player.playerId === playerId))
        return 'Only a seated player can autopass'
    if (settlementOver(state)) return 'The settlement phase is over'
    return undefined
}

export function setAutopass(
    state: HydratedUrGameState,
    playerId: string,
    stops: readonly AutopassStop[] | undefined
) {
    const settlement = state.settlement
    assertExists(settlement, 'Autopass is for the settlement phase')
    const others = (settlement.autopass ?? []).filter((item) => item.playerId !== playerId)
    const ordered = AUTOPASS_STOPS.filter((stop) => stops?.includes(stop))
    settlement.autopass = stops
        ? [...others, { playerId, stops: ordered, baseline: autopassBaseline(state, playerId) }]
        : others
}

export function stopAutopass(
    state: HydratedUrGameState,
    playerId: string,
    reason: AutopassStopReason
) {
    const declared = declaredAutopass(state, playerId)
    assertExists(declared, 'Only a declared autopass stops')
    declared.stopped = reason
    declared.stoppedAtTurn = state.turnManager.currentTurn()?.start
}

// After a pass it made, the autopass compares against the position as it is now.
export function lookAgain(state: HydratedUrGameState, playerId: string) {
    const declared = declaredAutopass(state, playerId)
    assertExists(declared, 'Only a declared autopass passes')
    declared.baseline = autopassBaseline(state, playerId)
}

function ruledKingdoms(state: HydratedUrGameState, playerId: string): KingdomId[] {
    return KINGDOM_IDS.filter((kingdomId) => state.kingdom(kingdomId).monarchId === playerId)
}

function rivalsIn(state: HydratedUrGameState, kingdomIds: KingdomId[]) {
    return kingdomIds.flatMap((kingdomId) =>
        rivalsOf(state, kingdomId).map((playerId) => ({ kingdomId, playerId }))
    )
}

function barahshumDissolved(state: HydratedUrGameState): boolean {
    return state.nation(NationId.Barahshum).status === NationStatus.Dissolved
}

function autopassBaseline(state: HydratedUrGameState, playerId: string): AutopassBaseline {
    const ruled = ruledKingdoms(state, playerId)
    return {
        primogeniture: state.primogeniture.holderId === playerId,
        ruled,
        rivals: rivalsIn(state, ruled),
        sales: state.settlement?.saleCount ?? 0,
        barahshumDissolved: barahshumDissolved(state)
    }
}

// The first change since the autopass last looked that it was asked to stop for.
export function autopassStopReason(
    state: HydratedUrGameState,
    autopass: Autopass
): AutopassStopReason | undefined {
    const { playerId, stops, baseline } = autopass
    const holderId = state.primogeniture.holderId
    if (stops.includes(AutopassStop.Outbid) && baseline.primogeniture && holderId !== playerId)
        return { code: AutopassStop.Outbid, playerId: holderId }
    if (stops.includes(AutopassStop.Monarchy)) {
        for (const kingdomId of baseline.ruled) {
            const monarchId = state.kingdom(kingdomId).monarchId
            if (monarchId !== undefined && monarchId !== playerId)
                return { code: AutopassStop.Monarchy, kingdomId, playerId: monarchId, lost: true }
        }
        const tie = rivalsIn(state, ruledKingdoms(state, playerId)).find(
            (rival) =>
                !baseline.rivals.some(
                    (known) =>
                        known.kingdomId === rival.kingdomId && known.playerId === rival.playerId
                )
        )
        if (tie) return { code: AutopassStop.Monarchy, ...tie, lost: false }
    }
    if (
        stops.includes(AutopassStop.LandSold) &&
        (state.settlement?.saleCount ?? 0) > baseline.sales
    )
        return { code: AutopassStop.LandSold }
    if (
        stops.includes(AutopassStop.Barahshum) &&
        !baseline.barahshumDissolved &&
        barahshumDissolved(state)
    )
        return { code: AutopassStop.Barahshum }
    return undefined
}

// The `instructedBy` key of the turn an autopass plays (ADR 0007).
export function autopassTurnKey(state: HydratedUrGameState): string | undefined {
    const turn = state.turnManager.currentTurn()
    return turn ? `autopass@${turn.start}` : undefined
}
