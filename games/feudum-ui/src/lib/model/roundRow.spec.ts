import { createCallGameAction, createStalledGameAction } from '@tabletop/common'
import {
    ActionType,
    type BeginDawn,
    type CollectLandscapes,
    type EndRound,
    type Nourish,
    type NourishPawns,
    type ReplenishGuilds,
    type ReplenishMap,
    type RollProgressDie,
    type ScoreGame
} from '@tabletop/feudum'
import { describe, expect, it } from 'vitest'
import { pictureOf } from '$lib/model/actionRow.js'
import type { Part } from '$lib/model/rowParts.js'
import { ActionSamples, Base, NoRanks, sample, System } from '$lib/testing/actionSamples.js'
import {
    Arrow,
    at,
    good,
    Nothing,
    numbersIn,
    one,
    Other,
    partsOf,
    seat,
    Watcher
} from '$lib/testing/pictureParts.js'

const rowsOf = (action: Parameters<typeof pictureOf>[0]) => pictureOf(action, Other)?.rows
const gone = (playerId: string, character: 'monk' | 'knight'): Part => ({
    kind: 'pawn',
    playerId,
    character,
    lost: true
})
const wine = (playerId: string, count = 1): Part => ({
    kind: 'barrel',
    playerId,
    tally: one('spent', count)
})
const monkFell = {
    guildId: 'monk',
    playerId: 'p1',
    from: 'master',
    to: 'journeyman'
} as const
const FellPart: Part = {
    kind: 'rank',
    playerId: 'p1',
    guild: 'monk',
    fell: true,
    stars: 2,
    reeveReturned: false
}

describe('R-4.10 Feeding in pieces', () => {
    const nourish = (metadata: Nourish['metadata'], more: Partial<Nourish> = {}) =>
        sample<Nourish>({
            ...Base,
            type: ActionType.Nourish,
            wineFed: [],
            unfed: [],
            metadata,
            ...more
        })
    const left = { spaceId: 'space.forest.2', character: 'monk' } as const

    it('R-4.10.1 nobody lost: the food alone', () => {
        expect(rowsOf(nourish({ foodFed: [1, 2], returned: [] }))).toEqual([
            [good('food', one('spent', 2))]
        ])
    })

    it('R-4.10.1, R-4.5.4 a pawn that left is crossed out by its space, its vessel with it, and its rank falls', () => {
        const action = nourish(
            {
                foodFed: [1],
                returned: [{ n: 3, left: { ...left, vessel: 'ship' } }],
                rankChanges: [monkFell]
            },
            { wineFed: [2], unfed: [3] }
        )
        expect(rowsOf(action)).toEqual([
            [good('food', one('spent')), wine('p1')],
            [
                gone('p1', 'monk'),
                at('space.forest.2'),
                { kind: 'vessel', vessel: 'ship', lost: true }
            ],
            [FellPart]
        ])
    })

    it('R-4.3.3 a tile turned in to feed', () => {
        const action = nourish(
            { foodFed: [1], returned: [] },
            { wildTiles: [{ tileId: 'tile.forest.ii', good: 'food' }] }
        )
        expect(rowsOf(action)?.[1]).toEqual([
            { kind: 'tile', tileId: 'tile.forest.ii', tally: one('spent') },
            Arrow,
            good('food')
        ])
    })

    it('R-4.10-H4 the game feeds each seat in a row of its own, two pawns of two seats lost', () => {
        const action = sample<NourishPawns>({
            ...System,
            type: ActionType.NourishPawns,
            metadata: {
                fed: [
                    { playerId: 'p2', wineFed: [1], foodFed: [2], returned: [{ n: 3, left }] },
                    {
                        playerId: 'p1',
                        wineFed: [],
                        foodFed: [],
                        returned: [
                            { n: 1, left: { spaceId: 'space.desert.1', character: 'knight' } }
                        ]
                    }
                ],
                rankChanges: [monkFell]
            }
        })
        expect(rowsOf(action)).toEqual([
            [
                seat('p2'),
                good('food', one('spent')),
                wine('p2'),
                gone('p2', 'monk'),
                at('space.forest.2')
            ],
            [seat('p1'), gone('p1', 'knight'), at('space.desert.1')],
            [FellPart]
        ])
    })

    it('R-4.10-H4 one that fed nobody keeps its sentence', () => {
        const action = sample<NourishPawns>({
            ...System,
            type: ActionType.NourishPawns,
            metadata: { fed: [], rankChanges: [] }
        })
        expect(pictureOf(action, Other)).toBeUndefined()
    })
})

describe('R-4.11 The die in pieces', () => {
    const roll = (metadata: RollProgressDie['metadata']) =>
        sample<RollProgressDie>({ ...System, type: ActionType.RollProgressDie, metadata })
    const die = (region: 'sea' | 'forest'): Part => ({ kind: 'die', region })

    it('R-4.11.1 every face in order, the tile taken away, and the sun of a new epoch', () => {
        expect(rowsOf(ActionSamples[ActionType.RollProgressDie])).toEqual([
            [
                die('sea'),
                die('forest'),
                { kind: 'tile', tileId: 'tile.forest.ii', landscape: 'orchard', lost: true },
                Arrow,
                { kind: 'sun', epoch: 3 }
            ]
        ])
    })

    it('R-4.11.1 no epoch, no sun', () => {
        const removed = {
            region: 'forest',
            tileId: 'tile.forest.ii',
            landscape: 'orchard'
        } as const
        expect(rowsOf(roll({ faces: ['forest'], removed }))?.[0]).toHaveLength(2)
    })

    it('R-6.1-H1, R-4.11.2 epoch V met in a round: no die, and its sun', () => {
        expect(rowsOf(roll({ faces: [], epochTriggered: 'track.epoch.v' }))).toEqual([
            [Nothing, Arrow, { kind: 'sun', epoch: 5 }]
        ])
    })

    it('R-4.11-H2 neither rolled nor dawned: its sentence', () => {
        expect(pictureOf(roll({ faces: [] }), Other)).toBeUndefined()
    })
})

describe('R-4.12 A dawn in pieces', () => {
    const none = {
        ranks: [],
        landscapes: { empty: 0, filled: 0, vp: 0 },
        activeRegions: { regions: [], vp: 0 },
        disloyaltyVp: 0,
        total: 0
    }
    const dawn = (sheet: NonNullable<BeginDawn['metadata']>['sheet']) =>
        sample<BeginDawn>({
            ...System,
            type: ActionType.BeginDawn,
            metadata: { epoch: 'track.epoch.iii', sheet, fills: [] }
        })
    const total = (points: number): Part => ({ kind: 'vp', vp: points, total: true })

    it('R-4.12.1, R-4.9.2 a row a seat: its points, and the parts that are not 0, a loss below it', () => {
        expect(rowsOf(ActionSamples[ActionType.BeginDawn])).toEqual([
            [
                seat('p1'),
                total(5),
                { kind: 'score', of: 'ranks', vp: 3 },
                { kind: 'score', of: 'landscapes', vp: 2 },
                { kind: 'score', of: 'regions', vp: 1 },
                { kind: 'score', of: 'disloyalty', vp: -1 }
            ],
            [{ kind: 'landscape', landscape: 'orchard' }, at('space.forest.2')]
        ])
    })

    it('R-4.12.1 a seat with nothing is a 0, and one that loses is below it, in turn order', () => {
        expect(
            rowsOf(
                dawn([
                    { ...none, playerId: 'p2' },
                    { ...none, playerId: 'p1', disloyaltyVp: -2, total: -2 }
                ])
            )
        ).toEqual([
            [seat('p2'), total(0)],
            [seat('p1'), total(-2), { kind: 'score', of: 'disloyalty', vp: -2 }]
        ])
    })

    it('R-4.12.3 what each seat collected, and its ruler', () => {
        expect(rowsOf(ActionSamples[ActionType.CollectLandscapes])).toEqual([
            [
                { kind: 'landscape', landscape: 'archery-butt' },
                at('space.forest.2'),
                { kind: 'target', tally: one('gained', 2) },
                { kind: 'marker', playerId: 'p1', tally: one('gained', 2) },
                seat('p2'),
                { kind: 'target', tally: one('gained') },
                { kind: 'marker', playerId: 'p2', tally: one('gained') }
            ]
        ])
    })

    it('R-4.10.2 sulfur put in the barrel; and a seat that left every landscape', () => {
        const collect = (more: Partial<CollectLandscapes>) =>
            sample<CollectLandscapes>({
                ...Base,
                type: ActionType.CollectLandscapes,
                spaceIds: [],
                metadata: { collections: [], ...NoRanks },
                ...more
            })
        expect(rowsOf(collect({}))).toEqual([[Nothing]])
        const mined = collect({
            sulfurToBarrel: 2,
            metadata: {
                collections: [
                    {
                        spaceId: 'space.forest.2',
                        landscape: 'sulfur-mine',
                        collected: { kept: 3, paid: 0, rulerId: 'p2' }
                    }
                ],
                ...NoRanks
            }
        })
        expect(rowsOf(mined)?.[1]).toEqual([
            good('sulfur', one(undefined, 2)),
            Arrow,
            { kind: 'barrel', playerId: 'p1' }
        ])
    })

    it('R-4.12.4 goods from the haversack; none keeps its sentence', () => {
        const refill = (goods: NonNullable<ReplenishMap['metadata']>['goods']) =>
            sample<ReplenishMap>({
                ...System,
                type: ActionType.ReplenishMap,
                revealsInfo: true,
                metadata: { goods }
            })
        const wood = [
            { spaceId: 'space.forest.2', good: 'wood' },
            { spaceId: 'space.desert.1', good: 'wood' }
        ] as const
        expect(rowsOf(refill([...wood]))).toEqual([
            [{ kind: 'haversack' }, Arrow, good('wood', one('gained', 2))]
        ])
        expect(pictureOf(refill([]), Other)).toBeUndefined()
    })

    it('R-4.12.5 each guild refilled, by its sign; one that gained nothing is left out', () => {
        const refill = (metadata: ReplenishGuilds['metadata']) =>
            sample<ReplenishGuilds>({
                ...System,
                type: ActionType.ReplenishGuilds,
                revealsInfo: true,
                metadata
            })
        const guild = (id: 'merchant' | 'farmer' | 'alchemist' | 'knight' | 'noble' | 'monk') =>
            ({ kind: 'guild', guild: id }) as const
        const all = {
            market: [
                'guild.merchant.space.iron-2' as const,
                'guild.merchant.space.iron-3' as const
            ],
            carts: ['guild.alchemist.cart.wood-1' as const],
            vessels: ['ship' as const, 'ship' as const],
            knightRows: [
                { rowId: 'knight-row-1' as const, owner: { playerId: 'p1' }, added: 2 },
                { rowId: 'knight-row-5' as const, owner: { dummy: true as const }, added: 1 },
                { rowId: 'knight-row-2' as const, owner: { playerId: 'p2' }, added: 0 }
            ],
            scrolls: ['guild.noble.scroll.r1c1' as const],
            rosary: ['seal.10' as const],
            chickens: [{ space: 'guild.farmer.chicken.1' as const, bead: 'seal.1' as const }],
            barn: ['wood' as const, 'food' as const]
        }
        expect(rowsOf(refill(all))).toEqual([
            [guild('merchant'), good('iron', one('gained', 2))],
            [guild('farmer'), good('wood'), good('food'), { kind: 'bead', value: 2 }],
            [
                guild('alchemist'),
                good('wood'),
                { kind: 'vessel', vessel: 'ship', tally: one('gained', 2) }
            ],
            [
                guild('knight'),
                { kind: 'marker', playerId: 'p1', tally: one('gained', 2) },
                { kind: 'row-marker', rowId: 'knight-row-5', tally: one('gained') }
            ],
            [guild('noble'), { kind: 'seal', tally: one('gained') }],
            [guild('monk'), { kind: 'bead', value: 3 }]
        ])
        const nothing = {
            market: [],
            carts: [],
            vessels: [],
            knightRows: [],
            scrolls: [],
            rosary: [],
            chickens: [],
            barn: []
        }
        expect(pictureOf(refill(nothing), Other)).toBeUndefined()
    })
})

describe("R-2.2 A round's end in pieces", () => {
    const end = (metadata: EndRound['metadata']) =>
        sample<EndRound>({ ...System, type: ActionType.EndRound, metadata })

    it('R-3.3, R-2.2.5 the goods paid from pouches, and a crown in the colour of who starts next', () => {
        expect(rowsOf(ActionSamples[ActionType.EndRound])).toEqual([
            [
                seat('p1'),
                { kind: 'good', good: 'sulfur', tally: one('spent'), endsPair: true },
                { kind: 'crown', playerId: 'p2' }
            ]
        ])
    })

    it('R-4.10.2 pawns sober again: each drunk pawn, and what it is now', () => {
        const pawn: Part = { kind: 'pawn', playerId: 'p1' }
        expect(
            rowsOf(
                end({
                    startingPlayerId: 'p2',
                    pouchesPaid: [],
                    sobered: [
                        { playerId: 'p1', n: 1 },
                        { playerId: 'p3', n: 2 }
                    ]
                })
            )
        ).toEqual([
            [
                { ...pawn, drunk: true },
                Arrow,
                pawn,
                { ...pawn, playerId: 'p3', drunk: true },
                Arrow,
                { ...pawn, playerId: 'p3' }
            ],
            [{ kind: 'crown', playerId: 'p2' }]
        ])
    })
})

type Sheet = NonNullable<ScoreGame['metadata']>['sheet']

describe('R-6 The end in pieces', () => {
    const scored = (
        playerId: string,
        score: number,
        parts: { voyage?: number; empire?: number; shillings?: number; charters?: number[] } = {}
    ): Sheet[number] => ({
        playerId,
        voyage: { vp: parts.voyage ?? 0 },
        largeEmpire: {
            outposts: 0,
            farms: 0,
            towns: 0,
            feudums: 0,
            sets: 0,
            vp: parts.empire ?? 0
        },
        shillings: { held: 0, vp: parts.shillings ?? 0 },
        charters: (parts.charters ?? []).map((points) => ({
            writId: 'writ.charter.sulfur-barrel',
            vp: points
        })),
        total: 0,
        score
    })
    const end = (sheet: Sheet, winners: string[], barrels?: [string, number][]) =>
        sample<ScoreGame>({
            ...System,
            type: ActionType.ScoreGame,
            revealsInfo: true,
            metadata: {
                sheet,
                winners,
                ...(barrels
                    ? {
                          barrelTieBreak: barrels.map(([playerId, barrel]) => ({
                              playerId,
                              barrel
                          }))
                      }
                    : {})
            }
        })
    const total = (points: number): Part => ({ kind: 'vp', vp: points, total: true })
    const laurel = (playerId: string, score: number): Part => ({ kind: 'laurel', playerId, score })
    const barrel = (playerId: string, held: number): Part => ({ kind: 'barrel', playerId, held })

    it('R-6.2, R-6.3 a clear win: by place, each with its dot, and what the scoring added', () => {
        const action = end(
            [
                scored('p1', 40, { voyage: 5 }),
                scored('p2', 63, { voyage: 17, empire: 2, shillings: 7, charters: [5, 2] }),
                scored('p3', 51)
            ],
            ['p2']
        )
        expect(rowsOf(action)).toEqual([
            [
                seat('p2'),
                laurel('p2', 63),
                { kind: 'score', of: 'voyage', vp: 17 },
                { kind: 'score', of: 'empire', vp: 2 },
                { kind: 'score', of: 'shillings', vp: 7 },
                { kind: 'score', of: 'charters', vp: 7 }
            ],
            [seat('p3'), total(51)],
            [seat('p1'), total(40), { kind: 'score', of: 'voyage', vp: 5 }]
        ])
    })

    it('R-4.4.3 no charter is named, and one without a seal is on no row, for the record has none', () => {
        const action = end([scored('p1', 63, { charters: [5] })], ['p1'])
        expect(JSON.stringify(pictureOf(action, Watcher))).not.toContain('writ')
    })

    it('R-6.3 won by the barrel: the barrels of the seats that tied, a 0 among them', () => {
        const rows = rowsOf(
            end(
                [scored('p1', 60), scored('p2', 60), scored('p3', 9)],
                ['p2'],
                [
                    ['p1', 0],
                    ['p2', 2]
                ]
            )
        )
        expect(rows?.map(([first, second]) => [first, second])).toEqual([
            [seat('p2'), laurel('p2', 60)],
            [seat('p1'), total(60)],
            [seat('p3'), total(9)],
            [barrel('p1', 0), barrel('p2', 2)]
        ])
    })

    it('R-6.3 a shared win has two laurels', () => {
        const action = end(
            [scored('p1', 60), scored('p2', 60)],
            ['p1', 'p2'],
            [
                ['p1', 2],
                ['p2', 2]
            ]
        )
        expect(partsOf(pictureOf(action, Other)).filter(({ kind }) => kind === 'laurel')).toEqual([
            laurel('p1', 60),
            laurel('p2', 60)
        ])
    })

    it('R-6.2 a score below 0 is told as one', () => {
        expect(rowsOf(end([scored('p1', 5), scored('p2', -12)], ['p1']))?.[1]).toEqual([
            seat('p2'),
            total(-12)
        ])
    })

    it('a called game is its seats, with a laurel on the winner they named, and no total', () => {
        const call = (declaredWinnerId?: string) =>
            createCallGameAction({
                gameId: 'g',
                ballot: {
                    initiatorPlayerId: 'p1',
                    ...(declaredWinnerId ? { declaredWinnerId } : {}),
                    approvingPlayerIds: ['p1', 'p2'],
                    decliningPlayerIds: []
                },
                players: [1, 2, 3]
            })
        expect(rowsOf(call('p2'))).toEqual([[{ kind: 'seats', winnerId: 'p2' }]])
        expect(rowsOf(call())).toEqual([[{ kind: 'seats' }]])
        expect(rowsOf(createStalledGameAction({ gameId: 'g' }))).toEqual([[{ kind: 'seats' }]])
        expect(numbersIn(pictureOf(call('p2'), Other))).toEqual([])
    })
})
