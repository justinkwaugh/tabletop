import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import {
    ActionType,
    EndCondition,
    RailroadId,
    ShareAuctionKind,
    buildChoices,
    developableHexes,
    type Develop
} from '@tabletop/wabash-cannonball'
import { act, hydrated, openedTable, seatId } from '$lib/testing/sessionHarness.js'
import { actionResults, describeAction, plainText } from './describeAction.js'

const names = (playerId: string) => playerId.charAt(0).toUpperCase() + playerId.slice(1)

function line(action: GameAction): string {
    return plainText(describeAction(action), names)
}

function results(action: GameAction): string[] {
    return actionResults(action).map((result) => plainText(result, names))
}

function system(type: ActionType, metadata?: Record<string, unknown>): GameAction {
    return {
        id: type,
        gameId: 'g',
        source: ActionSource.System,
        type,
        ...(metadata ? { metadata } : {})
    }
}

// The actions a real table plays: the opening auctions, then a turn of each Decision.
const opened = openedTable()
const openings = opened.actions

describe('action descriptions', () => {
    it('describes a bid', () => {
        const bid = openings.find((action) => action.type === ActionType.PlaceBid)
        expect(bid && line(bid)).toBe('Dana bid $7')
    })

    it('describes a pass', () => {
        const pass = openings.find((action) => action.type === ActionType.PassBid)
        expect(pass && line(pass)).toMatch(/^(Rhys|Ann|Tovah) passed$/)
    })

    it('describes a share won, and one taken for nothing', () => {
        const award = openings.find((action) => action.type === ActionType.AwardShare)
        expect(award && line(award)).toBe('Dana bought a PA share for $7')
        const free = system(ActionType.AwardShare, {
            sale: {
                railroadId: RailroadId.BO,
                kind: ShareAuctionKind.Capitalization,
                buyerId: 'ann',
                price: 0
            }
        })
        expect(line(free)).toBe('Ann took a B&O share for nothing')
    })

    it('describes a Capitalization, with the share offered or none', () => {
        const offered = act(opened, { type: ActionType.Capitalize, railroadId: RailroadId.BO })
        expect(line(offered.actions.at(-1) ?? openings[0])).toBe('Dana offered a B&O share')
        const none = act(opened, { type: ActionType.Capitalize })
        expect(line(none.actions.at(-1) ?? openings[0])).toBe('Dana offered no share')
    })

    it('describes a Development, with who gained, or none', () => {
        const hexId = developableHexes(hydrated(opened))[0]
        const developed = hexId
            ? act(opened, { type: ActionType.Develop, hexId })
            : act(opened, { type: ActionType.Develop })
        const action = developed.actions.at(-1) ?? openings[0]
        expect(line(action)).toMatch(/^Dana developed /)
        const cleveland: Develop = {
            id: 'd',
            gameId: 'g',
            source: ActionSource.User,
            type: ActionType.Develop,
            playerId: 'ann',
            hexId: 'cleveland',
            metadata: {
                marker: 1,
                developmentCube: true,
                effects: [
                    { railroadId: RailroadId.PA, income: 2, treasury: 0 },
                    { railroadId: RailroadId.BO, income: 0, treasury: 2 }
                ]
            }
        }
        expect(results(cleveland)).toEqual(['PA +$2 income · B&O +$2'])
        const nothing = act(opened, { type: ActionType.Develop })
        expect(line(nothing.actions.at(-1) ?? openings[0])).toBe('Dana developed nothing')
    })

    it('describes an Expansion’s railroad, each track with its cost, and its end', () => {
        let table = act(opened, { type: ActionType.Expand, railroadId: RailroadId.PA })
        expect(line(table.actions.at(-1) ?? openings[0])).toBe('Dana chose PA to build')
        const [hexId] = buildChoices(hydrated(table), RailroadId.PA, 0)
        table = act(table, { type: ActionType.BuildTrack, hexId })
        expect(line(table.actions.at(-1) ?? openings[0])).toMatch(/^PA track in .+ \$\d+$/)
        table = act(table, { type: ActionType.EndExpansion })
        expect(line(table.actions.at(-1) ?? openings[0])).toBe(
            'Dana ended the expansion · PA built 1'
        )
        const none = act(opened, { type: ActionType.Expand })
        expect(line(none.actions.at(-1) ?? openings[0])).toBe('Dana built nothing')
    })

    it('describes an Expansion that ends itself, and one that reached Chicago', () => {
        const complete = system(ActionType.CompleteExpansion, {
            railroadId: RailroadId.NYC,
            built: ['a', 'b', 'chicago'],
            enteredChicago: true
        })
        expect(line(complete)).toBe('NYC built 3 · reached Chicago')
    })

    it('describes the Chicago Dividend, with what each holder got', () => {
        const chicago = system(ActionType.PayChicagoDividend, {
            railroadId: RailroadId.NYC,
            income: 31,
            perShare: 7,
            payouts: [
                { playerId: 'rhys', railroadId: RailroadId.NYC, shares: 2, amount: 14 },
                { playerId: 'ann', railroadId: RailroadId.NYC, shares: 1, amount: 7 }
            ]
        })
        expect(line(chicago)).toBe('NYC reached Chicago · Chicago Dividend $7 a share')
        expect(results(chicago)).toEqual(['Rhys +$14 · Ann +$7'])
    })

    it('describes the Wabash opening', () => {
        const opening = system(ActionType.OpenWabash, {
            income: 1,
            openerId: 'rhys',
            minimumBid: 1,
            withdrawnPlayerIds: []
        })
        expect(line(opening)).toBe('Wabash opens at Fort Wayne · income $1')
    })

    it('describes General Dividends: each railroad’s rate, each player’s total, and what followed', () => {
        const dividends = system(ActionType.PayGeneralDividends, {
            rates: [
                { railroadId: RailroadId.PA, income: 24, perShare: 12 },
                { railroadId: RailroadId.CO, income: 0, perShare: 0 }
            ],
            payouts: [
                { playerId: 'dana', railroadId: RailroadId.PA, shares: 1, amount: 12 },
                { playerId: 'dana', railroadId: RailroadId.BO, shares: 2, amount: 14 },
                { playerId: 'rhys', railroadId: RailroadId.PA, shares: 1, amount: 12 }
            ],
            endConditions: [],
            detroitStep: { from: 4, to: 5, gains: [] }
        })
        expect(plainText(describeAction(dividends, { round: 4 }), names)).toBe(
            'General Dividends 4'
        )
        expect(results(dividends)).toEqual([
            'PA $12 a share',
            'Dana +$26 · Rhys +$12',
            'Markers back to Start · Detroit to 5'
        ])
        const last = system(ActionType.PayGeneralDividends, {
            rates: [],
            payouts: [],
            endConditions: [EndCondition.SharesSold]
        })
        expect(results(last)).toEqual(['Game over · Railroads sold out'])
    })

    it('has a description of its own for every action type', () => {
        const samples = new Map<string, GameAction>()
        for (const action of openings) samples.set(action.type, action)
        expect([...samples.keys()].sort()).toEqual(
            [ActionType.AwardShare, ActionType.PassBid, ActionType.PlaceBid].sort()
        )
        for (const type of Object.values(ActionType)) {
            const action = samples.get(type) ?? {
                ...system(type),
                playerId: seatId('Dana'),
                hexId: 'cleveland'
            }
            expect(line(action), type).not.toBe(type)
        }
    })

    it('names the player as a segment, never as text', () => {
        const bid = openings.find((action) => action.type === ActionType.PlaceBid)
        expect(bid && describeAction(bid)[0]).toEqual({ playerId: seatId('Dana') })
    })
})
