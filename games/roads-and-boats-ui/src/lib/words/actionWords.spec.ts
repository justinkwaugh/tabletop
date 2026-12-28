// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
    ActionType,
    BuildingType,
    Good,
    Phase,
    RoadsAndBoatsApiActions,
    Subject,
    Terrain,
    TransporterKind
} from '@tabletop/roads-and-boats'
import { recordedAction } from '../../testing/actions.js'
import { deedOf } from '../history/deeds.js'
import { actionWords } from './actionWords.js'

type PlayerActionType = keyof typeof RoadsAndBoatsApiActions

const kind = TransporterKind.Raft
const trip = {
    transporterId: 'ann:1',
    geese: 0,
    metadata: { kind, from: '0,0/0', ground: Terrain.Sea, load: [] }
}
const riding = { metadata: { kind, carrier: TransporterKind.Steamer } }
const bought = { payment: [{ from: '0,0/0', goods: [{ good: Good.Gold, count: 1 }] }] }

const DETAILS: Record<PlayerActionType, object> = {
    [ActionType.AddToLot]: { good: Good.Boards },
    [ActionType.Bid]: { price: 3 },
    [ActionType.ChooseHome]: {},
    [ActionType.FirePlant]: { good: Good.Fuel },
    [ActionType.LeavePlant]: {},
    [ActionType.Produce]: { metadata: { made: [{ good: Good.Gold, count: 1 }] } },
    [ActionType.MakeTransporter]: { metadata: { kind } },
    [ActionType.Research]: { subject: Object.values(Subject)[0] },
    [ActionType.UpgradeFactory]: { to: BuildingType.TruckFactory },
    [ActionType.BreedDonkeys]: {},
    [ActionType.UseManager]: {},
    [ActionType.LeaveManager]: {},
    [ActionType.MoveGoods]: { transporterId: 'ann:1', from: '0,0/0', to: 'ann:1', goods: [] },
    [ActionType.Move]: { ...trip, path: [{ place: '0,1/0' }] },
    [ActionType.Fly]: { ...trip, to: '0,1' },
    [ActionType.DropGoods]: { transporterId: 'ann:1', to: '0,1/0', goods: [], geese: 1 },
    [ActionType.LandPlane]: { ...trip, to: '0,1/0' },
    [ActionType.TakeTrain]: { ...trip, to: { place: '0,1/0' } },
    [ActionType.Board]: riding,
    [ActionType.Unload]: riding,
    [ActionType.OfferExchange]: {},
    [ActionType.WithdrawExchange]: {},
    [ActionType.AcceptExchange]: {},
    [ActionType.DeclineExchange]: {},
    [ActionType.Build]: { building: BuildingType.Mint },
    [ActionType.DigShaft]: {},
    [ActionType.BuildRoad]: {},
    [ActionType.BuildPowerLine]: {},
    [ActionType.BuildBridge]: {},
    [ActionType.BuildWall]: {},
    [ActionType.BreakWall]: {},
    [ActionType.Strengthen]: { metadata: { building: BuildingType.Mint } },
    [ActionType.BombBuilding]: { metadata: { destroyed: [BuildingType.Mint] } },
    [ActionType.EndPhase]: { phase: Phase.Building },
    [ActionType.CallForOrder]: {},
    [ActionType.LetOrderStand]: {},
    [ActionType.Wait]: {},
    [ActionType.AnswerPrayer]: { stays: true },
    [ActionType.ChooseSlot]: { slot: 1 },
    [ActionType.BuyBrick]: bought,
    [ActionType.PassWonder]: {},
    [ActionType.Flee]: { ...trip, to: { place: '0,1/0' } },
    [ActionType.MoveHome]: { to: '0,1/0' },
    [ActionType.FinishFleeing]: {},
    [ActionType.GiveUpBoats]: { metadata: { boats: [] } },
    [ActionType.OfferTrade]: {},
    [ActionType.WithdrawTrade]: {},
    [ActionType.AcceptTrade]: {},
    [ActionType.DeclineTrade]: {},
    [ActionType.FinishTrading]: {}
}

describe('what a player can take back', () => {
    it.each(Object.entries(DETAILS))('is told for %s', (type, details) => {
        const action = { ...recordedAction(ActionType.Wait, 'ann', { ...details }), type }
        expect(deedOf(action) ?? actionWords(action)).toBeTruthy()
    })
})
