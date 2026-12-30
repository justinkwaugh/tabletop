import { SubmitBuild, WithdrawBuild } from '../actions/building.js'
import { PlayCard } from '../actions/cards.js'
import { SetFocus, PassFocus } from '../actions/focus.js'
import { AdvanceResearch } from '../actions/research.js'
import { SellCars } from '../actions/selling.js'
import { ActionType } from './actions.js'

export const HorselessApiActions = {
    [ActionType.SubmitBuild]: SubmitBuild,
    [ActionType.WithdrawBuild]: WithdrawBuild,
    [ActionType.AdvanceResearch]: AdvanceResearch,
    [ActionType.SetFocus]: SetFocus,
    [ActionType.PassFocus]: PassFocus,
    [ActionType.SellCars]: SellCars,
    [ActionType.PlayCard]: PlayCard
}
