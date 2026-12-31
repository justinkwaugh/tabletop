import type * as Type from 'typebox'
import { Bid } from '../actions/bid.js'
import { DealHand } from '../actions/dealHand.js'
import { DeclareMisar } from '../actions/declareMisar.js'
import { Discard } from '../actions/discard.js'
import { EndHand } from '../actions/endHand.js'
import { Exchange } from '../actions/exchange.js'
import { NameTrump } from '../actions/nameTrump.js'
import { Pass } from '../actions/pass.js'
import { PlayCard } from '../actions/playCard.js'
import { ShowHand } from '../actions/showHand.js'
import { Stand } from '../actions/stand.js'
import { Surrender } from '../actions/surrender.js'
import { TakeStock } from '../actions/takeStock.js'
import { TurnAgain } from '../actions/turnAgain.js'
import { TurnCards } from '../actions/turnCards.js'
import { Upgrade } from '../actions/upgrade.js'
import { ActionType } from './actions.js'

export const ViraActionSchemas = {
    [ActionType.DealHand]: DealHand,
    [ActionType.Bid]: Bid,
    [ActionType.Pass]: Pass,
    [ActionType.Upgrade]: Upgrade,
    [ActionType.TurnCards]: TurnCards,
    [ActionType.TurnAgain]: TurnAgain,
    [ActionType.NameTrump]: NameTrump,
    [ActionType.DeclareMisar]: DeclareMisar,
    [ActionType.TakeStock]: TakeStock,
    [ActionType.Discard]: Discard,
    [ActionType.Exchange]: Exchange,
    [ActionType.Stand]: Stand,
    [ActionType.Surrender]: Surrender,
    [ActionType.ShowHand]: ShowHand,
    [ActionType.PlayCard]: PlayCard,
    [ActionType.EndHand]: EndHand
} satisfies Record<ActionType, Type.TSchema>
