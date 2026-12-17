import { expect, it } from 'vitest'
import type { EighteenXXState } from '@tabletop/18xx'
import { historyStateFixture } from './history.fixture.js'
import { privateCards } from './privateCards.js'

const state = (owners: Record<string, EighteenXXState['certificates'][number]['owner']>) => {
    const base = historyStateFixture()
    return {
        ...base,
        companies: [
            ...base.companies,
            ...['sold', 'unsold', 'gone', 'treasury'].map((id) => ({
                id,
                kind: 'private' as const
            }))
        ],
        certificates: [
            ...base.certificates,
            ...Object.entries(owners).map(([companyId, owner]) => ({
                id: `${companyId}-certificate`,
                kind: 'private' as const,
                companyId,
                owner
            }))
        ],
        usedPrivatePowerIds: ['sold']
    }
}
const cards = (
    presentation: Parameters<typeof privateCards>[0]['presentation'] = {},
    price: (id: string) => number | undefined = () => undefined
) =>
    privateCards(
        {
            gameState: state({
                sold: { kind: 'player', playerId: 'alex' },
                unsold: { kind: 'bank' },
                gone: { kind: 'player', playerId: 'alex' }
            }),
            valuationRules: {
                certificateItems: () => [{ assetId: 'private', label: 'Face value', value: 40 }]
            },
            privates: {
                companies: [
                    { id: 'gone', closed: true, revenue: 5 },
                    { id: 'sold', revenue: 10 },
                    { id: 'unsold', revenue: 15 }
                ]
            },
            presentation,
            playerColorValue: (id) => `${id}-color`
        },
        price
    )

it('shows who holds each private, closed ones last', () => {
    expect(
        cards().map(({ company, held, tint, income, status }) => [
            company.id,
            held?.kind,
            tint,
            income,
            status
        ])
    ).toEqual([
        ['sold', 'player', 'alex-color', 10, 'Power used'],
        ['unsold', undefined, undefined, 15, undefined],
        ['gone', undefined, undefined, undefined, 'Closed']
    ])
})
it('gives the price in the auction under way, or else the value the title shows', () => {
    const values = (...given: Parameters<typeof cards>) => cards(...given).map(({ value }) => value)
    expect(values()).toEqual([40, 40, 40])
    expect(values({ privatesWithoutValue: true })).toEqual([undefined, undefined, undefined])
    expect(
        values({ privatesWithoutValue: true }, (id) => (id === 'unsold' ? 70 : undefined))
    ).toEqual([undefined, 70, undefined])
})
it('lets the title say a private’s status and leave out its income', () => {
    const [sold] = cards({ privatesWithoutIncome: true, privateStatus: () => 'Exchanged' })
    expect([sold.status, sold.income]).toEqual(['Exchanged', undefined])
})
it('lists the cards in the title’s order, those it leaves out after them and closed ones last', () => {
    const ids = (order: readonly string[]) =>
        cards({ privateCardOrder: () => order }).map(({ company }) => company.id)
    expect(ids(['unsold', 'sold'])).toEqual(['unsold', 'sold', 'gone'])
    expect(ids(['gone', 'unsold'])).toEqual(['unsold', 'sold', 'gone'])
})
