import { expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { cashOwnedBy, TrainPurchase, trainsOwnedBy, type BuyTrain } from '@tabletop/18xx'
import { exampleGame } from '@tabletop/18xx/scenarios'
import { Shikoku1889TrainDepot, Shikoku1889TrainRules } from './index.js'
import { Shikoku1889Scenarios } from './scenarios/index.js'

const Iyo = { kind: 'company', companyId: 'IR' } as const

it('offers diesels alongside the remaining 6s from phase 6', () => {
    const { state } = exampleGame(Shikoku1889Scenarios, 'diesel')
    const inventory = Shikoku1889TrainDepot.createInventory()
    inventory.trains = inventory.trains.filter((train) => ['6', 'D'].includes(train.definitionId))
    expect(
        Shikoku1889TrainRules.availableDefinitions({ ...state, trainInventory: inventory })
    ).toEqual(['6', 'D'])
    expect(
        Shikoku1889TrainRules.availableDefinitions({
            ...state,
            phaseId: '5',
            trainInventory: inventory
        })
    ).toEqual(['6'])
})

it('trades a 4, 5 or 6 for an $800 diesel at the train limit and sends a traded 5 to the Market', () => {
    // Iyo holds a 4 and a 5 at phase 6's limit of two.
    const { game, engine, state } = exampleGame(Shikoku1889Scenarios, 'diesel')
    const owned = trainsOwnedBy(state, Iyo)
    const four = owned.find((train) => train.definitionId === '4')!
    const five = owned.find((train) => train.definitionId === '5')!
    const diesel = Shikoku1889TrainDepot.nextTrain(state.trainInventory, 'D')!
    const request = { companyId: 'IR', trainId: diesel.id, definitionId: 'D' }
    const purchase = new TrainPurchase(state, Shikoku1889TrainRules)
    expect(purchase.evaluate(request).reason).toContain('train limit')
    for (const traded of [four, five])
        expect(purchase.evaluate({ ...request, exchangeTrainId: traded.id }).details?.price).toBe(
            800
        )

    const action: BuyTrain = {
        id: 'buy-diesel',
        gameId: state.gameId,
        source: ActionSource.User,
        type: 'BuyTrain',
        playerId: state.activePlayerIds[0],
        ...request,
        exchangeTrainId: five.id,
        expectedPrice: 800
    }
    const bought = engine.executeCanonicalAction({ game, state, action }).updatedState
    expect(bought.phaseId).toBe('D')
    expect(cashOwnedBy(bought, Iyo)).toBe(Number(cashOwnedBy(state, Iyo)) - 800)
    expect(bought.trainInventory.trains.find((train) => train.id === five.id)?.status).toBe(
        'market'
    )
})
