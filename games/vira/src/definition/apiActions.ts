import { Bid } from '../actions/bid.js'
import { DeclareMisar } from '../actions/declareMisar.js'
import { Discard } from '../actions/discard.js'
import { Exchange } from '../actions/exchange.js'
import { NameTrump } from '../actions/nameTrump.js'
import { Pass } from '../actions/pass.js'
import { PlayCard } from '../actions/playCard.js'
import { Stand } from '../actions/stand.js'
import { Surrender } from '../actions/surrender.js'
import { TurnAgain } from '../actions/turnAgain.js'
import { Upgrade } from '../actions/upgrade.js'
import { ActionType } from './actions.js'

export const ViraApiActions = {
    [ActionType.Bid]: Bid,
    [ActionType.Pass]: Pass,
    [ActionType.Upgrade]: Upgrade,
    [ActionType.TurnAgain]: TurnAgain,
    [ActionType.NameTrump]: NameTrump,
    [ActionType.DeclareMisar]: DeclareMisar,
    [ActionType.Discard]: Discard,
    [ActionType.Exchange]: Exchange,
    [ActionType.Stand]: Stand,
    [ActionType.Surrender]: Surrender,
    [ActionType.PlayCard]: PlayCard
}
