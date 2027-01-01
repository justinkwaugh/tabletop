import {
    ActionType,
    FarmerPurse,
    type Feast,
    type GuildAction,
    type GuildFunctionDetails,
    type GuildFunctionParams,
    type GuildId,
    MonkCoffer
} from '@tabletop/feudum'
import { describe, expect, it } from 'vitest'
import { describeAction } from '$lib/model/actionDescription.js'
import { pictureOf } from '$lib/model/actionRow.js'
import type { Part } from '$lib/model/rowParts.js'
import { ActionSamples, Base, EmptyGoods, Outcome, sample } from '$lib/testing/actionSamples.js'
import {
    Actor,
    Arrow,
    at,
    good,
    numbersIn,
    numbersMissing,
    numbersSaid,
    one,
    Other,
    partsOf,
    seat,
    shillings,
    vp
} from '$lib/testing/pictureParts.js'

type Fn = GuildAction['fn']

const guild = (id: GuildId, fn?: Fn): Part => ({ kind: 'guild', guild: id, ...(fn ? { fn } : {}) })
const bars = (lines: 'rows' | 'columns', finished: number): Part => ({
    kind: 'bars',
    lines,
    finished
})
const some = (name: Parameters<typeof good>[0], count = 1) => good(name, one(undefined, count))
const cost = (name: Parameters<typeof good>[0], count: number) => good(name, one('spent', count))
const marker = (playerId: string, change: 'gained' | 'spent', count = 1): Part => ({
    kind: 'marker',
    playerId,
    tally: one(change, count)
})
const rowMarker = (change: 'gained' | 'spent', count = 1): Part => ({
    kind: 'row-marker',
    rowId: 'knight-row-5',
    tally: one(change, count)
})

interface Played {
    readonly name: string
    readonly guildId: GuildId
    readonly fn: Fn
    readonly details: GuildFunctionDetails
    readonly params?: GuildFunctionParams
    readonly drawn: readonly (readonly Part[])[]
}

const Dummy = { rowId: 'knight-row-5', owner: { dummy: true } } as const
const Ben = { rowId: 'knight-row-2', owner: { playerId: 'p2' } } as const

const Functions: readonly Played[] = [
    {
        name: 'R-4.6.3 Farmer trade: what each good became, and where each went on to',
        guildId: 'farmer',
        fn: 'trade',
        details: {
            kind: 'farmer-trade',
            sent: { ...EmptyGoods, iron: 3, wood: 1 },
            food: 1,
            shillings: 1,
            toBarn: { ...EmptyGoods, wood: 1 },
            toMarket: { ...EmptyGoods, iron: 1 },
            toCarts: { ...EmptyGoods, iron: 1 },
            toHaversack: { ...EmptyGoods, iron: 1 }
        },
        drawn: [
            [cost('iron', 3), cost('wood', 1), Arrow, good('food'), shillings('gained', 1)],
            [
                some('wood'),
                Arrow,
                guild('farmer'),
                some('iron'),
                Arrow,
                guild('merchant'),
                some('iron'),
                Arrow,
                guild('alchemist'),
                some('iron'),
                Arrow,
                { kind: 'haversack' }
            ]
        ]
    },
    {
        name: "R-4.6.4 Farmer pull: the bead of its record, and the chickens' sum",
        guildId: 'farmer',
        fn: 'pull',
        details: {
            kind: 'farmer-pull',
            high: 'seal.1',
            low: 'seal.2',
            bead: 'seal.1',
            chicken: 'guild.farmer.chicken.2',
            chickenSum: 7
        },
        drawn: [[{ kind: 'bead', value: 2 }, Arrow, { kind: 'guild', guild: 'farmer', number: 7 }]]
    },
    {
        name: 'R-4.6.5 Farmer push: the lines it counts',
        guildId: 'farmer',
        fn: 'push',
        details: {
            kind: 'farmer-push',
            spaces: [
                'guild.merchant.space.iron-2',
                'guild.merchant.space.iron-3',
                'guild.merchant.space.wood-1'
            ],
            rows: 1,
            columns: 2,
            count: 'columns'
        },
        drawn: [[some('iron', 2), some('wood'), Arrow, guild('merchant'), bars('columns', 2)]]
    },
    {
        name: 'R-4.6.3, R-4.10.2 Merchant trade: the price, the goods, and the sulfur put in the barrel',
        guildId: 'merchant',
        fn: 'trade',
        details: {
            kind: 'merchant-trade',
            bought: [
                { good: 'sulfur', spaceId: 'guild.merchant.space.sulfur-1', price: 1 },
                { good: 'sulfur', spaceId: 'guild.merchant.space.sulfur-2', price: 2 },
                { good: 'iron', spaceId: 'guild.merchant.space.iron-2', price: 2 }
            ],
            price: 5
        },
        params: { sulfurToBarrel: 2 },
        drawn: [
            [shillings('spent', 5), good('sulfur', one('gained', 2)), good('iron')],
            [some('sulfur', 2), Arrow, { kind: 'barrel', playerId: 'p1' }]
        ]
    },
    {
        name: 'R-4.6.4 Merchant pull: every line it finished',
        guildId: 'merchant',
        fn: 'pull',
        details: {
            kind: 'merchant-pull',
            spaces: ['guild.merchant.space.iron-2'],
            rows: 1,
            columns: 2
        },
        drawn: [[some('iron'), Arrow, guild('merchant'), bars('rows', 1), bars('columns', 2)]]
    },
    ...(
        [
            ['merchant', 'push', 'merchant-push'],
            ['alchemist', 'pull', 'alchemist-pull']
        ] as const
    ).map(([guildId, fn, kind]): Played => ({
        name: `R-4.6.4, R-4.6.5 ${guildId} ${fn}: the goods on the carts, and the columns filled`,
        guildId,
        fn,
        details: {
            kind,
            moves: [
                { from: 'guild.merchant.space.iron-1', to: 'guild.alchemist.cart.iron-1' },
                { from: 'guild.merchant.space.iron-2', to: 'guild.alchemist.cart.iron-2' },
                { from: 'guild.merchant.space.wood-1', to: 'guild.alchemist.cart.wood-3' }
            ],
            completed: ['wood']
        },
        drawn: [[some('iron', 2), some('wood'), Arrow, guild('alchemist'), bars('columns', 1)]]
    })),
    {
        name: 'R-4.6.3 Alchemist trade',
        guildId: 'alchemist',
        fn: 'trade',
        details: { kind: 'alchemist-trade', price: 3 },
        params: { vesselType: 'submersible' },
        drawn: [
            [shillings('spent', 3), { kind: 'vessel', vessel: 'submersible', tally: one('gained') }]
        ]
    },
    {
        name: 'R-4.6.5, R-4.6.6 Alchemist push: the vessel, and each krud barrel with what it filled',
        guildId: 'alchemist',
        fn: 'push',
        details: {
            kind: 'alchemist-push',
            goodsUsed: { ...EmptyGoods, food: 1, wood: 2, saltpeter: 2, sulfur: 1 },
            barrels: [
                [
                    { ...Ben, added: 1 },
                    { ...Dummy, added: 2 }
                ]
            ]
        },
        params: { inventions: ['ship', 'krud-barrel'] },
        drawn: [
            [
                cost('saltpeter', 2),
                cost('sulfur', 1),
                cost('wood', 2),
                cost('food', 1),
                Arrow,
                { kind: 'vessel', vessel: 'ship' },
                { kind: 'krud-barrel' },
                marker('p2', 'gained'),
                rowMarker('gained', 2)
            ]
        ]
    },
    {
        name: "R-4.6.4 Knight pull: the goods come from the Alchemist's carts; R-4.6-H8 a barrel may fill nothing",
        guildId: 'knight',
        fn: 'pull',
        details: {
            kind: 'knight-pull',
            goodsUsed: { ...EmptyGoods, saltpeter: 2, sulfur: 1 },
            barrels: [[]]
        },
        params: { inventions: ['krud-barrel'] },
        drawn: [
            [
                guild('alchemist'),
                cost('saltpeter', 2),
                cost('sulfur', 1),
                Arrow,
                { kind: 'krud-barrel' }
            ]
        ]
    },
    {
        name: 'R-4.6.3 Knight trade: the markers kept, and the monster tamed where it stands',
        guildId: 'knight',
        fn: 'trade',
        details: { kind: 'knight-trade', taken: 3, kept: 2, price: 3 },
        params: { monster: 'behemoth', deploySpaceId: 'space.forest.2' },
        drawn: [
            [
                shillings('spent', 3),
                marker('p1', 'gained', 2),
                { kind: 'monster', monster: 'behemoth', playerId: 'p1' },
                Arrow,
                at('space.forest.2')
            ]
        ]
    },
    {
        name: 'R-4.6.5 Knight push: a marker off each row, the seals they turned into, the lines it counts',
        guildId: 'knight',
        fn: 'push',
        details: {
            kind: 'knight-push',
            markers: [Ben, Ben, Dummy],
            rows: 2,
            columns: 0,
            count: 'rows'
        },
        drawn: [
            [
                marker('p2', 'spent', 2),
                rowMarker('spent'),
                Arrow,
                { kind: 'seal', tally: one(undefined, 3) },
                guild('noble'),
                bars('rows', 2)
            ]
        ]
    },
    {
        name: 'R-4.6-H1 Noble trade: seals, never their values',
        guildId: 'noble',
        fn: 'trade',
        details: { kind: 'noble-trade', price: 6 },
        params: { scrollSpaces: ['guild.noble.scroll.r1c1', 'guild.noble.scroll.r1c2'] },
        drawn: [[shillings('spent', 6), { kind: 'seal', tally: one('gained', 2) }]]
    },
    {
        name: 'R-4.6.4 Noble pull',
        guildId: 'noble',
        fn: 'pull',
        details: { kind: 'noble-pull', markers: [Ben, Dummy], rows: 1, columns: 1 },
        drawn: [
            [
                marker('p2', 'spent'),
                rowMarker('spent'),
                Arrow,
                { kind: 'seal', tally: one(undefined, 2) },
                guild('noble'),
                bars('rows', 1),
                bars('columns', 1)
            ]
        ]
    },
    ...(
        [
            ['noble', 'push', 'noble-push'],
            ['monk', 'pull', 'monk-pull']
        ] as const
    ).map(([guildId, fn, kind]): Played => ({
        name: `R-4.6.4, R-4.6.5 ${guildId} ${fn}: the seals flipped, public by their record`,
        guildId,
        fn,
        details: { kind, sealIds: ['seal.1', 'seal.10'], rosaryTotal: 9 },
        drawn: [
            [
                { kind: 'seal', tally: one('spent', 2) },
                Arrow,
                { kind: 'bead', value: 2 },
                { kind: 'bead', value: 3 },
                { kind: 'guild', guild: 'monk', number: 9 }
            ]
        ]
    })),
    {
        name: 'R-4.6.3 Monk trade',
        guildId: 'monk',
        fn: 'trade',
        details: { kind: 'monk-trade', high: 'seal.17', low: 'seal.2', bead: 'seal.17', price: 3 },
        drawn: [[shillings('spent', 3), { kind: 'bead', value: 5 }]]
    },
    {
        name: 'R-4.6.5 Monk push',
        guildId: 'monk',
        fn: 'push',
        details: {
            kind: 'monk-push',
            high: 'seal.1',
            low: 'seal.2',
            bead: 'seal.1',
            chicken: 'guild.farmer.chicken.1',
            chickenSum: 6
        },
        drawn: [[{ kind: 'bead', value: 2 }, Arrow, { kind: 'guild', guild: 'farmer', number: 6 }]]
    }
]

const used = ({ guildId, fn, details, params = {} }: Played, more = {}) =>
    sample<GuildAction>({
        ...Base,
        type: ActionType.GuildAction,
        guildId,
        fn,
        params,
        metadata: { ...Outcome, details, ...more }
    })

const feasted = ({ guildId, fn, details, params = {} }: Played, more = {}) =>
    sample<Feast>({
        ...Base,
        type: ActionType.Feast,
        spaceId: 'space.desert.2',
        opponentId: 'p2',
        guildId,
        params,
        metadata: { ...Outcome, fn, feastPoints: 0, details, ...more }
    })

const said = (action: Parameters<typeof pictureOf>[0]) =>
    describeAction(action, {
        viewerId: 'p3',
        nameOf: () => 'Somebody',
        dummyName: () => 'grey',
        placeName: () => 'a space'
    }) ?? ''

describe('R-4.6 Every function of every guild, in pieces', () => {
    it('is all eighteen', () => {
        expect(new Set(Functions.map(({ guildId, fn }) => `${guildId} ${fn}`)).size).toBe(18)
    })

    it.each(Functions)('$name', (played) => {
        const [first, ...rest] = played.drawn
        expect(pictureOf(used(played), Other)).toEqual({
            card: { kind: 'card', card: 'guild', playerId: 'p1' },
            rows: [[guild(played.guildId, played.fn), ...first], ...rest]
        })
    })

    it.each(Functions)(
        'R-3.16.3 a Feast of it leads with whom it feasts and where: $name',
        (played) => {
            expect(pictureOf(feasted(played), Other)?.rows).toEqual([
                [seat('p2'), at('space.desert.2'), guild(played.guildId, played.fn)],
                ...played.drawn
            ])
        }
    )

    it.each(Functions)('its row holds every number its sentence has: $name', (played) => {
        const paid = {
            points: 5,
            reevePoints: 3,
            drawnCount: 2,
            keep: 1,
            payment: {
                members: [
                    { playerId: 'p2', amount: 2 },
                    { playerId: 'p3', amount: 1 }
                ],
                charity: { id: 'guild.monk.coffer', amount: 1 },
                generalSupply: 1
            }
        }
        for (const action of [used(played, paid), feasted(played, { ...paid, feastPoints: 4 })]) {
            expect(
                numbersMissing(numbersSaid(said(action)), numbersIn(pictureOf(action, Other)))
            ).toEqual([])
        }
    })
})

describe('R-4.6 What a row does not say', () => {
    it('R-3.16.3 a Feast at a feudum its opponent rules: no pawn, for the record names no piece', () => {
        const parts = partsOf(pictureOf(feasted(Functions[0]), Other))
        expect(parts.filter(({ kind }) => kind === 'pawn')).toEqual([])
    })

    it('R-4.6.3 a Knight trade that kept no marker has none', () => {
        const trade = used({
            name: 'all three paid the monster',
            guildId: 'knight',
            fn: 'trade',
            details: { kind: 'knight-trade', taken: 3, kept: 0, price: 3 },
            params: { monster: 'behemoth' },
            drawn: []
        })
        expect(pictureOf(trade, Other)?.rows[0]).toEqual([
            guild('knight', 'trade'),
            shillings('spent', 3),
            { kind: 'monster', monster: 'behemoth', playerId: 'p1' }
        ])
    })
})

describe('R-4.6.2, R-4.6.4, R-4.7 What a guild paid', () => {
    it("points as a star, a reeve's by its reeve, writs as backs to others, and each seat's shillings", () => {
        const action = ActionSamples[ActionType.GuildAction]
        const reeve: Part = { kind: 'disc', disc: 'reeve', playerId: 'p1' }
        const paid = [seat('p2'), shillings('gained', 1)]
        expect(pictureOf(action, Other)?.rows.slice(1)).toEqual([
            [vp(3), reeve, vp(1), { kind: 'writ', tally: one('gained', 2) }],
            paid
        ])
        expect(pictureOf(action, Actor)?.rows.slice(1)).toEqual([
            [
                vp(3),
                reeve,
                vp(1),
                { kind: 'writ', writId: 'writ.mandate.1', tally: one('gained') },
                { kind: 'writ', writId: 'writ.mandate.2', tally: one('gained') }
            ],
            paid
        ])
    })

    it("R-4.6.4 a pot shared out is led by its guild's sign; a seat that got none is not named", () => {
        const [, pull] = Functions
        const push = Functions[Functions.length - 1]
        const split = (pot: string) => ({
            pot,
            shares: [
                { playerId: 'p1', amount: 1 },
                { playerId: 'p2', amount: 0 },
                { playerId: 'p3', amount: 1 }
            ],
            stays: 0
        })
        const shared = [seat('p1'), shillings('gained', 1), seat('p3'), shillings('gained', 1)]
        expect(pictureOf(used(pull, { split: split(FarmerPurse.id) }), Other)?.rows[1]).toEqual([
            guild('farmer'),
            ...shared
        ])
        expect(pictureOf(used(push, { split: split(MonkCoffer.id) }), Other)?.rows[1]).toEqual([
            guild('monk'),
            ...shared
        ])
    })

    it("R-3.16.3 a feast's points stand by the pawn that feasted", () => {
        expect(pictureOf(ActionSamples[ActionType.Feast], Other)?.rows[2]).toEqual([
            vp(1),
            { kind: 'pawn', playerId: 'p1' },
            vp(2)
        ])
    })

    it('R-3.15 repeated, its card lies on the Repeat, by the saltpeter too', () => {
        const [trade] = Functions
        for (const asRepeat of ['repeat', 'deja-vu'] as const) {
            expect(pictureOf({ ...used(trade), ...{ asRepeat } }, Other)?.card).toEqual({
                kind: 'card',
                card: 'guild',
                playerId: 'p1',
                over: asRepeat
            })
        }
    })
})
