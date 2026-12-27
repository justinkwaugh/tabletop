import type * as Type from 'typebox'
import { ChooseContract } from '../actions/chooseContract.js'
import { DealHand } from '../actions/dealHand.js'
import { EndHand } from '../actions/endHand.js'
import { Pass } from '../actions/pass.js'
import { PlayCard } from '../actions/playCard.js'
import { SettleSlate } from '../actions/settleSlate.js'
import { ActionType } from './actions.js'

export const CoiffeurJassActionSchemas = {
    [ActionType.DealHand]: DealHand,
    [ActionType.Pass]: Pass,
    [ActionType.ChooseContract]: ChooseContract,
    [ActionType.PlayCard]: PlayCard,
    [ActionType.EndHand]: EndHand,
    [ActionType.SettleSlate]: SettleSlate
} satisfies Record<ActionType, Type.TSchema>
