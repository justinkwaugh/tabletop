import { ChooseContract } from '../actions/chooseContract.js'
import { Pass } from '../actions/pass.js'
import { PlayCard } from '../actions/playCard.js'
import { ActionType } from './actions.js'

export const CoiffeurJassApiActions = {
    [ActionType.Pass]: Pass,
    [ActionType.ChooseContract]: ChooseContract,
    [ActionType.PlayCard]: PlayCard
}
