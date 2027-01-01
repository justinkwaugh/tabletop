import type * as Type from 'typebox'
import { ActionType } from './actions.js'
import { Bid } from '../actions/bid.js'
import { RevealBids } from '../actions/revealBids.js'
import { Start } from '../actions/start.js'
import { PlayCard } from '../actions/playCard.js'
import { ActivateTerritory } from '../actions/activateTerritory.js'
import { DiscardForWild } from '../actions/discardForWild.js'
import { Reorient } from '../actions/reorient.js'
import { DrawCards } from '../actions/drawCards.js'
import { EndTurn } from '../actions/endTurn.js'
import { Pass } from '../actions/pass.js'
import { CallEnd } from '../actions/callEnd.js'
import { UsePower } from '../actions/usePower.js'
import { SkipPower } from '../actions/skipPower.js'
import { TurnOverCard } from '../actions/turnOverCard.js'
import { PayTribute } from '../actions/payTribute.js'
import { ScoreGame } from '../actions/scoreGame.js'

export const ZarcanaActionSchemas = {
    [ActionType.Bid]: Bid,
    [ActionType.RevealBids]: RevealBids,
    [ActionType.Start]: Start,
    [ActionType.PlayCard]: PlayCard,
    [ActionType.ActivateTerritory]: ActivateTerritory,
    [ActionType.DiscardForWild]: DiscardForWild,
    [ActionType.Reorient]: Reorient,
    [ActionType.DrawCards]: DrawCards,
    [ActionType.EndTurn]: EndTurn,
    [ActionType.Pass]: Pass,
    [ActionType.CallEnd]: CallEnd,
    [ActionType.UsePower]: UsePower,
    [ActionType.SkipPower]: SkipPower,
    [ActionType.TurnOverCard]: TurnOverCard,
    [ActionType.PayTribute]: PayTribute,
    [ActionType.ScoreGame]: ScoreGame
} satisfies Record<ActionType, Type.TSchema>
