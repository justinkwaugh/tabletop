import { DeclineArmut, PassArmut, ReturnArmut, TakeArmut } from '../actions/armut.js'
import { Announce } from '../actions/announce.js'
import { PlayCard } from '../actions/playCard.js'
import { Reserve } from '../actions/reserve.js'
import { ActionType } from './actions.js'

export const DoppelkopfApiActions = {
    [ActionType.Reserve]: Reserve,
    [ActionType.PassArmut]: PassArmut,
    [ActionType.TakeArmut]: TakeArmut,
    [ActionType.DeclineArmut]: DeclineArmut,
    [ActionType.ReturnArmut]: ReturnArmut,
    [ActionType.Announce]: Announce,
    [ActionType.PlayCard]: PlayCard
}
