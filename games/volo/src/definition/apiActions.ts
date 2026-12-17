import { ActionType } from './actions.js'
import { AddBird } from '../actions/addBird.js'
import { Fly } from '../actions/fly.js'
import { KeepRegion } from '../actions/keepRegion.js'
import { Pass } from '../actions/pass.js'

export const VoloApiActions = {
    [ActionType.AddBird]: AddBird,
    [ActionType.Fly]: Fly,
    [ActionType.KeepRegion]: KeepRegion,
    [ActionType.Pass]: Pass
}
