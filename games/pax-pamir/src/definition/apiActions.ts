import { Campaign } from '../actions/campaign.js'
import { AnswerPlayer, AskPlayer, DeclineOffer } from '../actions/deals.js'
import { ChooseLoyalty } from '../actions/loyalty.js'
import {
    Assassinate,
    Bribe,
    BuyGift,
    Commerce,
    CounterEspionage,
    GiveRupees,
    Tax,
    Travel
} from '../actions/special.js'
import { BuyCard, DiscardCard, PlayCard } from '../actions/standard.js'
import {
    KeepCards,
    LoseMinister,
    PayDebt,
    PlaceUnit,
    ShedHand,
    TakeRupee,
    TrimTableau
} from '../actions/tasks.js'
import { EndTurn } from '../actions/turn.js'
import { ActionType } from './actions.js'

export const PaxApiActions = {
    [ActionType.ChooseLoyalty]: ChooseLoyalty,
    [ActionType.DiscardCard]: DiscardCard,
    [ActionType.BuyCard]: BuyCard,
    [ActionType.PlayCard]: PlayCard,
    [ActionType.Travel]: Travel,
    [ActionType.CounterEspionage]: CounterEspionage,
    [ActionType.Bribe]: Bribe,
    [ActionType.Assassinate]: Assassinate,
    [ActionType.Commerce]: Commerce,
    [ActionType.BuyGift]: BuyGift,
    [ActionType.GiveRupees]: GiveRupees,
    [ActionType.Tax]: Tax,
    [ActionType.Campaign]: Campaign,
    [ActionType.PlaceUnit]: PlaceUnit,
    [ActionType.PayDebt]: PayDebt,
    [ActionType.LoseMinister]: LoseMinister,
    [ActionType.TakeRupee]: TakeRupee,
    [ActionType.KeepCards]: KeepCards,
    [ActionType.ShedHand]: ShedHand,
    [ActionType.TrimTableau]: TrimTableau,
    [ActionType.AskPlayer]: AskPlayer,
    [ActionType.DeclineOffer]: DeclineOffer,
    [ActionType.AnswerPlayer]: AnswerPlayer,
    [ActionType.EndTurn]: EndTurn
}
