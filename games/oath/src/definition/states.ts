import { assertExists } from '@tabletop/common'

export enum MachineState {
    /** R-1.9 — from the chosen-boards revision, a continued game's boards are chosen first. */
    ChooseBoard = 'ChooseBoard',
    /** R-1.19 through R-1.23.3. */
    Setup = 'Setup',
    /** R-4.1. */
    WakePhase = 'WakePhase',
    /** R-4.2. */
    ActPhase = 'ActPhase',
    /** R-4.3, plus the round boundary; R-3.3's end die there before the turn-flow revision. */
    RestPhase = 'RestPhase',
    /** R-3.3 — the Chancellor rolls the end die before the next round's first Wake. */
    EndOfRound = 'EndOfRound',
    /** R-5.1.3, R-5.1.4 */
    Searching = 'Searching',
    /** R-5.5.5 — from revision 7, the attacker picks where the skulls kill. */
    CampaignSkullLosses = 'CampaignSkullLosses',
    /** R-5.5.5 */
    CampaignSacrifice = 'CampaignSacrifice',
    /** R-5.5.3, R-7.5.2 */
    CampaignPlans = 'CampaignPlans',
    /** R-5.5.6.a */
    CampaignDefeat = 'CampaignDefeat',
    /** R-5.5.7 */
    CampaignVictory = 'CampaignVictory',
    /** R-2.11.b — the outgoing title holder is on the clock. */
    OathkeeperChoice = 'OathkeeperChoice',
    /** R-X.1 — the asked player is on the clock; the asking turn is held. */
    ConsentRequest = 'ConsentRequest',
    PowerQuestion = 'PowerQuestion',
    /** R-8 — from the chronicle revision, the won game's chronicle is written before the result. */
    Chronicle = 'Chronicle',
    EndOfGame = 'EndOfGame'
}

export function toMachineState(value: string): MachineState {
    const state = Object.values(MachineState).find((candidate) => candidate === value)
    assertExists(state, `${value} is not an Oath machine state`)
    return state
}
