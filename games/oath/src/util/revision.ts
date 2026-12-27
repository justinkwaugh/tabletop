import type { OathGameState } from '../model/gameState.js'

/** Stored games keep the rules they were recorded under; a state without a revision predates them all. */
export enum OathRevision {
    TurnFlow = 1,
    CostsAndFacedownModifiers = 2,
    PlanCostsAndSearchPlays = 3,
    CardFixes1 = 4,
    EngineFixes2 = 5,
    UiBatch1 = 6,
    EngineFixes3 = 7,
    EngineFixes4 = 8,
    EngineFixes5 = 9,
    EngineFixes6 = 10,
    EngineFixes7 = 11,
    EngineFixes8 = 12,
    EngineFixes9 = 13,
    EngineFixes10 = 14,
    EngineFixes11 = 15,
    EngineFixes12 = 16,
    EngineFixes13 = 17,
    EngineFixes14 = 18,
    EngineFixes15 = 19,
    EngineFixes16 = 20,
    EngineFixes17 = 21,
    EngineFixes18 = 22,
    EngineFixes19 = 23,
    EngineFixes20 = 24,
    EngineFixes21 = 25,
    EngineFixes22 = 26,
    EngineFixes23 = 27,
    EngineFixes24 = 28,
    EngineFixes25 = 29,
    /** R-8 — a won game writes its chronicle before the result (R-3, R-8). */
    Chronicle = 30,
    EngineFixes26 = 31,
    EngineFixes27 = 32,
    EngineFixes28 = 33,
    EngineFixes29 = 34,
    /** R-9.4 — the denizens the chronicle's map discards to the Cradle's pile are in the table's record of its backs. */
    EngineFixes30 = 35,
    /** R-4.3.2-H1 — Ancient Binding burns the secrets on cards its user would take at the Rest. */
    EngineFixes31 = 36,
    /**
     * R-1.9 — a continued game's non-Chancellors choose their boards in turn order before setup;
     * before it, R-1.9-H1 kept or dealt them.
     */
    ChosenBoards = 37
}

export const CURRENT_OATH_REVISION = OathRevision.ChosenBoards

export function isAtLeastOathRevision(
    state: Pick<OathGameState, 'oathRevision'>,
    revision: OathRevision
): boolean {
    return (state.oathRevision ?? 0) >= revision
}
