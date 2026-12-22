import type * as Type from 'typebox'
import { DeclineArmut, PassArmut, ReturnArmut, TakeArmut } from '../actions/armut.js'
import { Announce } from '../actions/announce.js'
import { ForceAnnouncement } from '../actions/forceAnnouncement.js'
import { DealHand } from '../actions/dealHand.js'
import { EndHand } from '../actions/endHand.js'
import { PlayCard } from '../actions/playCard.js'
import { Reserve } from '../actions/reserve.js'
import { ResolveReservations } from '../actions/resolveReservations.js'
import { ActionType } from './actions.js'

export const DoppelkopfActionSchemas = {
    [ActionType.DealHand]: DealHand,
    [ActionType.Reserve]: Reserve,
    [ActionType.ResolveReservations]: ResolveReservations,
    [ActionType.PassArmut]: PassArmut,
    [ActionType.TakeArmut]: TakeArmut,
    [ActionType.DeclineArmut]: DeclineArmut,
    [ActionType.ReturnArmut]: ReturnArmut,
    [ActionType.Announce]: Announce,
    [ActionType.ForceAnnouncement]: ForceAnnouncement,
    [ActionType.PlayCard]: PlayCard,
    [ActionType.EndHand]: EndHand
} satisfies Record<ActionType, Type.TSchema>
