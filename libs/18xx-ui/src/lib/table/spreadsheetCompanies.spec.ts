import { expect, it } from 'vitest'
import { companyCharters, type Certificate, type Company, type Owner } from '@tabletop/18xx'
import { minimalPlayState } from '@tabletop/18xx/testing'
import { heldUnstartedCompanies, spreadsheetCompanies } from './spreadsheetCompanies.js'

function withCompanies(companies: readonly Omit<Company, 'kind'>[]) {
    return {
        ...minimalPlayState(),
        companies: companies.map((company) => ({ kind: 'major', ...company }))
    }
}
const charters = companyCharters(() => ({
    shareCounts: Object.fromEntries(
        ['A', 'B', 'C', 'S', 'Gt', 'PEIR', 'MS', 'BIG4'].map((id) => [id, 10])
    ),
    privateRevenues: {}
}))

const ids = (companies: readonly { id: string }[]) => companies.map((company) => company.id)

it('follows the operating order, then companies that started but do not operate', () => {
    const state = withCompanies([
        { id: 'B', started: true },
        { id: 'A', started: true, floated: true },
        { id: 'C', started: true, floated: true }
    ])
    expect(ids(spreadsheetCompanies(state, charters, [], 0, ['C', 'A']))).toEqual(['C', 'A', 'B'])
})

it('keeps included companies last when the operating order also lists them', () => {
    const state = withCompanies([
        { id: 'S', started: true, floated: true },
        { id: 'Gt', started: true },
        { id: 'PEIR' }
    ])
    expect(ids(spreadsheetCompanies(state, charters, [], 0, ['S', 'PEIR'], ['PEIR']))).toEqual([
        'S',
        'Gt',
        'PEIR'
    ])
})

it('keeps included companies first when the operating order starts with them', () => {
    const state = withCompanies([
        { id: 'MS', started: true },
        { id: 'B', started: true },
        { id: 'A', started: true, floated: true },
        { id: 'BIG4', started: true }
    ])
    expect(
        ids(spreadsheetCompanies(state, charters, [], 0, ['MS', 'BIG4', 'A'], ['MS', 'BIG4']))
    ).toEqual(['MS', 'BIG4', 'A', 'B'])
})

it('lists companies the operating order leaves out after it when it holds only included ones', () => {
    const state = withCompanies([
        { id: 'B', started: true },
        { id: 'MS', started: true },
        { id: 'BIG4', started: true }
    ])
    expect(
        ids(spreadsheetCompanies(state, charters, [], 0, ['MS', 'BIG4'], ['MS', 'BIG4']))
    ).toEqual(['MS', 'BIG4', 'B'])
})

const player: Owner = { kind: 'player', playerId: 'p1' }

function share(companyId: string, owner: Owner): Certificate {
    return { id: `${companyId}:share:1`, companyId, kind: 'share', shares: 1, owner }
}

it('finds the unstarted companies whose shares a player or another company holds', () => {
    const state = {
        ...withCompanies([
            { id: 'A', started: true },
            { id: 'B', started: false },
            { id: 'C', started: false },
            { id: 'S', started: false }
        ]),
        certificates: [
            share('A', player),
            share('B', player),
            share('C', { kind: 'company', companyId: 'A' }),
            share('S', { kind: 'bank' })
        ]
    }
    expect(ids(heldUnstartedCompanies(state, charters))).toEqual(['B', 'C'])
    expect(ids(spreadsheetCompanies(state, charters, [], 0, ['A']))).toEqual(['A'])
})

it('leaves out closed and included companies and shares in their own treasury', () => {
    const state = {
        ...withCompanies([
            { id: 'A', started: false, closed: true },
            { id: 'B', started: false },
            { id: 'PEIR', started: false }
        ]),
        certificates: [
            share('A', player),
            share('B', { kind: 'company', companyId: 'B' }),
            share('PEIR', player)
        ]
    }
    expect(heldUnstartedCompanies(state, charters, ['PEIR'])).toEqual([])
})
