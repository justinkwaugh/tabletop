import { ActionSource, type GameAction } from '@tabletop/common'
import {
    ActionType,
    DiscardAnyTime,
    type AdvanceTurn,
    type AnswerAttack,
    type AnswerStarve,
    type BeginDawn,
    type ChooseFavours,
    type ChooseStartingGoods,
    type CollectLandscapes,
    type CommitAttack,
    type Conquer,
    type DiscardWrit,
    type EndRound,
    type Explore,
    type Feast,
    type FinaliseHand,
    type ForfeitCard,
    type GuildAction,
    type Harvest,
    type Improve,
    type Influence,
    type KeepWrits,
    type Migrate,
    type Move,
    type Nourish,
    type NourishPawns,
    type PlaceDisc,
    type PlaceStartingPawn,
    type PlaceVessel,
    type PlayDefend,
    type PlayMandate,
    type RankChange,
    type ReclaimImmunitySeal,
    type ReplenishGuilds,
    type ReplenishMap,
    type RevealPouches,
    type RollProgressDie,
    type ScoreGame,
    type SpendRegionTile,
    type StartRound,
    type StarveThePeople,
    type StoreSulfur,
    type Tax,
    type TendLandscape
} from '@tabletop/feudum'

export const Base = { id: 'a', gameId: 'g', source: ActionSource.User, playerId: 'p1' }
const SystemSource: ActionSource.System = ActionSource.System
export const System = { id: 'a', gameId: 'g', source: SystemSource }

export function sample<T extends GameAction>(action: T): GameAction {
    return action
}

export const NoRanks = { rankChanges: [] }

export const EmptyGoods = { saltpeter: 0, sulfur: 0, iron: 0, wood: 0, food: 0 }

export const MerchantRanks: { rankChanges: RankChange[] } = {
    rankChanges: [
        { guildId: 'merchant', playerId: 'p1', from: 'journeyman', to: 'master' },
        { guildId: 'merchant', playerId: 'p2', from: 'master', to: 'journeyman' }
    ]
}

export const Outcome = {
    points: 0,
    reevePoints: 0,
    reeveOffered: false,
    drawnWritIds: [],
    rankChanges: []
}

export const ActionSamples: Readonly<Record<ActionType, GameAction>> = {
    [ActionType.ChooseStartingGoods]: sample<ChooseStartingGoods>({
        ...Base,
        type: ActionType.ChooseStartingGoods,
        goods: ['wood', 'wood', 'sulfur'],
        sulfurToBarrel: true
    }),
    [ActionType.PlaceStartingPawn]: sample<PlaceStartingPawn>({
        ...Base,
        type: ActionType.PlaceStartingPawn,
        character: 'merchant',
        spaceId: 'space.desert.3',
        metadata: {
            rankChanges: [{ guildId: 'merchant', playerId: 'p1', to: 'journeyman' }]
        }
    }),
    [ActionType.FinaliseHand]: sample<FinaliseHand>({
        ...Base,
        type: ActionType.FinaliseHand,
        revealsInfo: true,
        cards: ['move', 'tax'],
        pouchGood: 'sulfur'
    }),
    [ActionType.ForfeitCard]: sample<ForfeitCard>({
        ...Base,
        type: ActionType.ForfeitCard,
        kind: 'conquer',
        secondCard: true
    }),
    [ActionType.PlayDefend]: sample<PlayDefend>({
        ...Base,
        type: ActionType.PlayDefend,
        metadata: { vp: 2 }
    }),
    [ActionType.PlaceDisc]: sample<PlaceDisc>({
        ...Base,
        type: ActionType.PlaceDisc,
        place: true,
        metadata: { disc: 'reeve', guildId: 'monk', reevePoints: 2 }
    }),
    [ActionType.Move]: sample<Move>({
        ...Base,
        type: ActionType.Move,
        steps: [
            {
                piece: { kind: 'pawn', playerId: 'p1', n: 1 },
                to: 'space.island.1',
                medium: 'ship',
                ferry: true
            },
            {
                piece: { kind: 'pawn', playerId: 'p1', n: 1 },
                to: 'space.island.2',
                medium: 'road'
            }
        ],
        pilfer: {
            piece: { kind: 'pawn', playerId: 'p1', n: 1 },
            from: 'farm',
            resource: 'iron'
        },
        metadata: {
            steps: [
                {
                    routeId: 'route.road.forest-1--forest-2',
                    from: 'space.forest.2',
                    character: 'monk',
                    fare: 2
                },
                {
                    routeId: 'route.road.forest-2--forest-3',
                    from: 'space.island.1',
                    character: 'monk'
                }
            ],
            pilfer: { spaceId: 'space.island.2' }
        }
    }),
    [ActionType.Migrate]: sample<Migrate>({
        ...Base,
        type: ActionType.Migrate,
        pawn: 2,
        onto: { character: 'knight', spaceId: 'space.desert.1' },
        distantKin: true,
        metadata: {
            left: { spaceId: 'space.forest.1', character: 'monk', vessel: 'ship', wine: true },
            ...NoRanks
        }
    }),
    [ActionType.Influence]: sample<Influence>({
        ...Base,
        type: ActionType.Influence,
        moneyIsInfluence: 'space.desert.2',
        metadata: {
            placements: [
                { spaceId: 'space.forest.2', role: 'ruler' },
                { spaceId: 'space.desert.2', role: 'serf', displacedPlayerId: 'p2' }
            ],
            ...NoRanks
        }
    }),
    [ActionType.Tax]: sample<Tax>({
        ...Base,
        type: ActionType.Tax,
        metadata: { shillings: 5, reinforcements: 'knight-row', ...MerchantRanks }
    }),
    [ActionType.GuildAction]: sample<GuildAction>({
        ...Base,
        type: ActionType.GuildAction,
        guildId: 'merchant',
        fn: 'pull',
        params: { goods: ['iron'] },
        metadata: {
            ...Outcome,
            details: {
                kind: 'merchant-pull',
                spaces: ['guild.merchant.space.iron-2'],
                rows: 1,
                columns: 2
            },
            completions: 2,
            points: 3,
            reevePoints: 1,
            drawnCount: 2,
            keep: 1,
            drawnWritIds: ['writ.mandate.1', 'writ.mandate.2'],
            payment: {
                members: [{ playerId: 'p2', amount: 1 }],
                charity: { id: 'guild.merchant', amount: 1 },
                generalSupply: 1
            },
            rankChanges: []
        }
    }),
    [ActionType.Feast]: sample<Feast>({
        ...Base,
        type: ActionType.Feast,
        spaceId: 'space.desert.2',
        opponentId: 'p2',
        guildId: 'monk',
        params: {},
        metadata: {
            ...Outcome,
            fn: 'pull',
            feastPoints: 2,
            details: { kind: 'monk-pull', sealIds: ['seal.1'], rosaryTotal: 9 },
            points: 1
        }
    }),
    [ActionType.Explore]: sample<Explore>({
        ...Base,
        type: ActionType.Explore,
        revealsInfo: true,
        metadata: {
            drawnCount: 3,
            keep: 1,
            drawnWritIds: ['writ.mandate.1', 'writ.mandate.2', 'writ.mandate.3']
        }
    }),
    [ActionType.KeepWrits]: sample<KeepWrits>({
        ...Base,
        type: ActionType.KeepWrits,
        keep: ['writ.mandate.1'],
        metadata: {
            keptCount: 1,
            returnedCount: 2,
            returned: [
                { slot: 0, writId: 'writ.mandate.2' },
                { slot: 1, writId: 'writ.mandate.3' }
            ]
        }
    }),
    [ActionType.DiscardWrit]: sample<DiscardWrit>({
        ...Base,
        type: ActionType.DiscardWrit,
        writId: 'writ.mandate.7',
        ...DiscardAnyTime,
        metadata: { slot: 2 }
    }),
    [ActionType.Improve]: sample<Improve>({
        ...Base,
        type: ActionType.Improve,
        spaceId: 'space.forest.2',
        metadata: {
            from: 'outpost',
            to: 'farm',
            discId: 'disc.double.9',
            tile: { tileId: 'tile.forest.ii', landscape: 'sulfur-mine', vp: 3 },
            ...NoRanks
        }
    }),
    [ActionType.TendLandscape]: sample<TendLandscape>({
        ...Base,
        type: ActionType.TendLandscape,
        tileId: 'tile.forest.ii',
        spaceId: 'space.forest.2',
        collect: true,
        metadata: {
            landscape: 'sulfur-mine',
            filled: 2,
            vp: 1,
            collected: { kept: 2, paid: 1, rulerId: 'p2' },
            ...NoRanks
        }
    }),
    [ActionType.Harvest]: sample<Harvest>({
        ...Base,
        type: ActionType.Harvest,
        revealsInfo: true,
        spaceId: 'space.forest.2',
        mode: 'favours',
        metadata: {
            total: 3,
            drawn: { ...EmptyGoods, wood: 2, iron: 1 },
            vp: 1,
            favours: { ...EmptyGoods, wood: 1 },
            beadsFlipped: 1
        }
    }),
    [ActionType.Conquer]: sample<Conquer>({
        ...Base,
        type: ActionType.Conquer,
        spaceId: 'space.desert.3',
        target: { kind: 'pawn', playerId: 'p2', n: 1 },
        metadata: { defenderId: 'p2', character: 'knight', asked: true }
    }),
    [ActionType.AnswerAttack]: sample<AnswerAttack>({
        ...Base,
        playerId: 'p2',
        type: ActionType.AnswerAttack,
        revealsInfo: true,
        flipDefend: true,
        metadata: { vp: 2 }
    }),
    [ActionType.CommitAttack]: sample<CommitAttack>({
        ...Base,
        type: ActionType.CommitAttack,
        saltpeter: 2,
        weapons: [{ writId: 'writ.mandate.1', alternative: 'writ.mandate.1.alt.2' }],
        metadata: {
            defenderId: 'p2',
            spaceId: 'space.desert.3',
            target: { kind: 'pawn', playerId: 'p2', n: 1 },
            defendFlipped: true,
            attack: { pawns: 2, monsters: 0, saltpeter: 2, weapons: 2, serf: 0, total: 6 },
            defence: { pawns: 1, monsters: 0, feudum: 0, subject: 0, defend: 2, total: 3 },
            attackerWins: true,
            vp: 3,
            rankChanges: [{ guildId: 'knight', playerId: 'p2', from: 'master' }],
            conquered: { kind: 'pawn', n: 1, character: 'knight' },
            weaponStrengths: [{ writId: 'writ.mandate.1', attack: 2, slot: 0 }]
        }
    }),
    [ActionType.StarveThePeople]: sample<StarveThePeople>({
        ...Base,
        type: ActionType.StarveThePeople,
        spaceId: 'space.desert.3',
        targetPlayerId: 'p2',
        role: 'serf',
        metadata: {
            asked: false,
            starved: { beads: ['seal.1', 'seal.2'], rankChanges: [] }
        }
    }),
    [ActionType.AnswerStarve]: sample<AnswerStarve>({
        ...Base,
        playerId: 'p2',
        type: ActionType.AnswerStarve,
        revealsInfo: true,
        royalImmunity: true,
        metadata: { actorId: 'p1', spaceId: 'space.desert.3', role: 'serf', cancelled: true }
    }),
    [ActionType.ReclaimImmunitySeal]: sample<ReclaimImmunitySeal>({
        ...Base,
        type: ActionType.ReclaimImmunitySeal,
        spaceId: 'space.desert.3',
        role: 'serf'
    }),
    [ActionType.ChooseFavours]: sample<ChooseFavours>({
        ...Base,
        type: ActionType.ChooseFavours,
        favours: { ...EmptyGoods, food: 1 },
        metadata: {
            spaceId: 'space.forest.2',
            drawn: { ...EmptyGoods, food: 1, iron: 1 },
            favours: { ...EmptyGoods, food: 1 },
            beadsFlipped: 1
        }
    }),
    [ActionType.StoreSulfur]: sample<StoreSulfur>({
        ...Base,
        type: ActionType.StoreSulfur,
        toBarrel: 2,
        metadata: { gained: 3 }
    }),
    [ActionType.PlayMandate]: sample<PlayMandate>({
        ...Base,
        type: ActionType.PlayMandate,
        writId: 'writ.mandate.7',
        alternative: 'writ.mandate.7.alt.1',
        wildTiles: [{ tileId: 'tile.forest.ii', good: 'iron' }],
        metadata: { slot: 3, received: { kind: 'shillings', amount: 3 } }
    }),
    [ActionType.SpendRegionTile]: sample<SpendRegionTile>({
        ...Base,
        type: ActionType.SpendRegionTile,
        tileId: 'tile.forest.ii',
        good: 'iron'
    }),
    [ActionType.PlaceVessel]: sample<PlaceVessel>({
        ...Base,
        type: ActionType.PlaceVessel,
        vesselType: 'flying-machine',
        pawn: 1,
        metadata: { spaceId: 'space.desert.3' }
    }),
    [ActionType.Nourish]: sample<Nourish>({
        ...Base,
        type: ActionType.Nourish,
        wineFed: [2],
        unfed: [3],
        metadata: {
            foodFed: [1],
            returned: [{ n: 3, left: { spaceId: 'space.forest.2', character: 'monk' } }],
            ...NoRanks
        }
    }),
    [ActionType.CollectLandscapes]: sample<CollectLandscapes>({
        ...Base,
        type: ActionType.CollectLandscapes,
        spaceIds: ['space.forest.2'],
        metadata: {
            collections: [
                {
                    spaceId: 'space.forest.2',
                    landscape: 'archery-butt',
                    collected: {
                        kept: 2,
                        paid: 1,
                        rulerId: 'p2',
                        seatMarkers: 2,
                        rulerMarkers: 1
                    }
                }
            ],
            ...NoRanks
        }
    }),
    [ActionType.StartRound]: sample<StartRound>({
        ...System,
        type: ActionType.StartRound,
        metadata: { round: 3, drunk: [{ playerId: 'p1', n: 1 }] }
    }),
    [ActionType.RevealPouches]: sample<RevealPouches>({
        ...System,
        type: ActionType.RevealPouches,
        revealsInfo: true,
        metadata: { pouches: [{ playerId: 'p1', good: 'sulfur' }] }
    }),
    [ActionType.AdvanceTurn]: sample<AdvanceTurn>({
        ...System,
        type: ActionType.AdvanceTurn,
        metadata: { outcome: 'next-seat', turnPlayerId: 'p1' }
    }),
    [ActionType.NourishPawns]: sample<NourishPawns>({
        ...System,
        type: ActionType.NourishPawns,
        metadata: {
            fed: [
                {
                    playerId: 'p1',
                    wineFed: [2],
                    foodFed: [1],
                    returned: []
                }
            ],
            rankChanges: []
        }
    }),
    [ActionType.RollProgressDie]: sample<RollProgressDie>({
        ...System,
        type: ActionType.RollProgressDie,
        metadata: {
            faces: ['sea', 'forest'],
            removed: { region: 'forest', tileId: 'tile.forest.ii', landscape: 'orchard' },
            epochTriggered: 'track.epoch.iii'
        }
    }),
    [ActionType.BeginDawn]: sample<BeginDawn>({
        ...System,
        type: ActionType.BeginDawn,
        metadata: {
            epoch: 'track.epoch.iii',
            sheet: [
                {
                    playerId: 'p1',
                    ranks: [{ guild: 'monk', rank: 'master', vp: 3 }],
                    landscapes: { empty: 1, filled: 1, vp: 2 },
                    activeRegions: { regions: ['forest'], vp: 1 },
                    disloyaltyVp: -1,
                    total: 5
                }
            ],
            fills: [{ spaceId: 'space.forest.2', landscape: 'orchard', added: 1 }]
        }
    }),
    [ActionType.ReplenishMap]: sample<ReplenishMap>({
        ...System,
        type: ActionType.ReplenishMap,
        revealsInfo: true,
        metadata: { goods: [{ spaceId: 'space.forest.2', good: 'wood' }] }
    }),
    [ActionType.ReplenishGuilds]: sample<ReplenishGuilds>({
        ...System,
        type: ActionType.ReplenishGuilds,
        revealsInfo: true,
        metadata: {
            market: ['guild.merchant.space.iron-2'],
            carts: [],
            vessels: ['ship'],
            knightRows: [],
            scrolls: ['guild.noble.scroll.r1c1'],
            rosary: ['seal.1'],
            chickens: [],
            barn: ['wood']
        }
    }),
    [ActionType.EndRound]: sample<EndRound>({
        ...System,
        type: ActionType.EndRound,
        metadata: {
            startingPlayerId: 'p2',
            pouchesPaid: [{ playerId: 'p1', good: 'sulfur' }],
            sobered: []
        }
    }),
    [ActionType.ScoreGame]: sample<ScoreGame>({
        ...System,
        type: ActionType.ScoreGame,
        revealsInfo: true,
        metadata: {
            sheet: [
                {
                    playerId: 'p1',
                    voyage: { space: 'track.voyage.2', vp: 5 },
                    largeEmpire: {
                        outposts: 1,
                        farms: 1,
                        towns: 1,
                        feudums: 1,
                        sets: 1,
                        vp: 6
                    },
                    shillings: { held: 9, vp: 3 },
                    charters: [{ writId: 'writ.charter.sulfur-barrel', vp: 5 }],
                    total: 19,
                    score: 60
                }
            ],
            winners: ['p1']
        }
    })
}
