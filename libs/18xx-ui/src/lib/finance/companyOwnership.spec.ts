import { describe, expect, it } from 'vitest'
import { createOrdinaryShareCertificates, type FinancialState, type Owner } from '@tabletop/18xx'
import {
    companyOwnership,
    hasInvestors,
    holdsReceiverPresidentCertificate
} from './companyOwnership.js'

type OwnershipState = FinancialState & { players: { playerId: string }[] }

describe('company ownership', () => {
    it('keeps share quantities, corporate owners and certificate pools distinct', () => {
        const bank = { kind: 'bank' } as const
        const player = { kind: 'player', playerId: 'p1' } as const
        const company = { kind: 'company', companyId: 'A' } as const
        const investor = { kind: 'company', companyId: 'UB' } as const
        const state: OwnershipState = {
            players: [{ playerId: 'p1' }],
            bank: {},
            companies: [{ id: 'A', kind: 'major' }],
            cash: [],
            certificatePools: [
                { id: 'ipo', owner: bank },
                { id: 'market', owner: bank }
            ],
            certificates: createOrdinaryShareCertificates(
                'A',
                [
                    { owner: player },
                    { owner: player },
                    { owner: bank, poolId: 'ipo' },
                    { owner: bank, poolId: 'market' },
                    { owner: company },
                    { owner: investor }
                ],
                investor
            )
        }
        const before = structuredClone(state)
        expect(companyOwnership(state, 'A')).toEqual([
            { owner: player, poolId: undefined, shares: 2, certificateNumbers: [] },
            { owner: investor, poolId: undefined, shares: 3, certificateNumbers: [] },
            { owner: bank, poolId: 'ipo', shares: 1, certificateNumbers: [] },
            { owner: bank, poolId: 'market', shares: 1, certificateNumbers: [] },
            { owner: company, poolId: undefined, shares: 1, certificateNumbers: [] }
        ])
        expect(state).toEqual(before)
    })

    it('preserves numbered shares without inventing a fixed share count or unused pools', () => {
        const owner = { kind: 'player', playerId: 'p1' } as const
        const state: OwnershipState = {
            players: [{ playerId: 'p1' }, { playerId: 'p2' }],
            bank: {},
            companies: [{ id: 'N', kind: 'major' }],
            cash: [],
            certificatePools: [{ id: 'ipo', owner: { kind: 'bank' } }],
            certificates: [7, 2].map((number) => ({
                id: `N:${number}`,
                companyId: 'N',
                kind: 'share',
                shares: 1,
                number,
                owner
            }))
        }
        expect(companyOwnership(state, 'N')).toEqual([
            { owner, poolId: undefined, shares: 2, certificateNumbers: [2, 7] }
        ])
        expect(companyOwnership(state, 'other')).toEqual([])
        const formerOwner = { kind: 'player', playerId: 'p2' } as const
        expect(companyOwnership(state, 'N', [owner, formerOwner, formerOwner])).toEqual([
            { owner, poolId: undefined, shares: 2, certificateNumbers: [2, 7] },
            { owner: formerOwner, shares: 0, certificateNumbers: [] }
        ])
        expect(companyOwnership(state, 'N')).toHaveLength(1)
    })

    it('lists players in seat order, whatever they hold, each followed by companies they control', () => {
        const seat = (playerId: string) => ({ kind: 'player', playerId }) as const
        const bank = { kind: 'bank' } as const
        const investor = { kind: 'company', companyId: 'B' } as const
        const state: OwnershipState = {
            players: ['p1', 'p2', 'p3', 'p4'].map((playerId) => ({ playerId })),
            bank: {},
            companies: [
                { id: 'A', kind: 'major' },
                { id: 'B', kind: 'major' }
            ],
            cash: [],
            certificatePools: [{ id: 'ipo', owner: bank }],
            certificates: [
                ...createOrdinaryShareCertificates('B', [], seat('p2')),
                ...createOrdinaryShareCertificates(
                    'A',
                    [
                        { owner: investor },
                        { owner: seat('p4') },
                        { owner: seat('p3') },
                        { owner: seat('p2') },
                        { owner: seat('p3') },
                        { owner: seat('p1') },
                        { owner: bank, poolId: 'ipo' }
                    ],
                    seat('p4')
                )
            ]
        }
        expect(companyOwnership(state, 'A').map((row) => row.owner)).toEqual([
            seat('p1'),
            seat('p2'),
            investor,
            seat('p3'),
            seat('p4'),
            bank
        ])
    })
})

describe('a pool holding the president’s certificate of a company in receivership', () => {
    const bank = { kind: 'bank' } as const
    const state = (started: boolean, president?: { kind: 'player'; playerId: string }) =>
        ({
            bank: {},
            companies: [{ id: 'A', kind: 'major', started }],
            cash: [],
            certificatePools: [{ id: 'market', owner: bank }],
            certificates: [
                {
                    id: 'A:president',
                    kind: 'share',
                    companyId: 'A',
                    shares: 2,
                    president: true,
                    ...(president ? { owner: president } : { owner: bank, poolId: 'market' })
                }
            ]
        }) satisfies FinancialState

    it('is the pool it lies in once a started company has no president', () => {
        expect(holdsReceiverPresidentCertificate(state(true), 'A', 'market')).toBe(true)
        expect(holdsReceiverPresidentCertificate(state(true), 'A', 'other')).toBe(false)
    })

    it('is none before the company starts, when its certificate merely awaits a buyer', () => {
        expect(holdsReceiverPresidentCertificate(state(false), 'A', 'market')).toBe(false)
    })

    it('is none while the company has a president', () => {
        expect(
            holdsReceiverPresidentCertificate(
                state(true, { kind: 'player', playerId: 'p1' }),
                'A',
                'market'
            )
        ).toBe(false)
    })
})

it('counts players and other companies as investors, never the bank or the company itself', () => {
    const investorsWith = (owner: Owner) =>
        hasInvestors(
            {
                bank: {},
                companies: [{ id: 'A', kind: 'major' }],
                cash: [],
                certificatePools: [],
                certificates: [{ id: 'A:1', companyId: 'A', kind: 'share', shares: 1, owner }]
            },
            'A'
        )
    expect(investorsWith({ kind: 'player', playerId: 'p1' })).toBe(true)
    expect(investorsWith({ kind: 'company', companyId: 'B' })).toBe(true)
    expect(investorsWith({ kind: 'company', companyId: 'A' })).toBe(false)
    expect(investorsWith({ kind: 'bank' })).toBe(false)
})
