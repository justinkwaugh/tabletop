import {
    Conscript,
    FreePrisoner,
    HideCard,
    Imprison,
    PayKohINoor,
    RecruitSpy,
    RecruitTribe,
    Terrorize
} from '../actions/capabilities.js'
import { GiveUpPiece, PayOverhead, Reinforce, WithdrawUnits } from '../actions/news.js'
import { Campaign } from '../actions/campaign.js'
import { AnswerPlan, OrderCapability } from '../actions/interrupts.js'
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
    TakeBadal,
    TakeRupee,
    TrimTableau
} from '../actions/tasks.js'
import { EndTurn } from '../actions/turn.js'
import { ChangeRegime, Consolidate } from '../actions/wazirs.js'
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
    [ActionType.Consolidate]: Consolidate,
    [ActionType.ChangeRegime]: ChangeRegime,
    [ActionType.PlaceUnit]: PlaceUnit,
    [ActionType.PayDebt]: PayDebt,
    [ActionType.LoseMinister]: LoseMinister,
    [ActionType.TakeRupee]: TakeRupee,
    [ActionType.KeepCards]: KeepCards,
    [ActionType.ShedHand]: ShedHand,
    [ActionType.TrimTableau]: TrimTableau,
    [ActionType.TakeBadal]: TakeBadal,
    [ActionType.Conscript]: Conscript,
    [ActionType.RecruitTribe]: RecruitTribe,
    [ActionType.RecruitSpy]: RecruitSpy,
    [ActionType.HideCard]: HideCard,
    [ActionType.Imprison]: Imprison,
    [ActionType.FreePrisoner]: FreePrisoner,
    [ActionType.Terrorize]: Terrorize,
    [ActionType.PayKohINoor]: PayKohINoor,
    [ActionType.OrderCapability]: OrderCapability,
    [ActionType.AnswerPlan]: AnswerPlan,
    [ActionType.WithdrawUnits]: WithdrawUnits,
    [ActionType.Reinforce]: Reinforce,
    [ActionType.GiveUpPiece]: GiveUpPiece,
    [ActionType.PayOverhead]: PayOverhead,
    [ActionType.AskPlayer]: AskPlayer,
    [ActionType.DeclineOffer]: DeclineOffer,
    [ActionType.AnswerPlayer]: AnswerPlayer,
    [ActionType.EndTurn]: EndTurn
}
