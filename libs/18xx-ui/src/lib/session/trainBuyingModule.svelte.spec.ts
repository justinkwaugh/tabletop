import { describe, expect, it } from 'vitest'
import { minimalPlayState, minimalTrainRules, minimalTransferRules } from '@tabletop/18xx/testing'
import { TrainBuyingModule, type TrainBuyingSession } from './trainBuyingModule.svelte.js'
import { testSession } from './moduleTestSession.js'

function buying(
    machineState: TrainBuyingSession['state']['machineState'],
    valid: string[],
    availability = {}
) {
    const state: TrainBuyingSession['state'] = {
        ...minimalPlayState(),
        machineState,
        usedPrivatePowerIds: []
    }
    const harness = testSession(
        state,
        { trainRules: minimalTrainRules, transferRules: minimalTransferRules },
        valid,
        availability
    )
    return { ...harness, module: new TrainBuyingModule(harness.session, () => []) }
}

describe('TrainBuyingModule', () => {
    it('can buy only while buying trains, with the action valid and the session interactive', () => {
        expect(buying('BuyingTrains', ['BuyTrain']).module.canBuy).toBe(true)
        expect(buying('StockRound', ['BuyTrain']).module.canBuy).toBe(false)
        expect(buying('BuyingTrains', ['FinishOperatingTurn']).module.canBuy).toBe(false)
        expect(buying('BuyingTrains', ['BuyTrain'], { interactive: false }).module.canBuy).toBe(
            false
        )
    })

    it('defaults to the depot source and has no company train choices without purchase options', () => {
        const { module } = buying('BuyingTrains', ['BuyTrain'])
        expect(module.source).toBe('depot')
        expect(module.companyChoices).toEqual([])
        expect(module.limit).toBeUndefined()
    })

    it('unwinds the chosen source as its own Undo step, separately from a depot selection', () => {
        const { module } = buying('BuyingTrains', ['BuyTrain'])
        module.selectSource('others')
        expect(module.source).toBe('others')
        expect(module.sourceStages.hasManual()).toBe(true)
        expect(module.depotChoice.hasManual()).toBe(false)
        expect(module.sourceStages.undo()).toBe(true)
        expect(module.sourceStages.undo()).toBe(false)
    })

    it('hides the chosen source outside train buying but keeps it pending until cleared', () => {
        const { module } = buying('StockRound', [])
        module.selectSource('mine')
        expect(module.source).toBe('depot')
        expect(module.sourceStages.hasManual()).toBe(true)
        module.sourceStages.clear()
        expect(module.sourceStages.hasManual()).toBe(false)
    })

    it('refuses a company train that is not among the choices', () => {
        const { module } = buying('BuyingTrains', ['BuyTrain'])
        expect(() =>
            module.selectCompanyTrain({
                companyId: 'R',
                seller: { kind: 'company', companyId: 'S' },
                asset: { kind: 'train', trainId: 't1' },
                price: 100
            })
        ).toThrow('Choose an available company train')
    })

    it('lists what the president pays toward a funded offer while it is valid', () => {
        const alex = { kind: 'player', playerId: 'alex' } as const
        const base = minimalPlayState()
        const state: TrainBuyingSession['state'] = {
            ...base,
            machineState: 'BuyingTrains',
            usedPrivatePowerIds: [],
            companies: [
                { ...base.companies[0], president: alex },
                { id: 'S', kind: 'major', shareCount: 10, president: alex }
            ],
            cash: [
                ...base.cash,
                { owner: { kind: 'company', companyId: 'R' }, amount: 30 },
                { owner: { kind: 'company', companyId: 'S' }, amount: 0 },
                { owner: alex, amount: 50 }
            ],
            trainInventory: {
                depotId: 'trains',
                nextTrainNumber: 2,
                trains: [
                    {
                        id: 't1',
                        definitionId: '2',
                        status: 'owned',
                        owner: { kind: 'company', companyId: 'S' }
                    }
                ]
            }
        }
        const request = {
            companyId: 'R',
            seller: { kind: 'company', companyId: 'S' } as const,
            asset: { kind: 'train', trainId: 't1' } as const,
            price: 70
        }
        const { session } = testSession(
            state,
            {
                trainRules: minimalTrainRules,
                transferRules: {
                    ...minimalTransferRules,
                    operatingCompany: () => 'R',
                    canPurchase: () => true,
                    priceRange: () => ({ minimum: 1 }),
                    purchaseFunding: () => ({ contributors: [alex], maximumPrice: 100 })
                }
            },
            ['BuyTrain', 'OfferPurchase']
        )
        const module = new TrainBuyingModule(session, () => [{ request, minimum: 1 }])
        expect(module.sources).toEqual(['mine'])
        expect(module.source).toBe('mine')
        module.selectSource('mine')
        module.selectCompanyTrain(request)
        expect(module.companyContributions).toEqual([
            { from: alex, to: { kind: 'company', companyId: 'R' }, amount: 40 }
        ])
        expect(module.companyPriceRange).toEqual({ minimum: 1, maximum: 80 })
        module.setCompanyTrainPrice(81)
        expect(module.companyEvaluation?.reason).toBe('The buyer cannot afford the offer.')
        expect(module.companyContributions).toEqual([])
    })
})
