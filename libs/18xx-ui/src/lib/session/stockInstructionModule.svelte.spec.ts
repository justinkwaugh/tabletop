import { describe, expect, it } from 'vitest'
import { ActionSource, GameResult } from '@tabletop/common'
import {
    TestCompanyId,
    TestPlayerId,
    minimalPlayState,
    minimalPrivateRules,
    minimalStockRules
} from '@tabletop/18xx/testing'
import {
    isSetStockInstruction,
    isSetStockInstructionStops,
    type StandingStockInstruction,
    type StockRules
} from '@tabletop/18xx'
import {
    StockInstructionModule,
    type StockInstructionSession
} from './stockInstructionModule.svelte.js'
import { testSession } from './moduleTestSession.js'

const bank = { kind: 'bank' } as const
const share = {
    kind: 'share',
    shares: 1,
    owner: bank
} as const

function instructionState(
    instructions?: StandingStockInstruction[],
    extraIpoShares = 0,
    exemption?: number,
    cash = 100,
    extraMarketShares = 0
): StockInstructionSession['state'] {
    const state = minimalPlayState()
    const extra = [
        ...Array.from({ length: extraIpoShares }, (_, index) => ({
            ...share,
            id: `R-extra-${index}`,
            companyId: TestCompanyId,
            poolId: 'ipo'
        })),
        ...Array.from({ length: extraMarketShares }, (_, index) => ({
            ...share,
            id: `R-market-${index}`,
            companyId: TestCompanyId,
            poolId: 'market'
        }))
    ]
    return {
        ...state,
        machineState: 'StockRound',
        activePlayerIds: ['blake'],
        companies: [
            { ...state.companies[0], started: true },
            { id: 'S', kind: 'major', shareCount: 10 }
        ],
        certificatePools: [
            { id: 'ipo', owner: bank },
            { id: 'market', owner: bank },
            { id: 'reserved', owner: bank }
        ],
        cash: [...state.cash, { owner: { kind: 'player', playerId: TestPlayerId }, amount: cash }],
        certificates: [
            { ...share, id: 'R-1', companyId: TestCompanyId, poolId: 'ipo' },
            { ...share, id: 'R-P', companyId: TestCompanyId, president: true, poolId: 'market' },
            { ...share, id: 'R-2', companyId: TestCompanyId, poolId: 'reserved' },
            { ...share, id: 'S-1', companyId: 'S', poolId: 'ipo' },
            ...extra
        ],
        ownershipLimitExemptions: exemption
            ? [
                  {
                      companyId: TestCompanyId,
                      owner: { kind: 'player', playerId: TestPlayerId },
                      maximumShares: exemption
                  }
              ]
            : [],
        stockRound: { ...state.stockRound, ...(instructions ? { instructions } : {}) }
    }
}

const purchaseTerms: StockRules['purchaseTerms'] = (_state, certificate) =>
    certificate.poolId === 'reserved'
        ? 'Reserved shares are not for sale'
        : { price: certificate.poolId === 'market' ? 5 : 10, recipient: bank, payers: [] }

function harness(
    valid: string[] = ['SetStockInstruction'],
    availability = {},
    instructions?: StandingStockInstruction[],
    extraIpoShares = 0,
    exemption?: number,
    cash?: number,
    extraMarketShares = 0
) {
    const session = testSession(
        instructionState(instructions, extraIpoShares, exemption, cash, extraMarketShares),
        {
            stockRules: { ...minimalStockRules, purchaseTerms },
            privateRules: minimalPrivateRules
        },
        valid,
        availability
    )
    return { ...session, module: new StockInstructionModule(session.session) }
}

const standingPass: StandingStockInstruction = {
    playerId: TestPlayerId,
    instruction: { kind: 'pass' },
    snapshot: [
        { companyId: TestCompanyId, started: false, ownerShares: 0, rivalShares: 0, bankShares: 0 }
    ]
}

describe('StockInstructionModule', () => {
    it('can declare while another player is active as long as the action is valid', () => {
        expect(harness().module.canDeclare).toBe(true)
        expect(harness([]).module.canDeclare).toBe(false)
        expect(harness(['SetStockInstruction'], { interactive: false }).module.canDeclare).toBe(
            false
        )
    })

    it('closes once the game has a result, such as a call mid-round', () => {
        expect(harness(['SetStockInstruction'], {}, [standingPass]).module.mine).toBeDefined()
        const called = testSession(
            { ...instructionState([standingPass]), result: GameResult.Abandoned },
            {
                stockRules: { ...minimalStockRules, purchaseTerms },
                privateRules: minimalPrivateRules
            },
            ['SetStockInstruction']
        )
        const module = new StockInstructionModule(called.session)
        expect(module.mine).toBeUndefined()
        expect(module.available).toBe(false)
    })

    it('declares a pass out of turn', async () => {
        const { module, applied } = harness()
        await module.declarePass([])
        expect(applied).toHaveLength(1)
        const action = applied[0]
        expect(isSetStockInstruction(action) && action.outOfTurn).toBe(true)
        expect(isSetStockInstruction(action) && action.instruction).toEqual({ kind: 'pass' })
    })

    it('declares a purchase goal and clears it again', async () => {
        const { module, applied } = harness(['SetStockInstruction'], {}, [standingPass])
        await module.declareBuy(
            {
                companyId: TestCompanyId,
                preferredPoolId: 'ipo',
                until: { kind: 'shares', count: 1 },
                thenPass: true
            },
            []
        )
        await module.clear()
        expect(applied.map((action) => action.type)).toEqual([
            'SetStockInstruction',
            'SetStockInstruction'
        ])
        const [buy, cleared] = applied
        expect(buy.outOfTurn).toBe(true)
        expect(isSetStockInstruction(buy) && buy.instruction).toEqual({
            kind: 'buy',
            companyId: TestCompanyId,
            preferredPoolId: 'ipo',
            until: { kind: 'shares', count: 1 },
            thenPass: true
        })
        expect(cleared.outOfTurn).toBe(true)
        expect('instruction' in cleared).toBe(false)
    })

    it('refuses to declare or clear when unavailable', async () => {
        await expect(harness([]).module.declarePass([])).rejects.toThrow()
        await expect(harness().module.clear()).rejects.toThrow()
        await expect(
            harness().module.declareBuy(
                {
                    companyId: TestCompanyId,
                    preferredPoolId: 'market',
                    until: { kind: 'floated' },
                    thenPass: false
                },
                []
            )
        ).rejects.toThrow()
    })

    it('offers started companies with the pools the title lets the player buy from', () => {
        const { module } = harness()
        expect(
            module.buyChoices.map((choice) => [
                choice.company.id,
                choice.pools.map((pool) => pool.id)
            ])
        ).toEqual([[TestCompanyId, ['ipo']]])
    })

    it('exposes my standing instruction and the reason it would stop', () => {
        const { module } = harness(['SetStockInstruction'], {}, [standingPass])
        expect(module.mine).toEqual(standingPass)
        expect(module.warning).toEqual({ code: 'company-started', companyId: TestCompanyId })
        expect(harness().module.mine).toBeUndefined()
        expect(harness().module.warning).toBeUndefined()
    })
})

describe('share goal range', () => {
    it('spans one more than held up to the smaller of the ownership ceiling and reachable shares', () => {
        const range = (extra: number, exemption?: number, cash?: number) => {
            const { module } = harness(
                ['SetStockInstruction'],
                {},
                undefined,
                extra,
                exemption,
                cash
            )
            const { state } = module['session']
            const ipo = state.certificatePools.filter((pool) => pool.id === 'ipo')
            return module.shareGoalRange({ company: state.companies[0], pools: ipo }, 'ipo')
        }
        expect(range(0)).toEqual({ min: 1, max: 1 })
        expect(range(8)).toEqual({ min: 1, max: 6 })
        expect(range(8, 8)).toEqual({ min: 1, max: 6 })
        expect(range(8, 8, 25)).toEqual({ min: 1, max: 2 })
        expect(range(8, 8, 5)).toBeUndefined()
    })

    it('spends only on the preferred pool while it holds shares, otherwise on the cheapest fallback', () => {
        const reach = (preferred: string) => {
            const { module } = harness(['SetStockInstruction'], {}, undefined, 8, 8, 25, 3)
            return module.shareGoalRange(module.buyChoices[0], preferred)
        }
        expect(reach('ipo')).toEqual({ min: 1, max: 2 })
        expect(reach('market')).toEqual({ min: 1, max: 3 })
    })

    it('refuses a share goal outside the reachable range', async () => {
        const { module } = harness()
        await expect(
            module.declareBuy(
                {
                    companyId: TestCompanyId,
                    preferredPoolId: 'ipo',
                    until: { kind: 'shares', count: 4 },
                    thenPass: false
                },
                []
            )
        ).rejects.toThrow('reach')
    })
})

describe('last stop', () => {
    const stoppedBuy: StandingStockInstruction = {
        ...standingPass,
        instruction: {
            kind: 'buy',
            companyId: TestCompanyId,
            preferredPoolId: 'ipo',
            until: { kind: 'floated' },
            thenPass: true,
            ignoredStops: ['president-changed']
        },
        stopReason: { code: 'shares-sold', companyId: TestCompanyId }
    }

    it('reports my stopped instruction and why it stopped', () => {
        const { module } = harness(['SetStockInstruction'], {}, [stoppedBuy])
        expect(module.mine).toBeUndefined()
        expect(module.lastStop).toEqual(stoppedBuy)
    })

    it('has no stop while my instruction runs or once the round completes', () => {
        expect(harness(['SetStockInstruction'], {}, [standingPass]).module.lastStop).toBeUndefined()
        const { module } = harness(['SetStockInstruction'], {}, [stoppedBuy])
        module['session'].state.stockRound.completed = true
        expect(module.lastStop).toBeUndefined()
    })

    it('keeps going by resuming the stopped instruction with that stop ignored', async () => {
        const { module, applied } = harness(
            ['SetStockInstruction', 'SetStockInstructionStops'],
            {},
            [stoppedBuy]
        )
        await module.keepGoing()
        const [action] = applied
        expect(isSetStockInstructionStops(action) && action.ignoredStops).toEqual([
            'president-changed',
            'shares-sold'
        ])
    })
})

describe('companies yet to float', () => {
    it('drops a company the player cannot afford a share of', () => {
        const { module } = harness(['SetStockInstruction'], {}, undefined, 0, undefined, 9)
        expect(module.buyChoices).toEqual([])
    })
})

describe('floated companies', () => {
    it('drops a floated company with no reachable share goal', () => {
        const { module } = harness()
        module['session'].state.companies[0].floated = true
        expect(module.buyChoices.map((choice) => choice.company.id)).toEqual([TestCompanyId])
        const { module: exhausted } = harness(['SetStockInstruction'], {}, undefined, 0, 0)
        exhausted['session'].state.companies[0].floated = true
        exhausted['session'].state.certificates = exhausted['session'].state.certificates.filter(
            (certificate) => certificate.id !== 'R-1'
        )
        expect(exhausted.buyChoices).toEqual([])
    })

    it('omits a pool where the player cannot afford a share', () => {
        const { module } = harness(['SetStockInstruction'], {}, undefined, 0, undefined, 7, 1)
        module['session'].state.companies[0].floated = true
        expect(
            module.buyChoices.map((choice) => [
                choice.company.id,
                choice.pools.map((pool) => pool.id)
            ])
        ).toEqual([[TestCompanyId, ['market']]])
    })
})

describe('hotseat play', () => {
    it('hides the declaration in hotseat play unless viewing as another player', () => {
        expect(
            harness(['SetStockInstruction'], { ordinaryHotseatPlay: true }).module.available
        ).toBe(false)
        expect(
            harness(['SetStockInstruction'], {
                ordinaryHotseatPlay: true,
                viewingAsNonActivePlayer: true
            }).module.available
        ).toBe(true)
        expect(harness(['SetStockInstruction']).module.available).toBe(true)
    })
})

describe('replacing a declaration', () => {
    it('names the standing declaration it replaces', async () => {
        const standing = {
            id: 'standing',
            gameId: 'game',
            type: 'SetStockInstruction',
            source: ActionSource.User,
            playerId: TestPlayerId,
            outOfTurn: true,
            supersedable: true,
            instruction: { kind: 'pass' }
        }
        const { module, applied } = harness(['SetStockInstruction'], {
            recordedActions: [standing],
            supersedes: 'standing'
        })
        await module.declarePass([])
        expect(applied[0].supersedesActionId).toBe('standing')
        const { module: fresh, applied: freshApplied } = harness()
        await fresh.declarePass([])
        expect(freshApplied[0].supersedesActionId).toBeUndefined()
    })
})

describe('ignored stops', () => {
    const stopsValid = ['SetStockInstruction', 'SetStockInstructionStops']

    it('declares the stops a new instruction ignores in a canonical order', async () => {
        const { module, applied } = harness()
        await module.declarePass(['shares-sold', 'company-started'])
        const [action] = applied
        expect(isSetStockInstruction(action) && action.instruction).toEqual({
            kind: 'pass',
            ignoredStops: ['company-started', 'shares-sold']
        })
    })

    it('ignores the stop the running instruction warns about', async () => {
        const { module, applied } = harness(stopsValid, {}, [standingPass])
        expect(module.warning).toEqual({ code: 'company-started', companyId: TestCompanyId })
        await module.ignoreWarning()
        const [action] = applied
        expect(isSetStockInstructionStops(action) && action.ignoredStops).toEqual([
            'company-started'
        ])
        expect(action.outOfTurn).toBe(true)
    })
})
