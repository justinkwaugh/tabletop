import type { GameAction } from '@tabletop/common'
import {
    ActionType,
    type AnswerAttack,
    epochNumber,
    type FinaliseHand,
    type ForfeitCard,
    type GuildAction,
    type GuildFunctionOutcome,
    HydratedFeudumGameState,
    isPlaceVessel,
    type Improve,
    type Migrate,
    type Move,
    type PlaceDisc,
    type RevealPouches,
    type PlayMandate,
    type Tax,
    type TendLandscape
} from '@tabletop/feudum'
import {
    perspectivesOf,
    processedOf,
    realGames,
    recordFor,
    writsNamedIn
} from '@tabletop/feudum/testing'
import { describe, expect, it } from 'vitest'
import { describeAction } from '$lib/model/actionDescription.js'
import { pictureOf } from '$lib/model/actionRow.js'
import { entryRows, openingOrder } from '$lib/model/historyLines.js'
import { unbroken, type ActionPicture, type Part } from '$lib/model/rowParts.js'
import {
    ActionSamples,
    Base,
    EmptyGoods,
    NoRanks,
    Outcome,
    sample,
    System
} from '$lib/testing/actionSamples.js'
import {
    Actor,
    Arrow,
    at,
    good,
    Host,
    Nothing,
    numbersIn,
    numbersMissing,
    numbersSaid,
    one,
    Other,
    partsOf,
    seat,
    shillings,
    Watcher
} from '$lib/testing/pictureParts.js'
import { aggregateHistory, isHistoryGroup } from '$lib/utils/actionAggregator.js'

describe('R-5.1, R-4.4.4 What others may not know changes nothing they see', () => {
    interface Pair {
        readonly name: string
        readonly one: GameAction
        readonly another: GameAction
        readonly own: boolean
    }

    const hand = (cards: FinaliseHand['cards'], pouchGood?: FinaliseHand['pouchGood']) =>
        sample<FinaliseHand>({
            ...Base,
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards,
            ...(pouchGood ? { pouchGood } : {})
        })
    const explore = ActionSamples[ActionType.Explore]
    const keep = ActionSamples[ActionType.KeepWrits]
    const discard = ActionSamples[ActionType.DiscardWrit]
    const voyage = (drawnWritIds: NonNullable<PlaceDisc['metadata']>['drawnWritIds']) =>
        sample<PlaceDisc>({
            ...Base,
            type: ActionType.PlaceDisc,
            place: true,
            metadata: { disc: 'voyage', space: 'track.voyage.2', drawnCount: 1, drawnWritIds }
        })
    const guild = (drawnWritIds: GuildFunctionOutcome['drawnWritIds']) =>
        sample<GuildAction>({
            ...Base,
            type: ActionType.GuildAction,
            guildId: 'monk',
            fn: 'pull',
            params: {},
            metadata: {
                ...Outcome,
                details: { kind: 'monk-pull', sealIds: ['seal.1'], rosaryTotal: 9 },
                drawnCount: 2,
                keep: 1,
                drawnWritIds
            }
        })

    const Pairs: readonly Pair[] = [
        {
            name: 'R-3.1 which cards a hand holds',
            one: hand(['move', 'tax', 'guild', 'defend']),
            another: hand(['explore', 'harvest', 'conquer', 'repeat']),
            own: true
        },
        {
            name: 'R-3.1 how many, and the good in the pouch',
            one: hand(['move', 'tax', 'guild', 'defend']),
            another: hand(['move', 'tax', 'guild', 'defend', 'repeat'], 'saltpeter'),
            own: true
        },
        {
            name: 'R-3.10.1 the writs an Explore drew',
            one: explore,
            another: {
                ...explore,
                ...{
                    metadata: {
                        drawnCount: 3,
                        keep: 1,
                        drawnWritIds: ['writ.mandate.4', 'writ.mandate.5', 'writ.mandate.6']
                    }
                }
            },
            own: true
        },
        {
            name: 'R-4.4.1 the writ kept and those put under the deck',
            one: keep,
            another: {
                ...keep,
                ...{
                    keep: ['writ.mandate.9'],
                    metadata: {
                        keptCount: 1,
                        returnedCount: 2,
                        returned: [
                            { slot: 0, writId: 'writ.mandate.10' },
                            { slot: 1, writId: 'writ.mandate.11' }
                        ]
                    }
                }
            },
            own: true
        },
        {
            name: 'R-4.4.4 the writ discarded',
            one: discard,
            another: { ...discard, ...{ writId: 'writ.mandate.9' } },
            own: true
        },
        {
            name: 'R-4.4.4 a discard whose record keeps its writ back',
            one: discard,
            another: { ...discard, ...{ writId: undefined } },
            own: true
        },
        {
            name: 'R-3.7-H1 the writ a voyage space drew',
            one: voyage(['writ.mandate.4']),
            another: voyage(['writ.mandate.5']),
            own: true
        },
        {
            name: 'R-4.6.4 the writs a guild drew',
            one: guild(['writ.mandate.1', 'writ.mandate.2']),
            another: guild(['writ.mandate.3', 'writ.mandate.4']),
            own: true
        }
    ]

    it.each(Pairs)('$name: the actor sees the change, nobody else does', (pair) => {
        for (const looker of [Other, Watcher]) {
            expect(pictureOf(pair.another, looker)).toEqual(pictureOf(pair.one, looker))
        }
        expect(pictureOf(pair.another, Actor)).not.toEqual(pictureOf(pair.one, Actor))
        expect(pictureOf(pair.another, Host)).not.toEqual(pictureOf(pair.one, Host))
    })

    it('S57 Host View shows what its actor sees', () => {
        for (const { one: action } of Pairs) {
            expect(pictureOf(action, Host)).toEqual(pictureOf(action, Actor))
        }
    })

    it('R-3.14-H1 a let stand answer draws a barred ring, whatever the hand', () => {
        const stood = sample<AnswerAttack>({
            ...Base,
            type: ActionType.AnswerAttack,
            revealsInfo: true,
            flipDefend: false,
            metadata: { vp: 0 }
        })
        expect(pictureOf(stood, Other)).toEqual({ rows: [[Nothing]] })
    })
})

interface Drawn {
    readonly actor: ActionPicture
    readonly other?: ActionPicture
}

type Expected = Drawn | 'in words' | 'elsewhere'

const card = (
    kind: ForfeitCard['kind'],
    more: { over?: 'repeat' | 'deja-vu'; secondCard?: true } = {}
) => ({ kind: 'card', card: kind, playerId: 'p1', ...more }) as const
const writ = (n: 1 | 2 | 3, tally: ReturnType<typeof one> | undefined = one('gained')) =>
    ({ kind: 'writ', writId: `writ.mandate.${n}`, ...(tally ? { tally } : {}) }) as const
const backs = (count: number) => ({ kind: 'writ', tally: one('gained', count) }) as const

const Pictures: Readonly<Record<ActionType, Expected>> = {
    [ActionType.ChooseStartingGoods]: {
        actor: {
            rows: [
                [
                    good('sulfur'),
                    good('wood', one('gained', 2)),
                    { kind: 'good', good: 'sulfur' },
                    Arrow,
                    { kind: 'barrel', playerId: 'p1' }
                ]
            ]
        }
    },
    [ActionType.PlaceStartingPawn]: {
        actor: {
            rows: [
                [
                    { kind: 'pawn', playerId: 'p1', character: 'merchant' },
                    Arrow,
                    at('space.desert.3')
                ],
                [
                    {
                        kind: 'rank',
                        playerId: 'p1',
                        guild: 'merchant',
                        fell: false,
                        stars: 2,
                        reeveReturned: false
                    }
                ]
            ]
        }
    },
    [ActionType.FinaliseHand]: {
        actor: { rows: [[card('move'), card('tax'), { kind: 'good', good: 'sulfur' }]] },
        other: { rows: [[{ kind: 'hand', playerId: 'p1' }]] }
    },
    [ActionType.ForfeitCard]: {
        actor: { rows: [[{ kind: 'forfeit', card: 'conquer', playerId: 'p1' }]] }
    },
    [ActionType.PlayDefend]: {
        actor: { card: card('defend'), rows: [[{ kind: 'vp', vp: 2 }]] }
    },
    [ActionType.PlaceDisc]: {
        actor: {
            rows: [
                [
                    { kind: 'disc', disc: 'reeve', playerId: 'p1' },
                    Arrow,
                    { kind: 'guild', guild: 'monk' },
                    { kind: 'vp', vp: 2 }
                ]
            ]
        }
    },
    [ActionType.Move]: {
        actor: {
            card: card('move'),
            rows: [
                [
                    { kind: 'pawn', playerId: 'p1', character: 'monk' },
                    at('space.forest.2'),
                    { kind: 'way', way: 'ferry' },
                    { kind: 'shillings', tally: one('spent', 2) },
                    at('space.island.1'),
                    { kind: 'way', way: 'road' },
                    at('space.island.2')
                ],
                [at('space.island.2'), Arrow, good('iron')]
            ]
        }
    },
    [ActionType.Migrate]: {
        actor: {
            card: card('migrate'),
            rows: [
                [
                    { kind: 'pawn', playerId: 'p1', character: 'monk', lost: true },
                    at('space.forest.1'),
                    { kind: 'vessel', vessel: 'ship', lost: true },
                    { kind: 'pawn', playerId: 'p1', character: 'knight' },
                    Arrow,
                    at('space.desert.1'),
                    good('food', one('spent'))
                ],
                [{ kind: 'good', good: 'sulfur' }, Arrow, { kind: 'haversack' }]
            ]
        }
    },
    [ActionType.Influence]: {
        actor: {
            card: card('influence'),
            rows: [
                [
                    { kind: 'marker', playerId: 'p1', ruler: true },
                    at('space.forest.2'),
                    { kind: 'marker', playerId: 'p1' },
                    at('space.desert.2')
                ],
                [{ kind: 'shillings', tally: one('spent') }, Arrow, at('space.desert.2')]
            ]
        }
    },
    [ActionType.Tax]: {
        actor: {
            card: card('tax'),
            rows: [
                [
                    { kind: 'shillings', tally: one('gained', 5) },
                    { kind: 'marker', playerId: 'p1', tally: one('gained') },
                    { kind: 'guild', guild: 'knight' }
                ],
                [
                    {
                        kind: 'rank',
                        playerId: 'p1',
                        guild: 'merchant',
                        fell: false,
                        stars: 3,
                        reeveReturned: false
                    },
                    {
                        kind: 'rank',
                        playerId: 'p2',
                        guild: 'merchant',
                        fell: true,
                        stars: 2,
                        reeveReturned: false
                    }
                ]
            ]
        }
    },
    [ActionType.Explore]: {
        actor: { card: card('explore'), rows: [[writ(1), writ(2), writ(3)]] },
        other: { card: card('explore'), rows: [[backs(3)]] }
    },
    [ActionType.KeepWrits]: {
        actor: {
            rows: [
                [
                    writ(1),
                    {
                        kind: 'under-deck',
                        count: 2,
                        writIds: ['writ.mandate.2', 'writ.mandate.3']
                    }
                ]
            ]
        },
        other: { rows: [[backs(1), { kind: 'under-deck', count: 2, writIds: [] }]] }
    },
    [ActionType.DiscardWrit]: {
        actor: {
            rows: [[{ kind: 'under-deck', count: 1, writIds: ['writ.mandate.7'] }]]
        },
        other: { rows: [[{ kind: 'under-deck', count: 1, writIds: [] }]] }
    },
    [ActionType.Improve]: {
        actor: {
            card: card('improve'),
            rows: [
                [
                    at('space.forest.2'),
                    { kind: 'location', location: 'outpost' },
                    Arrow,
                    { kind: 'location', location: 'farm' }
                ],
                [
                    { kind: 'tile', tileId: 'tile.forest.ii', landscape: 'sulfur-mine' },
                    { kind: 'vp', vp: 3 }
                ]
            ]
        }
    },
    [ActionType.TendLandscape]: {
        actor: {
            card: card('improve'),
            rows: [
                [
                    { kind: 'landscape', landscape: 'sulfur-mine' },
                    at('space.forest.2'),
                    { kind: 'vp', vp: 1 }
                ],
                [good('sulfur', one('gained', 2)), { kind: 'seat', playerId: 'p2' }, good('sulfur')]
            ]
        }
    },
    [ActionType.Harvest]: {
        actor: {
            card: card('harvest'),
            rows: [
                [
                    at('space.forest.2'),
                    good('iron'),
                    good('wood', one('gained', 2)),
                    { kind: 'vp', vp: 1 }
                ],
                [
                    good('wood'),
                    { kind: 'bead', tally: one() },
                    Arrow,
                    { kind: 'seal', tally: one() }
                ]
            ]
        }
    },
    [ActionType.ChooseFavours]: {
        actor: {
            rows: [
                [
                    good('food'),
                    { kind: 'bead', tally: one() },
                    Arrow,
                    { kind: 'seal', tally: one() }
                ]
            ]
        }
    },
    [ActionType.StoreSulfur]: {
        actor: {
            rows: [
                [
                    { kind: 'good', good: 'sulfur', tally: { count: 2 } },
                    Arrow,
                    { kind: 'barrel', playerId: 'p1' }
                ]
            ]
        }
    },
    [ActionType.ReclaimImmunitySeal]: {
        actor: {
            rows: [
                [
                    { kind: 'marker', playerId: 'p1' },
                    at('space.desert.3'),
                    { kind: 'seal', tally: one('gained') }
                ]
            ]
        }
    },
    [ActionType.PlayMandate]: {
        actor: {
            rows: [
                [
                    { kind: 'writ', writId: 'writ.mandate.7' },
                    Arrow,
                    { kind: 'shillings', tally: one('gained', 3) }
                ],
                [
                    { kind: 'tile', tileId: 'tile.forest.ii', tally: one('spent') },
                    Arrow,
                    good('iron')
                ]
            ]
        }
    },
    [ActionType.SpendRegionTile]: {
        actor: {
            rows: [
                [
                    { kind: 'tile', tileId: 'tile.forest.ii', tally: one('spent') },
                    Arrow,
                    good('iron')
                ]
            ]
        }
    },
    [ActionType.PlaceVessel]: {
        actor: {
            rows: [[{ kind: 'vessel', vessel: 'flying-machine' }, Arrow, at('space.desert.3')]]
        }
    },
    [ActionType.RevealPouches]: {
        actor: {
            rows: [
                [
                    { kind: 'seat', playerId: 'p1' },
                    { kind: 'good', good: 'sulfur', endsPair: true }
                ]
            ]
        }
    },
    [ActionType.GuildAction]: 'elsewhere',
    [ActionType.Feast]: 'elsewhere',
    [ActionType.Conquer]: 'elsewhere',
    [ActionType.AnswerAttack]: 'elsewhere',
    [ActionType.CommitAttack]: 'elsewhere',
    [ActionType.StarveThePeople]: 'elsewhere',
    [ActionType.AnswerStarve]: 'elsewhere',
    [ActionType.Nourish]: 'elsewhere',
    [ActionType.NourishPawns]: 'elsewhere',
    [ActionType.RollProgressDie]: 'elsewhere',
    [ActionType.BeginDawn]: 'elsewhere',
    [ActionType.ReplenishMap]: 'elsewhere',
    [ActionType.ReplenishGuilds]: 'elsewhere',
    [ActionType.CollectLandscapes]: 'elsewhere',
    [ActionType.EndRound]: 'elsewhere',
    [ActionType.ScoreGame]: 'elsewhere',
    [ActionType.StartRound]: 'in words',
    [ActionType.AdvanceTurn]: 'in words'
}

describe('R-X.1 What each Action draws (contract: Game log and history)', () => {
    it.each(Object.values(ActionType))('%s', (type) => {
        const expected = Pictures[type]
        const seen = [Actor, Other, Watcher].map((looker) => pictureOf(ActionSamples[type], looker))
        if (expected === 'in words') {
            expect(seen).toEqual([undefined, undefined, undefined])
        } else if (expected === 'elsewhere') {
            for (const picture of seen) {
                expect(partsOf(picture).length).toBeGreaterThan(0)
            }
        } else {
            const { actor, other = actor } = expected
            expect(seen).toEqual([actor, other, other])
        }
    })

    it('An Action this version does not know has no picture', () => {
        expect(pictureOf({ ...Base, type: 'BuildCathedral' }, Actor)).toBeUndefined()
        expect(pictureOf({ ...Base, type: 'constructor' }, Actor)).toBeUndefined()
    })

    it('A record without its details keeps its sentence, and never draws a part of the truth', () => {
        for (const type of Object.values(ActionType)) {
            const bare = { ...ActionSamples[type], metadata: undefined }
            const whole = 'metadata' in ActionSamples[type]
            const drawn = pictureOf(bare, Actor)
            if (whole && type !== ActionType.DiscardWrit) {
                expect(drawn, type).toBeUndefined()
            } else {
                expect(drawn, type).toEqual(pictureOf(ActionSamples[type], Actor))
            }
        }
    })
})

describe('What the older words told and the pieces must tell too', () => {
    const migrate = (onto: Migrate['onto']) =>
        pictureOf(
            sample<Migrate>({
                ...Base,
                type: ActionType.Migrate,
                pawn: 1,
                onto,
                metadata: { left: { spaceId: 'space.forest.1', character: 'monk' }, ...NoRanks }
            }),
            Other
        )

    it('R-3.6 a Migrate onto the board cost a food; one that only leaves cost none', () => {
        const onto = migrate({ character: 'knight', spaceId: 'space.desert.1' })
        expect(partsOf(onto)).toContainEqual(good('food', one('spent')))
        expect(partsOf(migrate('off')).map(({ kind }) => kind)).toEqual(['card', 'pawn', 'space'])
    })

    it('R-4.3.1, R-4.3.2 an Improve that took no tile shows it crossed out, stack empty or not yet legal', () => {
        const untaken = (noTile: 'empty' | 'prohibited') =>
            sample<Improve>({
                ...Base,
                type: ActionType.Improve,
                spaceId: 'space.forest.2',
                metadata: {
                    from: 'outpost',
                    to: 'farm',
                    discId: 'disc.double.9',
                    noTile,
                    ...NoRanks
                }
            })
        for (const noTile of ['empty', 'prohibited'] as const) {
            expect(pictureOf(untaken(noTile), Other)?.rows[1]).toEqual([
                { kind: 'no-tile', region: 'forest', lost: true }
            ])
        }
    })

    it('R-3.9 a Tax that declined Reinforcements crosses the marker out; one with none to take shows none', () => {
        const tax = (collect?: false) =>
            sample<Tax>({
                ...Base,
                type: ActionType.Tax,
                ...(collect === false ? { collect } : {}),
                metadata: { shillings: 0, ...NoRanks }
            })
        expect(pictureOf(tax(false), Other)?.rows).toEqual([
            [
                { kind: 'shillings', tally: one('gained', 0) },
                { kind: 'marker', playerId: 'p1', lost: true }
            ]
        ])
        expect(pictureOf(tax(), Other)?.rows).toEqual([
            [{ kind: 'shillings', tally: one('gained', 0) }]
        ])
    })

    it('R-3.15 a Repeat lies under the card it repeats; forfeited, it is itself crossed out', () => {
        const repeated = { ...ActionSamples[ActionType.Tax], ...{ asRepeat: 'repeat' } }
        expect(pictureOf(repeated, Other)?.card).toEqual(card('tax', { over: 'repeat' }))
        const dejaVu = { ...ActionSamples[ActionType.Tax], ...{ asRepeat: 'deja-vu' } }
        expect(pictureOf(dejaVu, Other)?.card).toEqual(card('tax', { over: 'deja-vu' }))

        const forfeited = sample<ForfeitCard>({
            ...Base,
            type: ActionType.ForfeitCard,
            kind: 'repeat'
        })
        expect(pictureOf(forfeited, Other)?.rows).toEqual([
            [{ kind: 'forfeit', card: 'repeat', playerId: 'p1' }]
        ])
    })

    it('R-3.3-H1 the first of two cards shows the sulfur that allowed it', () => {
        const first = { ...ActionSamples[ActionType.Tax], ...{ secondCard: true } }
        expect(pictureOf(first, Other)?.card).toEqual(card('tax', { secondCard: true }))
    })

    it('R-4.2 a vessel boarded is gained, one of its own placed is spent, and one left is crossed out', () => {
        const sail = (vessel: 'board' | 'place') =>
            sample<Move>({
                ...Base,
                type: ActionType.Move,
                steps: [
                    {
                        piece: { kind: 'pawn', playerId: 'p1', n: 1 },
                        to: 'space.island.1',
                        medium: 'ship',
                        vessel
                    }
                ],
                metadata: {
                    steps: [
                        {
                            routeId: 'route.road.forest-1--forest-2',
                            from: 'space.forest.2',
                            character: 'monk',
                            vessel: 'ship',
                            left: 'submersible'
                        }
                    ]
                }
            })
        const steps = (change: 'gained' | 'spent') => [
            { kind: 'pawn', playerId: 'p1', character: 'monk' },
            at('space.forest.2'),
            { kind: 'vessel', vessel: 'submersible', lost: true },
            { kind: 'vessel', vessel: 'ship', tally: one(change) },
            { kind: 'way', way: 'ship' },
            at('space.island.1')
        ]
        expect(pictureOf(sail('board'), Other)?.rows).toEqual([steps('gained')])
        expect(pictureOf(sail('place'), Other)?.rows).toEqual([steps('spent')])
    })

    it.each([
        ['a Migrate', ActionSamples[ActionType.Migrate], 'ship'],
        ['a vessel placed', ActionSamples[ActionType.PlaceVessel], 'ship']
    ])('R-4.2 %s crosses out the vessel left behind', (_what, action, vessel) => {
        const played = isPlaceVessel(action)
            ? { ...action, metadata: { spaceId: 'space.desert.3' as const, left: 'ship' as const } }
            : action
        const parts = partsOf(pictureOf(played, Other))
        expect(parts).toContainEqual({ kind: 'vessel', vessel, lost: true })
        expect(parts).not.toContainEqual({ kind: 'vessel', vessel })
    })

    it('an arrow keeps what it points at when a row wraps, and the fare paid on the way', () => {
        const [path] = pictureOf(ActionSamples[ActionType.Move], Other)?.rows ?? []
        const kinds = unbroken(path).map((parts) => parts.map(({ kind }) => kind))
        expect(kinds).toEqual([
            ['pawn'],
            ['space'],
            ['way', 'shillings', 'space'],
            ['way', 'space']
        ])
        expect(unbroken(path).flat()).toEqual(path)
    })

    it('R-4.6.2 a seat paid keeps what it is paid as the row wraps', () => {
        const paid = [seat('p2'), shillings('gained', 1), seat('p3'), shillings('gained', 2)]
        expect(unbroken(paid)).toEqual([paid.slice(0, 2), paid.slice(2)])
    })

    it("R-4.6.1 the lines a move finished stay by their guild's sign", () => {
        const sign: Part = { kind: 'guild', guild: 'noble' }
        const seals: Part = { kind: 'seal', tally: one(undefined, 2) }
        const lines = (of: 'rows' | 'columns'): Part => ({ kind: 'bars', lines: of, finished: 1 })
        expect(unbroken([Arrow, seals, sign, lines('rows'), lines('columns')])).toEqual([
            [Arrow, seals],
            [sign, lines('rows'), lines('columns')]
        ])
    })

    it('R-3.7 two pawns read as two paths, and a target pilfered as the marker it became', () => {
        const step = (n: 1 | 2, to: 'space.forest.1' | 'space.forest.2') => ({
            piece: { kind: 'pawn', playerId: 'p1', n } as const,
            to,
            medium: 'road' as const
        })
        const move = sample<Move>({
            ...Base,
            type: ActionType.Move,
            steps: [step(1, 'space.forest.1'), step(2, 'space.forest.2')],
            pilfer: {
                piece: { kind: 'pawn', playerId: 'p1', n: 2 },
                from: 'landscape',
                resource: 'targets'
            },
            metadata: {
                steps: [
                    {
                        routeId: 'route.road.forest-1--forest-2',
                        from: 'space.forest.2',
                        character: 'monk'
                    },
                    {
                        routeId: 'route.road.forest-1--forest-2',
                        from: 'space.forest.1',
                        character: 'noble'
                    }
                ],
                pilfer: { spaceId: 'space.forest.2', marker: true }
            }
        })
        const rows = pictureOf(move, Other)?.rows
        expect(rows).toHaveLength(3)
        expect(rows?.[2]).toEqual([
            at('space.forest.2'),
            Arrow,
            { kind: 'marker', playerId: 'p1', tally: one('gained') }
        ])
    })

    it('R-3.11 an orchard tended and left lying shows no share; R-4.4-H2 an empty deck crosses a back out', () => {
        const tended = sample<TendLandscape>({
            ...Base,
            type: ActionType.TendLandscape,
            tileId: 'tile.forest.ii',
            spaceId: 'space.forest.2',
            collect: false,
            metadata: { landscape: 'orchard', filled: 2, vp: 1, ...NoRanks }
        })
        expect(pictureOf(tended, Other)?.rows).toHaveLength(1)

        const explored = {
            ...ActionSamples[ActionType.Explore],
            ...{ metadata: { drawnCount: 0, keep: 0, drawnWritIds: [] } }
        }
        expect(pictureOf(explored, Other)?.rows).toEqual([[{ kind: 'writ', lost: true }]])
    })

    it('R-3.10 favours declined, and a disc kept, are told as nothing taken', () => {
        const none = {
            ...ActionSamples[ActionType.ChooseFavours],
            ...{
                favours: undefined,
                metadata: {
                    spaceId: 'space.forest.2',
                    drawn: EmptyGoods,
                    favours: EmptyGoods,
                    beadsFlipped: 0
                }
            }
        }
        expect(pictureOf(none, Other)?.rows).toEqual([[{ kind: 'none' }]])

        const kept = sample<PlaceDisc>({ ...Base, type: ActionType.PlaceDisc, place: false })
        expect(pictureOf(kept, Other)?.rows).toEqual([
            [{ kind: 'disc', disc: 'player', playerId: 'p1' }, { kind: 'none' }]
        ])
    })

    const Rewards: readonly [string, NonNullable<PlayMandate['metadata']>['received'], Part[]][] = [
        ['goods', { kind: 'goods', goods: ['iron', 'iron'] }, [good('iron', one('gained', 2))]],
        [
            'a vessel',
            { kind: 'vessel', vessel: 'ship' },
            [{ kind: 'vessel', vessel: 'ship', tally: one('gained') }]
        ],
        [
            'markers',
            { kind: 'influence', amount: 2 },
            [{ kind: 'marker', playerId: 'p1', tally: one('gained', 2) }]
        ],
        ['seals', { kind: 'seal', amount: 1 }, [{ kind: 'seal', tally: one('gained') }]],
        ['a bead', { kind: 'bead', sealIds: ['seal.1'] }, [{ kind: 'bead', value: 2 }]]
    ]
    it.each(Rewards)('R-4.4.2 a mandate that gave %s', (_name, received, parts) => {
        const played = {
            ...ActionSamples[ActionType.PlayMandate],
            ...{ wildTiles: [], metadata: { slot: 1, received } }
        }
        expect(pictureOf(played, Other)?.rows).toEqual([
            [{ kind: 'writ', writId: 'writ.mandate.7' }, Arrow, ...parts]
        ])
    })
})

const LeftInWords = ['No pawn needed feeding', 'No new goods', 'The guilds refilled: nothing']

const TellsEveryNumber: ReadonlySet<string> = new Set([
    ActionType.GuildAction,
    ActionType.Feast,
    ActionType.Conquer,
    ActionType.AnswerAttack,
    ActionType.CommitAttack,
    ActionType.StarveThePeople,
    ActionType.AnswerStarve,
    ActionType.Nourish,
    ActionType.NourishPawns
])

describe('R-X.2 Whole games at 2 to 5 seats, every entry from every perspective', () => {
    it.each(realGames().map((walk) => ({ walk, seats: walk.game.players.length })))(
        '$seats seats: no entry is empty, what is left in words is known, and no row names a writ its looker may not see',
        ({ walk }) => {
            const actions = processedOf(walk)
            const final = new HydratedFeudumGameState(walk.final)
            const drawn = new Set<string>()
            for (const perspective of perspectivesOf(walk)) {
                const viewerId = perspective.kind === 'player' ? perspective.playerId : undefined
                const seen = actions.map((action) => recordFor(action, perspective, walk))
                const entries = aggregateHistory(seen, {
                    rounds: final.roundManager.series,
                    epoch: epochNumber(final)
                }).filter(isHistoryGroup)
                for (const entry of entries) {
                    const lines = entryRows(entry, { viewerId }).lines
                    expect(lines.length, entry.id).toBeGreaterThan(0)
                    for (const { actions: told } of lines) {
                        for (const { action, picture } of told) {
                            const said =
                                describeAction(action, {
                                    viewerId,
                                    nameOf: () => 'Somebody',
                                    dummyName: () => 'grey',
                                    placeName: () => 'a space'
                                }) ?? ''
                            if (!picture) {
                                expect(LeftInWords).toContain(said)
                                continue
                            }
                            if (viewerId === undefined && TellsEveryNumber.has(action.type)) {
                                expect(
                                    numbersMissing(numbersSaid(said), numbersIn(picture)),
                                    said
                                ).toEqual([])
                            }
                            drawn.add(action.type)
                            expect(partsOf(picture).length, action.type).toBeGreaterThan(0)
                            const open = new Set(writsNamedIn(action))
                            for (const writId of writsNamedIn(picture)) {
                                expect(open.has(writId), action.type).toBe(true)
                            }
                        }
                    }
                }
                actions.forEach((action, index) => {
                    expect(pictureOf(action, { viewerId }), action.type).toEqual(
                        pictureOf(seen[index], { viewerId })
                    )
                })
            }
            expect(drawn.size).toBeGreaterThan(20)
        }
    )
})

describe("R-3.1 An entry's rows", () => {
    const hand = (playerId: string, index: number): GameAction => ({
        ...ActionSamples[ActionType.FinaliseHand],
        id: `hand-${playerId}`,
        playerId,
        index
    })
    const entryOf = (actions: readonly GameAction[]) => {
        const [group] = aggregateHistory(actions, { rounds: [], epoch: 1 }).filter(isHistoryGroup)
        return group
    }
    const hands = [hand('p2', 0), hand('p1', 1), hand('p3', 2)]

    it('the hands others chose are one row of backs, the own hand a row of its own', () => {
        const lines = entryRows(entryOf(hands), { viewerId: 'p1' }).lines
        expect(lines.map(({ actions }) => actions.map(({ action }) => action.playerId))).toEqual([
            ['p2', 'p3'],
            ['p1']
        ])
        expect(lines[1].actions[0].seat).toBe('p1')
        expect(lines[0].actions.every(({ seat }) => seat === undefined)).toBe(true)
    })

    it('R-3.1-H1 a reveal of empty pouches has no row beside the hands, and a row where it is alone', () => {
        const reveal = (pouches: NonNullable<RevealPouches['metadata']>['pouches']): GameAction =>
            sample<RevealPouches>({
                ...System,
                type: ActionType.RevealPouches,
                revealsInfo: true,
                index: 3,
                metadata: { pouches }
            })
        const empty = reveal([])
        const beside = entryOf([...hands, empty])
        const lines = entryRows(beside, { viewerId: 'p1' }).lines
        expect(lines.flatMap(({ actions }) => actions).map(({ action }) => action.type)).toEqual(
            hands.map(({ type }) => type)
        )
        expect(entryRows(beside, { viewerId: 'p1' }).unshown).toEqual([empty])

        const alone = entryOf([empty])
        expect(entryRows(alone, { viewerId: 'p1' }).lines).toHaveLength(1)
        expect(entryRows(alone, { viewerId: 'p1' }).unshown).toEqual([])

        const full = entryOf([...hands, reveal([{ playerId: 'p1', good: 'sulfur' }])])
        expect(entryRows(full, { viewerId: 'p1' }).lines).toHaveLength(3)
        expect(entryRows(full, { viewerId: 'p1' }).unshown).toEqual([])
    })

    it('Host View has a row to each hand, each led by its seat', () => {
        const lines = entryRows(entryOf(hands), { viewerId: 'p1', hostView: true }).lines
        expect(lines.map(({ actions }) => actions.map(({ seat }) => seat))).toEqual([
            ['p2'],
            ['p1'],
            ['p3']
        ])
    })

    it("a turn's own rows have no dot, for its name stands over them", () => {
        const [line] = entryRows(
            entryOf([{ ...ActionSamples[ActionType.Tax], index: 0 }]),
            Other
        ).lines
        expect(line.actions[0].seat).toBeUndefined()
        expect(line.actions[0].picture).toBeDefined()
    })

    it('an unknown Action still has its line', () => {
        const [line] = entryRows(
            entryOf([{ ...System, type: 'BuildCathedral', playerId: 'p1', index: 0 }]),
            Other
        ).lines
        expect(line.actions).toHaveLength(1)
    })
})

describe('R-3.2 The order the game opened in', () => {
    const chose = (playerId: string): GameAction => ({
        ...ActionSamples[ActionType.ChooseStartingGoods],
        playerId
    })

    it('is led by the first seat to choose its goods, however far the start player has moved on', () => {
        expect(openingOrder([chose('p2'), chose('p3')], ['p1', 'p2', 'p3'])).toEqual([
            'p2',
            'p3',
            'p1'
        ])
    })

    it('is the turn order itself before anyone has chosen', () => {
        expect(openingOrder([], ['p3', 'p1', 'p2'])).toEqual(['p3', 'p1', 'p2'])
    })
})
