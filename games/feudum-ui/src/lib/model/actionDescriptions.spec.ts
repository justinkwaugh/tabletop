import { flushSync } from 'svelte'
import {
    ActionSource,
    assert,
    assertExists,
    type GameAction,
    type Visibility
} from '@tabletop/common'
import {
    ActionType,
    cardTurnSeat,
    type RowFill,
    DiscardAnyTime,
    MachineState,
    regionOf,
    RoyalWrits,
    type ActionCardKind,
    type AnswerAttack,
    type AnswerStarve,
    type BeginDawn,
    type CollectLandscapes,
    type CommitAttack,
    type Explore,
    fillLandscape,
    isAnswerAttack,
    isScoreGame,
    type HydratedFeudumGameState,
    type SpaceId,
    type TileId,
    type FinaliseHand,
    type GuildAction,
    type Improve,
    type KeepWrits,
    type Move,
    type Nourish,
    type NourishPawns,
    type PlaceDisc,
    type PlayMandate,
    type RevealPouches,
    type RollProgressDie,
    type StarveThePeople,
    type Tax,
    type TendLandscape,
    type WritId
} from '@tabletop/feudum'
import {
    giveMonster,
    giveSeal,
    holdWrit,
    landscapeOn,
    perspectivesOf,
    processedOf,
    realGames,
    recordFor,
    ruleFarm,
    serfOn,
    setBarn,
    setBeads,
    setCarts,
    setJourneyman,
    setMarket,
    setMaster,
    setPawns,
    setShillings,
    setVesselsForSale,
    Spectator,
    StandingSpace,
    writsNamedIn
} from '@tabletop/feudum/testing'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { AnimationContext } from '@tabletop/frontend-components'
import { describeAction, type ActionLineView } from '$lib/model/actionDescription.js'
import { spaceLabel } from '$lib/model/cardFlows.js'
import { linesOf } from '$lib/testing/actionPanelView.js'
import {
    ActionSamples,
    Base,
    EmptyGoods,
    MerchantRanks,
    NoRanks,
    Outcome,
    sample,
    System
} from '$lib/testing/actionSamples.js'
import { askedToDefend, askedToStarve, type AskTable } from '$lib/testing/askTable.js'
import { atNourishing, holdFood, seatedAtCards } from '$lib/testing/followUpTable.js'
import { guildTable } from '$lib/testing/guildTable.js'
import { playOutRound } from '$lib/testing/roundEndTable.js'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'
import { atPlayingCards, emptySpace, giveGood, returnGoods } from '$lib/testing/turnTable.js'
import { answerOnBoard } from '$lib/testing/sessionSteps.js'
import { isHistoryGroup } from '$lib/utils/actionAggregator.js'

const Names: Readonly<Record<string, string>> = { p1: 'Ana', p2: 'Ben', p3: 'Cy' }

function viewOf(viewerId: string | undefined, hostView = false): ActionLineView {
    return { viewerId, hostView, nameOf: (id) => Names[id] ?? id, dummyName: String }
}

function line(action: GameAction, viewerId: string | undefined, hostView = false): string {
    return describeAction(action, viewOf(viewerId, hostView)) ?? 'no line'
}

const Lines: Readonly<
    Record<
        ActionType,
        { readonly action: GameAction; readonly actor: string; readonly other: string }
    >
> = {
    [ActionType.ChooseStartingGoods]: {
        action: ActionSamples[ActionType.ChooseStartingGoods],
        actor: 'You chose 2 wood, 1 sulfur · sulfur to the barrel',
        other: 'Ana chose 2 wood, 1 sulfur · sulfur to the barrel'
    },
    [ActionType.PlaceStartingPawn]: {
        action: ActionSamples[ActionType.PlaceStartingPawn],
        actor: 'You placed a merchant at desert · You became Merchant journeyman',
        other: 'Ana placed a merchant at desert · Ana became Merchant journeyman'
    },
    [ActionType.FinaliseHand]: {
        action: ActionSamples[ActionType.FinaliseHand],
        actor: 'You finalised · pouch sulfur · Move, Tax',
        other: 'Ana finalised'
    },
    [ActionType.ForfeitCard]: {
        action: ActionSamples[ActionType.ForfeitCard],
        actor: 'You forfeited Conquer · second card declared',
        other: 'Ana forfeited Conquer · second card declared'
    },
    [ActionType.PlayDefend]: {
        action: ActionSamples[ActionType.PlayDefend],
        actor: 'You played Defend · +2 vp',
        other: 'Ana played Defend · +2 vp'
    },
    [ActionType.PlaceDisc]: {
        action: ActionSamples[ActionType.PlaceDisc],
        actor: 'You placed a reeve on the Monk guild · +2 vp',
        other: 'Ana placed a reeve on the Monk guild · +2 vp'
    },
    [ActionType.Move]: {
        action: ActionSamples[ActionType.Move],
        actor: 'You moved monk forest → island by ferry (2s) → island by road · pilfered iron from the farm at island',
        other: 'Ana moved monk forest → island by ferry (2s) → island by road · pilfered iron from the farm at island'
    },
    [ActionType.Migrate]: {
        action: ActionSamples[ActionType.Migrate],
        actor: 'You migrated the monk off forest and a knight onto desert · ship left at forest · sulfur to the haversack · Distant Kin',
        other: 'Ana migrated the monk off forest and a knight onto desert · ship left at forest · sulfur to the haversack · Distant Kin'
    },
    [ActionType.Influence]: {
        action: ActionSamples[ActionType.Influence],
        actor: 'You placed 2 markers: ruler of forest, serf of desert (displacing Ben) · Money is Influence at desert',
        other: 'Ana placed 2 markers: ruler of forest, serf of desert (displacing Ben) · Money is Influence at desert'
    },
    [ActionType.Tax]: {
        action: ActionSamples[ActionType.Tax],
        actor: 'You taxed 5s · Reinforcements marker from the Knight row · You became Merchant master; Ben dropped to journeyman',
        other: 'Ana taxed 5s · Reinforcements marker from the Knight row · Ana became Merchant master; Ben dropped to journeyman'
    },
    [ActionType.GuildAction]: {
        action: ActionSamples[ActionType.GuildAction],
        actor: 'You used Merchant pull: filled iron 2 on the market · 1 row, 2 columns · 2 completions · +3 vp · paid Ben 1s, charity 1s, general supply 1s · reeve +1 vp · drew 2 writs, to keep 1: Mandate 1, Mandate 2',
        other: 'Ana used Merchant pull: filled iron 2 on the market · 1 row, 2 columns · 2 completions · +3 vp · paid Ben 1s, charity 1s, general supply 1s · reeve +1 vp · drew 2 writs, to keep 1'
    },
    [ActionType.Feast]: {
        action: ActionSamples[ActionType.Feast],
        actor: 'You feasted with Ben at desert, using Monk pull: flipped a seal to bead +2 · rosary now 9 · +1 vp · feast +2 vp',
        other: 'Ana feasted with Ben at desert, using Monk pull: flipped a seal to bead +2 · rosary now 9 · +1 vp · feast +2 vp'
    },
    [ActionType.Explore]: {
        action: ActionSamples[ActionType.Explore],
        actor: 'You drew 3 writs, to keep 1: Mandate 1, Mandate 2, Mandate 3',
        other: 'Ana drew 3 writs, to keep 1'
    },
    [ActionType.KeepWrits]: {
        action: ActionSamples[ActionType.KeepWrits],
        actor: 'You drew 3, kept 1: Mandate 1; 2 under the deck: Mandate 2, Mandate 3',
        other: 'Ana drew 3, kept 1, 2 under the deck'
    },
    [ActionType.DiscardWrit]: {
        action: ActionSamples[ActionType.DiscardWrit],
        actor: 'You discarded Mandate 7 under the deck',
        other: 'Ana discarded a writ under the deck'
    },
    [ActionType.Improve]: {
        action: ActionSamples[ActionType.Improve],
        actor: 'You improved forest from outpost to farm · disc outpost/farm · took Forest II (sulfur mine) · +3 vp',
        other: 'Ana improved forest from outpost to farm · disc outpost/farm · took Forest II (sulfur mine) · +3 vp'
    },
    [ActionType.TendLandscape]: {
        action: ActionSamples[ActionType.TendLandscape],
        actor: 'You tended the sulfur mine at forest · filled 2 · +1 vp · collected: kept 2, paid Ben 1',
        other: 'Ana tended the sulfur mine at forest · filled 2 · +1 vp · collected: kept 2, paid Ben 1'
    },
    [ActionType.Harvest]: {
        action: ActionSamples[ActionType.Harvest],
        actor: 'You harvested forest · drew 1 iron, 2 wood · +1 vp · favours 1 wood · 1 bead flipped',
        other: 'Ana harvested forest · drew 1 iron, 2 wood · +1 vp · favours 1 wood · 1 bead flipped'
    },
    [ActionType.Conquer]: {
        action: ActionSamples[ActionType.Conquer],
        actor: "You attacked Ben's knight at desert and asked Ben to answer",
        other: "Ana attacked Ben's knight at desert and asked Ben to answer"
    },
    [ActionType.AnswerAttack]: {
        action: ActionSamples[ActionType.AnswerAttack],
        actor: 'Ben flipped Defend · +2 vp',
        other: 'Ben flipped Defend · +2 vp'
    },
    [ActionType.CommitAttack]: {
        action: ActionSamples[ActionType.CommitAttack],
        actor: "You added 2 saltpeter and Mandate 1 (+2 attack) · attack 6, defence 3: the attack won · +3 vp · Ben's knight went home · Ben left the Knight guild",
        other: "Ana added 2 saltpeter and Mandate 1 (+2 attack) · attack 6, defence 3: the attack won · +3 vp · Ben's knight went home · Ben left the Knight guild"
    },
    [ActionType.StarveThePeople]: {
        action: ActionSamples[ActionType.StarveThePeople],
        actor: "You starved Ben's serf at desert · 2 chicken beads returned",
        other: "Ana starved Ben's serf at desert · 2 chicken beads returned"
    },
    [ActionType.AnswerStarve]: {
        action: ActionSamples[ActionType.AnswerStarve],
        actor: 'Ben played Royal Immunity at desert',
        other: 'Ben played Royal Immunity at desert'
    },
    [ActionType.ReclaimImmunitySeal]: {
        action: ActionSamples[ActionType.ReclaimImmunitySeal],
        actor: 'You took back the Royal Immunity seal from the serf at desert',
        other: 'Ana took back the Royal Immunity seal from the serf at desert'
    },
    [ActionType.ChooseFavours]: {
        action: ActionSamples[ActionType.ChooseFavours],
        actor: 'You took favours 1 food · 1 bead flipped',
        other: 'Ana took favours 1 food · 1 bead flipped'
    },
    [ActionType.StoreSulfur]: {
        action: ActionSamples[ActionType.StoreSulfur],
        actor: 'You put 2 sulfur into the barrel',
        other: 'Ana put 2 sulfur into the barrel'
    },
    [ActionType.PlayMandate]: {
        action: ActionSamples[ActionType.PlayMandate],
        actor: 'You played Mandate 7 for 3s · used Forest II for iron',
        other: 'Ana played Mandate 7 for 3s · used Forest II for iron'
    },
    [ActionType.SpendRegionTile]: {
        action: ActionSamples[ActionType.SpendRegionTile],
        actor: 'You used Forest II for iron',
        other: 'Ana used Forest II for iron'
    },
    [ActionType.PlaceVessel]: {
        action: ActionSamples[ActionType.PlaceVessel],
        actor: 'You placed a flying machine at desert',
        other: 'Ana placed a flying machine at desert'
    },
    [ActionType.Nourish]: {
        action: ActionSamples[ActionType.Nourish],
        actor: 'You fed 1 food, 1 wine · unfed: the monk from forest returned',
        other: 'Ana fed 1 food, 1 wine · unfed: the monk from forest returned'
    },
    [ActionType.CollectLandscapes]: {
        action: ActionSamples[ActionType.CollectLandscapes],
        actor: 'You collected the archery butt at forest: kept 2, paid Ben 1, markers 2 and 1',
        other: 'Ana collected the archery butt at forest: kept 2, paid Ben 1, markers 2 and 1'
    },
    [ActionType.StartRound]: {
        action: ActionSamples[ActionType.StartRound],
        actor: 'Round 3 began · 1 pawn drunk',
        other: 'Round 3 began · 1 pawn drunk'
    },
    [ActionType.RevealPouches]: {
        action: ActionSamples[ActionType.RevealPouches],
        actor: 'All finalised · pouch goods revealed: You sulfur 2 in a row',
        other: 'All finalised · pouch goods revealed: Ana sulfur 2 in a row'
    },
    [ActionType.AdvanceTurn]: {
        action: ActionSamples[ActionType.AdvanceTurn],
        actor: 'The turn passed to you',
        other: 'The turn passed to Ana'
    },
    [ActionType.NourishPawns]: {
        action: ActionSamples[ActionType.NourishPawns],
        actor: 'Pawns ate: You 1 food, 1 wine',
        other: 'Pawns ate: Ana 1 food, 1 wine'
    },
    [ActionType.RollProgressDie]: {
        action: ActionSamples[ActionType.RollProgressDie],
        actor: 'The progress die rolled Sea, Forest · Forest II removed · Epoch III dawned',
        other: 'The progress die rolled Sea, Forest · Forest II removed · Epoch III dawned'
    },
    [ActionType.BeginDawn]: {
        action: ActionSamples[ActionType.BeginDawn],
        actor: 'Dawn of epoch III: You +5 vp (ranks 3, landscapes 2, regions 1, disloyalty -1) · forest: orchard +1',
        other: 'Dawn of epoch III: Ana +5 vp (ranks 3, landscapes 2, regions 1, disloyalty -1) · forest: orchard +1'
    },
    [ActionType.ReplenishMap]: {
        action: ActionSamples[ActionType.ReplenishMap],
        actor: 'New goods: wood at forest',
        other: 'New goods: wood at forest'
    },
    [ActionType.ReplenishGuilds]: {
        action: ActionSamples[ActionType.ReplenishGuilds],
        actor: 'The guilds refilled: 1 market good, 1 vessel, 1 seal, 1 barn good · beads flipped: bead +2',
        other: 'The guilds refilled: 1 market good, 1 vessel, 1 seal, 1 barn good · beads flipped: bead +2'
    },
    [ActionType.EndRound]: {
        action: ActionSamples[ActionType.EndRound],
        actor: 'The round ended · pouches paid: You sulfur · start player passed to Ben',
        other: 'The round ended · pouches paid: Ana sulfur · start player passed to Ben'
    },
    [ActionType.ScoreGame]: {
        action: ActionSamples[ActionType.ScoreGame],
        actor: 'Final scores: You +19 (voyage 5, empire 6, shillings 3, End game with 2 or 3 sulfur in barrel: 5/7 vp +5) → 60 · won by You',
        other: 'Final scores: Ana +19 (voyage 5, empire 6, shillings 3, End game with 2 or 3 sulfur in barrel: 5/7 vp +5) → 60 · won by Ana'
    }
}

/** Stated from the printed writ and not from the UI's own label. */
function writWords(writId: string): string {
    const writ = RoyalWrits.find(({ id }) => id === writId)
    if (!writ) {
        throw new Error(`No writ ${writId}`)
    }
    return 'number' in writ ? `Mandate ${writ.number}` : writ.text
}

const clock = () => new AnimationContext().actionTimeline.parent

beforeAll(() => {
    clock()?.timeScale(40)
})

afterAll(() => {
    clock()?.timeScale(1)
})

describe('R-X.1 Every action type has its line (contract: Game log and history)', () => {
    it('R-4.10.2 sulfur kept in the supply is counted in its line', () => {
        const kept = { ...ActionSamples[ActionType.StoreSulfur], toBarrel: 0 }
        expect(describeAction(kept, viewOf('p1'))).toBe('You kept 3 sulfur in the supply')
    })

    it('The logic package lists 41 types, and each has a line', () => {
        const types = Object.values(ActionType)

        expect(types).toHaveLength(41)
        for (const type of types) {
            expect(Lines[type], type).toBeDefined()
            expect(Lines[type].action.type, type).toBe(type)
            expect(describeAction(Lines[type].action, viewOf(undefined)), type).toBeDefined()
        }
    })

    it.each(Object.values(ActionType))(
        '%s reads as the contract lists it, for its actor',
        (type) => {
            const { action, actor } = Lines[type]
            const viewer = action.playerId ?? 'p1'
            expect(line(action, viewer)).toBe(
                action.type === ActionType.AnswerAttack || action.type === ActionType.AnswerStarve
                    ? actor.replace(/^Ben/, 'You')
                    : actor
            )
        }
    )

    it.each(Object.values(ActionType))(
        '%s reads as the contract lists it, for another seat',
        (type) => {
            expect(line(Lines[type].action, 'p3')).toBe(Lines[type].other)
        }
    )

    it.each(Object.values(ActionType))('%s reads for a spectator as for another seat', (type) => {
        expect(line(Lines[type].action, undefined)).toBe(Lines[type].other)
    })

    it('A space is its region alone, for the board prints no number; an accessible name says which', () => {
        const numbered = /\b(?:sea|island|forest|desert|badlands|mountain) \d/i
        const placed = /\bthe \w+ (?:sea|island|forest|desert|badlands|mountain) from the left/
        const names = Object.values(ActionType).map((type) => {
            const { action } = Lines[type]
            const read = line(action, 'p3')
            expect(read, type).not.toMatch(numbered)
            expect(read, type).not.toMatch(placed)
            const spoken = describeAction(action, { ...viewOf('p3'), placeName: spaceLabel }) ?? ''
            expect(spoken, type).not.toMatch(numbered)
            return spoken
        })
        expect(names.filter((name) => placed.test(name)).length).toBeGreaterThan(12)
        expect(names).toContain('Ana used Forest II for iron')
        expect(names).toContain('New goods: wood at the second forest from the left')
        expect(names.find((name) => name.includes(' by ferry'))).toContain(
            'monk the second forest from the left → the third island from the left by ferry (2s) → the fourth island from the left by road'
        )
    })

    it('An unknown type has no line, so the shared fallback can take it', () => {
        expect(describeAction({ ...Base, type: 'callGame' }, viewOf('p1'))).toBeUndefined()
    })
})

describe("The contract's own wording", () => {
    it('R-4.6.6, R-4.6-H8 a krud barrel that adds no marker leaves no empty "barrels:" clause', () => {
        const invent = (barrels: RowFill[][]) =>
            sample<GuildAction>({
                ...Base,
                type: ActionType.GuildAction,
                guildId: 'alchemist',
                fn: 'push',
                params: { inventions: ['krud-barrel'] },
                metadata: {
                    ...Outcome,
                    details: {
                        kind: 'alchemist-push',
                        goodsUsed: { ...EmptyGoods, saltpeter: 2, sulfur: 1 },
                        barrels
                    },
                    completions: 0,
                    points: 4
                }
            })
        const empty = line(invent([[]]), 'p2')
        expect(empty).toContain('invented krud barrel')
        expect(empty).not.toContain('barrels:')
        expect(
            line(invent([[{ rowId: 'knight-row-1', owner: { playerId: 'p2' }, added: 1 }]]), 'p2')
        ).toContain('invented krud barrel · barrels: your row +1')
    })

    it('R-3.1-H1 Ana finalised, her pouch good untold until every hand is final', () => {
        expect(line(Lines[ActionType.FinaliseHand].action, 'p3')).toBe('Ana finalised')
        expect(line(Lines[ActionType.RevealPouches].action, 'p3')).toBe(
            'All finalised · pouch goods revealed: Ana sulfur 2 in a row'
        )
    })

    it('R-3.1-H1 one reveal line names every pouch good, then the seats without one', () => {
        const reveal = sample<RevealPouches>({
            ...System,
            type: ActionType.RevealPouches,
            revealsInfo: true,
            metadata: {
                pouches: [
                    { playerId: 'p1', good: 'sulfur' },
                    { playerId: 'p3', good: 'saltpeter' }
                ]
            }
        })
        const seats = ['p1', 'p2', 'p3']
        const view = (viewerId: string | undefined) => ({ ...viewOf(viewerId), seats })
        expect(describeAction(reveal, view(undefined))).toBe(
            'All finalised · pouch goods revealed: Ana sulfur 2 in a row, Cy saltpeter +1 card · Ben: none'
        )
        expect(describeAction(reveal, view('p2'))).toBe(
            'All finalised · pouch goods revealed: Ana sulfur 2 in a row, Cy saltpeter +1 card · You: none'
        )
        const all = sample<RevealPouches>({
            ...System,
            type: ActionType.RevealPouches,
            revealsInfo: true,
            metadata: { pouches: [{ playerId: 'p2', good: 'saltpeter' }] }
        })
        expect(describeAction(all, { ...viewOf('p1'), seats: ['p1', 'p2'] })).toBe(
            'All finalised · pouch goods revealed: Ben saltpeter +1 card · You: none'
        )
        expect(describeAction(all, { ...viewOf('p1'), seats: ['p2'] })).toBe(
            'All finalised · pouch goods revealed: Ben saltpeter +1 card'
        )
    })

    it('R-3.1-H1 A reveal with no pouch good says all finalised, and nothing more', () => {
        const none = sample<RevealPouches>({
            ...System,
            type: ActionType.RevealPouches,
            revealsInfo: true,
            metadata: { pouches: [] }
        })
        expect(line(none, 'p3')).toBe('All finalised')
        expect(describeAction(none, { ...viewOf('p3'), seats: ['p1', 'p2', 'p3'] })).toBe(
            'All finalised'
        )
    })

    it('R-4.4.1 drew 3, kept 1, 2 under the deck', () => {
        expect(line(Lines[ActionType.KeepWrits].action, 'p2')).toBe(
            'Ana drew 3, kept 1, 2 under the deck'
        )
    })

    it('R-4.2.3 A path with its ways, each space as its region', () => {
        expect(line(Lines[ActionType.Move].action, 'p2')).toContain(
            'monk forest → island by ferry (2s) → island by road'
        )
    })

    it('R-4.3.1, R-4.3.2 An Improve that took no tile says why: the top not yet legal, or the stack empty', () => {
        const improve = Lines[ActionType.Improve].action as Improve
        const untaken = (noTile: 'empty' | 'prohibited') =>
            line(
                {
                    ...improve,
                    metadata: { ...improve.metadata, tile: undefined, noTile }
                } as GameAction,
                'p2'
            )
        expect(untaken('prohibited')).toBe(
            'Ana improved forest from outpost to farm · disc outpost/farm · Forest tile not yet legal, none taken'
        )
        expect(untaken('empty')).toBe(
            'Ana improved forest from outpost to farm · disc outpost/farm · no tile left'
        )
    })

    it('R-4.5.4 Ana became Merchant master; Ben dropped to journeyman', () => {
        expect(line(Lines[ActionType.Tax].action, 'p3')).toContain(
            'Ana became Merchant master; Ben dropped to journeyman'
        )
    })

    it('R-3.14.1 Ben flipped Defend, or Ben let it stand', () => {
        const answer = (flipDefend: boolean) =>
            sample<AnswerAttack>({
                ...Base,
                playerId: 'p2',
                type: ActionType.AnswerAttack,
                revealsInfo: true,
                flipDefend,
                metadata: { vp: flipDefend ? 2 : 0 }
            })
        expect(line(answer(true), 'p1')).toBe('Ben flipped Defend · +2 vp')
        expect(line(answer(false), 'p1')).toBe('Ben let it stand')
    })

    it('R-4.12.1, R-4.9.2 a dawn row that nets a loss reads "-6 vp", never "+-6 vp"', () => {
        const dawn = sample<BeginDawn>({
            ...System,
            type: ActionType.BeginDawn,
            metadata: {
                epoch: 'track.epoch.iv',
                sheet: [
                    {
                        playerId: 'p1',
                        ranks: [],
                        landscapes: { empty: 0, filled: 0, vp: 0 },
                        activeRegions: { regions: ['desert'], vp: 1 },
                        disloyaltyVp: -7,
                        total: -6
                    }
                ],
                fills: []
            }
        })
        expect(line(dawn, 'p2')).toBe(
            'Dawn of epoch IV: Ana -6 vp (ranks 0, landscapes 0, regions 1, disloyalty -7)'
        )
    })

    it('R-6.1-H1, R-4.11.2 epoch V met mid-round: the die is not rolled, and the line says epoch V dawned', () => {
        const step = sample<RollProgressDie>({
            ...System,
            type: ActionType.RollProgressDie,
            metadata: { faces: [], epochTriggered: 'track.epoch.v' }
        })
        expect(line(step, 'p2')).toBe('The progress die was not rolled · Epoch V dawned')
    })
})

const Protected: readonly {
    readonly name: string
    readonly action: GameAction
    readonly actorNames: readonly string[]
    readonly otherLine: string
}[] = [
    {
        name: 'R-3.1 FinaliseHand cards',
        action: Lines[ActionType.FinaliseHand].action,
        actorNames: ['Move', 'Tax'],
        otherLine: 'Ana finalised'
    },
    {
        name: 'R-3.10.1 Explore draw',
        action: Lines[ActionType.Explore].action,
        actorNames: ['Mandate 1', 'Mandate 2', 'Mandate 3'],
        otherLine: 'Ana drew 3 writs, to keep 1'
    },
    {
        name: 'R-4.4.1 KeepWrits kept and returned',
        action: Lines[ActionType.KeepWrits].action,
        actorNames: ['Mandate 1', 'Mandate 2', 'Mandate 3'],
        otherLine: 'Ana drew 3, kept 1, 2 under the deck'
    },
    {
        name: 'R-3.10.2 KeepWrits Shovels & Swords draw',
        action: sample<KeepWrits>({
            ...Base,
            type: ActionType.KeepWrits,
            keep: ['writ.mandate.1'],
            shovelsAndSwords: true,
            metadata: {
                keptCount: 1,
                returnedCount: 0,
                returned: [],
                drawnCount: 2,
                keepNext: 1,
                drawnWritIds: ['writ.mandate.4', 'writ.mandate.5']
            }
        }),
        actorNames: ['Mandate 1', 'Mandate 4', 'Mandate 5'],
        otherLine:
            'Ana drew 1, kept 1, 0 under the deck · Shovels & Swords: drew 2 writs, to keep 1'
    },
    {
        name: 'R-4.4.4 DiscardWrit writ',
        action: Lines[ActionType.DiscardWrit].action,
        actorNames: ['Mandate 7'],
        otherLine: 'Ana discarded a writ under the deck'
    },
    {
        name: 'R-4.6.4 Threshold draw on a Guild card',
        action: Lines[ActionType.GuildAction].action,
        actorNames: ['Mandate 1', 'Mandate 2'],
        otherLine: Lines[ActionType.GuildAction].other
    },
    {
        name: 'R-3.7.5 A voyage draw',
        action: sample<PlaceDisc>({
            ...Base,
            type: ActionType.PlaceDisc,
            place: true,
            metadata: {
                disc: 'voyage',
                space: 'track.voyage.7',
                drawnCount: 2,
                drawnWritIds: ['writ.mandate.7', 'writ.mandate.8']
            }
        }),
        actorNames: ['Mandate 7', 'Mandate 8'],
        otherLine: 'Ana took voyage space 7 · drew 2 writs'
    }
]

describe('R-X.2, R-4.4.1, R-4.4.3 A line reads the Action as this seat received it', () => {
    const table = realGames()[0]

    it.each(Protected)('$name: named to the actor, as a real projection gives it', (entry) => {
        const own = recordFor(entry.action, { kind: 'player', playerId: 'p1' }, table)
        const said = line(own, 'p1')
        for (const name of entry.actorNames) {
            expect(said).toContain(name)
        }
    })

    it.each(Protected)(
        '$name: named to no other seat or spectator, from a real projection',
        (entry) => {
            for (const perspective of [
                { kind: 'player', playerId: 'p3' },
                Spectator
            ] satisfies Visibility.Perspective[]) {
                const record = recordFor(entry.action, perspective, table)
                const viewer = perspective.kind === 'player' ? perspective.playerId : undefined
                expect(line(record, viewer)).toBe(entry.otherLine)
            }
        }
    )

    it.each(Protected)('$name: a Local game holds the field and still shows the back', (entry) => {
        expect(line(entry.action, 'p3')).toBe(entry.otherLine)
        expect(line(entry.action, undefined)).toBe(entry.otherLine)
    })

    it.each(Protected)('$name: S57 Host View names it', (entry) => {
        const said = line(entry.action, 'p3', true)
        for (const name of entry.actorNames) {
            expect(said).toContain(name)
        }
    })

    it('R-4.4.1 No hidden choice changes the line or its length for another seat', () => {
        const explore = (drawnWritIds: KeepWrits['keep'], other: string) =>
            line(
                sample<Explore>({
                    ...Base,
                    type: ActionType.Explore,
                    revealsInfo: true,
                    metadata: { drawnCount: 3, keep: 1, drawnWritIds }
                }),
                other
            )
        const hand = (cards: FinaliseHand['cards']) =>
            line(
                sample<FinaliseHand>({
                    ...Base,
                    type: ActionType.FinaliseHand,
                    revealsInfo: true,
                    cards
                }),
                'p2'
            )

        expect(explore(['writ.mandate.1', 'writ.mandate.2', 'writ.mandate.3'], 'p2')).toBe(
            explore(['writ.charter.sulfur-barrel', 'writ.mandate.7', 'writ.mandate.8'], 'p2')
        )
        expect(hand(['move', 'tax', 'conquer'])).toBe(hand(['defend']))
    })

    it('R-3.1-H1 A pouch good is its owner`s alone until the reveal, which tells every one', () => {
        const hand = (pouchGood?: FinaliseHand['pouchGood']) =>
            sample<FinaliseHand>({
                ...Base,
                type: ActionType.FinaliseHand,
                revealsInfo: true,
                cards: ['move'],
                ...(pouchGood ? { pouchGood } : {})
            })
        for (const perspective of [
            { kind: 'player', playerId: 'p2' },
            Spectator
        ] satisfies Visibility.Perspective[]) {
            const viewer = perspective.kind === 'player' ? perspective.playerId : undefined
            const record = recordFor(hand('saltpeter'), perspective, table)
            expect(record).not.toHaveProperty('pouchGood')
            expect(line(record, viewer)).toBe('Ana finalised')
            expect(line(recordFor(hand(), perspective, table), viewer)).toBe('Ana finalised')
        }
        expect(
            line(recordFor(hand('sulfur'), { kind: 'player', playerId: 'p1' }, table), 'p1')
        ).toBe('You finalised · pouch sulfur · Move')
    })

    it('R-3.10.1, R-4.4-H2 An Explore of an empty deck says it drew nothing', () => {
        const explore = sample<Explore>({
            ...Base,
            type: ActionType.Explore,
            revealsInfo: true,
            metadata: { drawnCount: 0, keep: 0, drawnWritIds: [] }
        })
        expect(line(recordFor(explore, Spectator, table), undefined)).toBe(
            'Ana explored: the deck had no writ'
        )
    })

    it('R-3.12.2, R-3.12-H1 A Tax that declined Reinforcements says so', () => {
        const tax = sample<Tax>({
            ...Base,
            type: ActionType.Tax,
            collect: false,
            metadata: { shillings: 3, ...NoRanks }
        })
        expect(line(recordFor(tax, Spectator, table), undefined)).toBe(
            'Ana taxed 3s · declined Reinforcements'
        )
    })

    it('R-4.6-H2 A hidden-bead draw names the drawn bead alone, to all; R-5-H1 a concealed seal never', () => {
        const pull = sample<GuildAction>({
            ...Base,
            type: ActionType.GuildAction,
            guildId: 'farmer',
            fn: 'pull',
            params: {},
            metadata: {
                ...Outcome,
                details: {
                    kind: 'farmer-pull',
                    high: 'seal.17',
                    low: 'seal.1',
                    bead: 'seal.1',
                    chicken: 'guild.farmer.chicken.3',
                    chickenSum: 5
                }
            }
        })
        const said = 'used Farmer pull: drew bead +2 for chicken 3, now 5'
        expect(line(recordFor(pull, Spectator, table), undefined)).toBe(`Ana ${said}`)
        expect(line(recordFor(pull, { kind: 'player', playerId: 'p2' }, table), 'p2')).toBe(
            `Ana ${said}`
        )
        expect(line(recordFor(pull, { kind: 'player', playerId: 'p1' }, table), 'p1')).toBe(
            `You ${said}`
        )

        const push = sample<GuildAction>({
            ...Base,
            type: ActionType.GuildAction,
            guildId: 'knight',
            fn: 'push',
            params: { scrollSpaces: ['guild.noble.scroll.r1c1'] },
            metadata: {
                ...Outcome,
                details: {
                    kind: 'knight-push',
                    markers: [{ rowId: 'knight-row-1', owner: { playerId: 'p2' } }],
                    rows: 1,
                    columns: 0,
                    count: 'rows'
                }
            }
        })
        expect(line(push, 'p1')).not.toMatch(/bead|\+\d(?! vp)/)
    })

    it('R-4.4.3 A sealed charter is named to everyone at ScoreGame and at no line before it', () => {
        for (const viewer of ['p1', 'p2', undefined]) {
            expect(line(Lines[ActionType.ScoreGame].action, viewer)).toContain(
                'End game with 2 or 3 sulfur in barrel'
            )
        }
    })

    it('R-3.14-H1 An answer of no reads the same whichever hand let it stand', () => {
        const noAttack = sample<AnswerAttack>({
            ...Base,
            playerId: 'p2',
            type: ActionType.AnswerAttack,
            revealsInfo: true,
            flipDefend: false,
            metadata: { vp: 0 }
        })
        const noStarve = sample<AnswerStarve>({
            ...Base,
            playerId: 'p2',
            type: ActionType.AnswerStarve,
            revealsInfo: true,
            royalImmunity: false,
            metadata: { actorId: 'p1', spaceId: 'space.desert.3', role: 'serf', cancelled: false }
        })
        for (const viewer of ['p1', 'p3', undefined]) {
            expect(line(noAttack, viewer)).toBe('Ben let it stand')
            expect(line(noStarve, viewer)).toBe('Ben let it go')
        }
    })
})

describe('R-X.2 The description cannot fall back on the state', () => {
    // Walked here: the corpus takes most of a spec's time limit alone.
    const game = realGames()[0]

    it('It takes the Action and who looks, and asks that look for nothing else', () => {
        const asked = new Set<string | symbol>()
        const view = new Proxy(viewOf('p2'), {
            get(target, key, receiver) {
                asked.add(key)
                return Reflect.get(target, key, receiver)
            }
        })
        for (const type of Object.values(ActionType)) {
            describeAction(Lines[type].action, view)
        }
        expect([...asked].toSorted()).toEqual([
            'hostView',
            'nameOf',
            'placeName',
            'plainPlaces',
            'seats',
            'viewerId'
        ])
    })

    it('R-4.4.4 The same record reads the same whatever this seat holds in its state', async () => {
        const host = new FeudumHost()
        await host.playStartingGoods()
        const record = recordFor(
            Lines[ActionType.DiscardWrit].action,
            { kind: 'player', playerId: 'p2' },
            game
        )
        const seat = await host.openSeat('p2')
        const before = seat.actionLine({ ...record, playerId: 'p1' })
        host.edit((state) => {
            state.getPlayerState('p1').writCount = 3
        })
        await settled(seat)
        expect(seat.actionLine({ ...record, playerId: 'p1' })).toBe(before)
        expect(before).toBe('Player 1 discarded a writ under the deck')
        host.close()
    })
})

describe('R-4.5.4 A rank change is named on the Action that caused it', () => {
    const Named = 'Ana became Merchant master; Ben dropped to journeyman'
    const Caused: readonly { readonly name: string; readonly action: GameAction }[] = [
        {
            name: 'TendLandscape',
            action: sample<TendLandscape>({
                ...Base,
                type: ActionType.TendLandscape,
                tileId: 'tile.forest.ii',
                spaceId: 'space.forest.2',
                collect: false,
                metadata: { landscape: 'sulfur-mine', filled: 2, vp: 0, ...MerchantRanks }
            })
        },
        {
            name: 'StarveThePeople',
            action: sample<StarveThePeople>({
                ...Base,
                type: ActionType.StarveThePeople,
                spaceId: 'space.desert.3',
                targetPlayerId: 'p2',
                role: 'serf',
                metadata: { asked: false, starved: { beads: [], ...MerchantRanks } }
            })
        },
        {
            name: 'GuildAction',
            action: sample<GuildAction>({
                ...Base,
                type: ActionType.GuildAction,
                guildId: 'merchant',
                fn: 'pull',
                params: { goods: ['iron'] },
                metadata: {
                    ...Outcome,
                    ...MerchantRanks,
                    details: {
                        kind: 'merchant-pull',
                        spaces: ['guild.merchant.space.iron-2'],
                        rows: 0,
                        columns: 0
                    }
                }
            })
        },
        {
            name: 'PlayMandate',
            action: sample<PlayMandate>({
                ...Base,
                type: ActionType.PlayMandate,
                writId: 'writ.mandate.7',
                alternative: 'writ.mandate.7.alt.1',
                metadata: {
                    slot: 3,
                    received: { kind: 'shillings', amount: 3 },
                    ...MerchantRanks
                }
            })
        },
        {
            name: 'CollectLandscapes',
            action: sample<CollectLandscapes>({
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
                                paid: 0,
                                rulerId: 'p1',
                                seatMarkers: 2,
                                rulerMarkers: 0
                            }
                        }
                    ],
                    ...MerchantRanks
                }
            })
        },
        {
            name: 'Move',
            action: sample<Move>({
                ...Base,
                type: ActionType.Move,
                steps: [
                    {
                        piece: { kind: 'pawn', playerId: 'p1', n: 1 },
                        to: 'space.forest.2',
                        medium: 'road'
                    }
                ],
                pilfer: {
                    piece: { kind: 'pawn', playerId: 'p1', n: 1 },
                    from: 'landscape',
                    resource: 'targets'
                },
                metadata: {
                    steps: [
                        {
                            routeId: 'route.road.forest-1--forest-2',
                            from: 'space.forest.1',
                            character: 'farmer'
                        }
                    ],
                    pilfer: { spaceId: 'space.forest.2', marker: true },
                    ...MerchantRanks
                }
            })
        },
        {
            name: 'NourishPawns, when nourishing ends there (R-4.5-H1)',
            action: sample<NourishPawns>({
                ...System,
                type: ActionType.NourishPawns,
                metadata: {
                    fed: [{ playerId: 'p1', wineFed: [], foodFed: [], returned: [] }],
                    ...MerchantRanks
                }
            })
        },
        {
            name: 'Nourish, the one that ends nourishing (R-4.5-H1)',
            action: sample<Nourish>({
                ...Base,
                type: ActionType.Nourish,
                wineFed: [],
                unfed: [],
                metadata: { foodFed: [], returned: [], ...MerchantRanks }
            })
        }
    ]

    it.each(Caused)('$name', ({ action }) => {
        expect(line(action, 'p3')).toContain(Named)
    })
})

describe('R-4.8-H2 A feudum falls: the flip, the markers home, the serf now ruling', () => {
    const fell = sample<CommitAttack>({
        ...Base,
        type: ActionType.CommitAttack,
        saltpeter: 0,
        weapons: [],
        metadata: {
            defenderId: 'p2',
            spaceId: 'space.desert.3',
            target: { kind: 'feudum' },
            defendFlipped: false,
            attack: { pawns: 2, monsters: 0, saltpeter: 0, weapons: 0, serf: 1, total: 3 },
            defence: { pawns: 0, monsters: 0, feudum: 2, subject: 0, defend: 0, total: 2 },
            attackerWins: true,
            vp: 3,
            rankChanges: [],
            conquered: {
                kind: 'feudum',
                discId: 'disc.start.1',
                markersHome: [{ playerId: 'p2', count: 2 }],
                newRulerId: 'p1'
            },
            weaponStrengths: []
        }
    })

    it('S37 Each seat reads it', () => {
        expect(line(fell, 'p3')).toContain(
            'the feudum at desert fell to an outpost · markers home: Ben 2 · Ana became ruler of the outpost'
        )
        expect(line(fell, 'p1')).toContain('You became ruler of the outpost')
        expect(line(fell, 'p2')).toContain('markers home: you 2')
    })
})

describe('R-X.1 Another seat reads its own piece as its own', () => {
    it('"your" and "you" come from who looks', () => {
        const attacked = Lines[ActionType.Conquer].action

        expect(line(attacked, 'p2')).toBe(
            'Ana attacked your knight at desert and asked you to answer'
        )
        expect(line(attacked, 'p3')).toBe(
            "Ana attacked Ben's knight at desert and asked Ben to answer"
        )
    })
})

describe('R-X.1 "You" comes from who looks, not from the actor', () => {
    let host: FeudumHost
    afterEach(() => host.close())

    it("Each seat's own session reads its own line", async () => {
        host = new FeudumHost()
        await host.playStartingGoods()
        const chosen = host.actions.find(({ type }) => type === ActionType.ChooseStartingGoods)
        assertExists(chosen, 'A seat chose its starting goods')
        const actorId = chosen.playerId
        assertExists(actorId, 'A seat chose them')

        for (const seatId of host.order) {
            const session = await host.openSeat(seatId)
            const said = session.actionLine(chosen)
            assertExists(said, `${seatId} reads the choice`)
            if (seatId === actorId) {
                expect(said).toMatch(/^You chose /)
            } else {
                expect(said.startsWith(`${session.getPlayerName(actorId)} chose `)).toBe(true)
                expect(said).not.toMatch(/You/)
            }
        }
    })

    it('S57 A session in Host View reads the hidden name; the same seat out of it does not', async () => {
        host = new FeudumHost()
        await host.playStartingGoods()
        const [seatId, otherId] = host.order
        const session = await host.openSeat(seatId)
        const hand = sample<FinaliseHand>({
            ...Base,
            playerId: otherId,
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards: ['move', 'tax']
        })

        expect(session.actionLine(hand)).toBe(`${session.getPlayerName(otherId)} finalised`)
        vi.spyOn(session, 'isViewingHost', 'get').mockReturnValue(true)
        expect(session.actionLine(hand)).toBe(
            `${session.getPlayerName(otherId)} finalised · Move, Tax`
        )
    })

    it('A session passes its own seat: two sessions read one Action two ways', async () => {
        host = new FeudumHost()
        await host.playStartingGoods()
        const chosen = host.actions.find(({ type }) => type === ActionType.ChooseStartingGoods)
        assertExists(chosen?.playerId, 'A seat chose its starting goods')
        const other = host.order.find((id) => id !== chosen.playerId)
        assertExists(other, 'Another seat')
        const actor = await host.openSeat(chosen.playerId)
        const watcher = await host.openSeat(other)

        expect(actor.actionLine(chosen)).toMatch(/^You /)
        expect(watcher.actionLine(chosen)).not.toMatch(/^You /)
    })
})

describe('R-3.14-H1 A real answer reads the same whichever hand gave it', () => {
    const Held = ['defend', 'tax'] as const
    const NotHeld = ['tax', 'guild'] as const

    async function answered(
        build: () => Promise<AskTable>,
        answer: (asked: AskTable['asked']) => Promise<void>
    ) {
        const table = await build()
        const { asked, session, third, host } = table
        try {
            await answer(asked)
            await settled(asked)
            await settled(session)
            await settled(third)
            flushSync()
            const said = (seat: typeof asked) => {
                const last = seat.actions.findLast(({ source }) => source === ActionSource.User)
                assertExists(last, 'The seat answered')
                return seat.actionLine(last)
            }
            const rows = [asked, session, third].map(({ historyLog }) => {
                const turn = historyLog.entries.filter(isHistoryGroup).at(-1)
                assertExists(turn, 'The answer is told in an entry')
                return historyLog
                    .rowsOf(turn)
                    .lines.flatMap(({ actions }) => actions.map(({ picture }) => picture))
            })
            return { own: said(asked), attacker: said(session), third: said(third), rows }
        } finally {
            host.close()
        }
    }

    it('An attack let stand', async () => {
        const standing = (asked: AskTable['asked']) => answerOnBoard(asked, 'cross')
        const held = await answered(() => askedToDefend(Held), standing)
        const not = await answered(() => askedToDefend(NotHeld), standing)

        expect(held.own).toMatch(/^You let it stand/)
        expect(held.attacker).toMatch(/^Player \d let it stand/)
        expect(held.third).toMatch(/^Player \d let it stand/)
        expect(held.rows[2][1]).toBeDefined()
        expect(not).toEqual(held)
    })

    it('A starving let go', async () => {
        const going = (asked: AskTable['asked']) => answerOnBoard(asked, 'cross')
        const held = await answered(() => askedToStarve(Held), going)
        const not = await answered(() => askedToStarve(NotHeld), going)

        expect(held.own).toMatch(/^You let it go/)
        expect(held.attacker).toMatch(/^Player \d let it go/)
        expect(held.third).toMatch(/^Player \d let it go/)
        expect(held.rows[2][1]).toBeDefined()
        expect(not).toEqual(held)
    })
})

describe('R-4.4.3 A real sealed charter, from each seat', () => {
    const Sealed = 'writ.charter.monster-defeat'
    const Words = 'If you defeat either monster'

    it('Sealed at ScoreGame and named there to everyone, and at no line before it', async () => {
        const { host, sessions } = await playOutRound(5, (state, table) => {
            giveSeal(state, table.seat)
            holdWrit(state, table.seat, Sealed)
        })
        for (const session of sessions) {
            const scoring = session.actions.find(({ type }) => type === ActionType.ScoreGame)
            assertExists(scoring, 'The game was scored')
            expect(session.actionLine(scoring)).toContain(Words)
            for (const action of session.actions) {
                if (action.type !== ActionType.ScoreGame) {
                    expect(session.actionLine(action) ?? '', action.type).not.toContain(Words)
                }
            }
        }
        const spectator = host
            .projected(Spectator)
            .actions.find(({ type }) => type === ActionType.ScoreGame)
        assertExists(spectator, 'A spectator receives the record')
        expect(
            describeAction(spectator, {
                viewerId: undefined,
                nameOf: () => 'That seat',
                dummyName: String
            })
        ).toContain(Words)
        host.close()
    })
})

/** R-4.4-H5 Writs their holders may discard at any time. */
const AnyTimeWrits: readonly WritId[] = ['writ.mandate.5', 'writ.mandate.7']

/** R-4.4.4 Four writs: one over the limit. */
const OverLimit: readonly WritId[] = [
    'writ.mandate.5',
    'writ.mandate.2',
    'writ.mandate.4',
    'writ.mandate.7'
]

async function settledAll(...sessions: readonly FeudumGameSession[]) {
    for (const session of sessions) {
        await settled(session)
    }
    flushSync()
}

function previousLines({ actionPanel }: FeudumGameSession): readonly string[] {
    return linesOf(actionPanel, 'spoken').filter((text) => !text.startsWith('Waiting on '))
}

describe('R-X.1 The waiting view’s spoken line ends with what the previous seat just did', () => {
    const hosts: FeudumHost[] = []
    afterEach(() => {
        for (const host of hosts.splice(0)) {
            host.close()
        }
    })

    async function watching(otherCards: readonly ActionCardKind[]) {
        const table = await askedToDefend(otherCards)
        const { session, third, asked, host } = table
        hosts.push(host)
        await settled(third)
        flushSync()
        const last = third.actions.findLast(({ source }) => source === ActionSource.User)
        assertExists(last, 'The attacker has acted')
        return { session, third, asked, host, last }
    }

    it('R-3.14.1 Defend played in turn leaves no line: the card and its +1 say it, History keeps it', async () => {
        const turn = await atPlayingCards(['defend', 'tax'])
        hosts.push(turn.host)
        const actor = await turn.host.openSeat(turn.seat)
        const watcher = await turn.host.openSeat(turn.other)
        await actor.playFromHand('defend')
        await settledAll(actor, watcher)
        expect(actor.gameState.getPlayerState(turn.seat).played).toEqual([
            { kind: 'defend', use: 'regular' }
        ])
        for (const session of [actor, watcher]) {
            expect(previousLines(session)).toEqual([])
        }
    })

    it("From the same line this seat's log reads", async () => {
        const { third, asked, last } = await watching(['defend', 'tax'])
        const said = third.actionName(last, third.myPlayerId)
        assertExists(said, 'The third seat reads the attack')

        expect(said).toMatch(/^Player \d attacked /)
        expect(previousLines(third)).toEqual([said])
        expect(previousLines(asked)).toEqual([])
    })

    it('The same whichever hand the asked seat holds', async () => {
        const held = await watching(['defend', 'tax'])
        const heldLine = previousLines(held.third)
        held.host.close()
        hosts.length = 0
        const notHeld = await watching(['tax', 'guild'])

        expect(previousLines(notHeld.third)).toEqual(heldLine)
    })

    it('A System Action after it does not take its place', async () => {
        const { host, seat, other } = await atPlayingCards(['move'], { otherCards: ['move'] })
        hosts.push(host)
        const thirdId = host.order.find((id) => id !== seat && id !== other)
        assertExists(thirdId, 'A third seat')
        const third = await host.openSeat(thirdId)
        await host.send(seat, { type: ActionType.ForfeitCard, kind: 'move' })
        await settled(third)
        flushSync()

        expect(third.actions.at(-1)?.source).toBe(ActionSource.System)
        expect(previousLines(third)).toEqual([`${third.getPlayerName(seat)} forfeited Move`])
    })

    it('R-4.4-H5 a writ another seat discards at any time does not take its place', async () => {
        const table = await askedToDefend(['defend', 'tax'], (state, seat) => {
            state.turnManager.turnOrder
                .filter((playerId) => playerId !== seat)
                .forEach((playerId, at) => holdWrit(state, playerId, AnyTimeWrits[at]))
        })
        const { session, third, asked, host } = table
        hosts.push(host)
        assertExists(third.myPlayerId, 'A third seat')
        await settledAll(session, third, asked)
        const attack = previousLines(session)
        expect(attack.join()).toMatch(/^You attacked /)
        const seen = previousLines(third)

        const writId = third.gameState.getPlayerState(third.myPlayerId).writs?.[0]
        assertExists(writId, 'The third seat holds a writ')
        await host.send(third.myPlayerId, {
            type: ActionType.DiscardWrit,
            writId,
            ...DiscardAnyTime
        })
        await settledAll(session, third, asked)

        expect(session.actions.at(-1)).toMatchObject({ type: ActionType.DiscardWrit })
        expect(session.gameState.machineState).toBe(MachineState.AwaitingDefence)
        expect(previousLines(session)).toEqual(attack)
        expect(previousLines(third)).toEqual(seen)
    })

    it('R-4.4-H9 the turn player discarding down to the writ limit is what it just did', async () => {
        const table = await seatedAtCards(['tax', 'move'], (state, { seat }) => {
            for (const writId of OverLimit) {
                holdWrit(state, seat, writId)
            }
        })
        const { session, seat, host } = table
        hosts.push(host)
        session.pressTurnCard('tax')
        flushSync()
        await session.forfeitTurnCard()
        await settled(session)
        expect(session.gameState.machineState).toBe(MachineState.DiscardingWrits)

        await host.send(seat, {
            type: ActionType.DiscardWrit,
            writId: OverLimit[0],
            ...DiscardAnyTime
        })
        await settled(session)
        const watcherId = host.order.find(
            (id) => id !== seat && !session.gameState.activePlayerIds.includes(id)
        )
        assertExists(watcherId, 'A seat neither discarding nor asked')
        const watcher = await host.openSeat(watcherId)
        await settled(watcher)
        flushSync()

        expect(cardTurnSeat(watcher.gameState)).not.toBe(seat)
        expect(previousLines(watcher)).toEqual([
            `${watcher.getPlayerName(seat)} discarded a writ under the deck`
        ])
    })

    it('Not while reading the log in History View', async () => {
        const { third } = await watching(['defend', 'tax'])
        await third.history.goToPreviousAction()
        flushSync()

        expect(third.isViewingHistory).toBe(true)
        expect(third.previousSeatLine).toBeUndefined()
    })
})

const RawId = /\b(?:space|writ|guild|card|tile|disc|seal|route)\.[a-z]/
const Unfilled = /undefined|\[object|NaN/

describe('R-X.2 Whole games at 2 to 5 seats, every Action from every perspective', () => {
    const walks = realGames()
    const types = new Set<string>()
    const protectedTypes = new Set<string>()

    it.each(walks.map((walk) => ({ walk, seats: walk.game.players.length })))(
        '$seats seats',
        ({ walk }) => {
            const nameOf = (id: string) =>
                walk.game.players.find((player) => player.id === id)?.name ?? id
            for (const action of processedOf(walk)) {
                types.add(action.type)
                const open = new Set(writsNamedIn(recordFor(action, Spectator, walk)))
                const known = action.playerId
                    ? recordFor(action, { kind: 'player', playerId: action.playerId }, walk)
                    : action
                const hidden = writsNamedIn(known).filter((id) => !open.has(id))
                if (hidden.length > 0) {
                    protectedTypes.add(action.type)
                }
                for (const perspective of perspectivesOf(walk)) {
                    const record = recordFor(action, perspective, walk)
                    const viewerId =
                        perspective.kind === 'player' ? perspective.playerId : undefined
                    const said = describeAction(record, { viewerId, nameOf, dummyName: String })
                    expect(said, action.type).toBeDefined()
                    expect(said, action.type).not.toMatch(RawId)
                    expect(said, action.type).not.toMatch(Unfilled)
                    for (const writId of hidden) {
                        if (viewerId === action.playerId) {
                            expect(said, action.type).toContain(writWords(writId))
                        } else {
                            expect(said, action.type).not.toContain(writWords(writId))
                        }
                    }
                }
            }
        }
    )

    it('They carry the protected writ fields this spec means to prove', () => {
        expect([...protectedTypes]).toEqual(
            expect.arrayContaining([
                ActionType.Explore,
                ActionType.KeepWrits,
                ActionType.GuildAction,
                ActionType.PlaceDisc
            ])
        )
    })

    it('They fire every type but three, stated above', () => {
        const unseen = Object.values(ActionType).filter((type) => !types.has(type))

        expect(unseen.toSorted()).toEqual([
            ActionType.PlaceVessel,
            ActionType.ReclaimImmunitySeal,
            ActionType.SpendRegionTile
        ])
    })

    it('R-4.5.4 Rank changes are named on the Action that caused them', () => {
        let named = 0
        for (const walk of walks) {
            const nameOf = (id: string) =>
                walk.game.players.find((player) => player.id === id)?.name ?? id
            for (const action of processedOf(walk)) {
                const changes = rankChangesIn('metadata' in action ? action.metadata : undefined)
                if (changes.length === 0) {
                    continue
                }
                const said = describeAction(action, {
                    viewerId: undefined,
                    nameOf,
                    dummyName: String
                })
                assertExists(said, `${action.type} is described`)
                for (const change of changes) {
                    expect(said, action.type).toContain(nameOf(change))
                    named += 1
                }
                expect(said, action.type).toMatch(/ became | dropped to | left the /)
            }
        }
        expect(named).toBeGreaterThan(0)
    })
})

function playedLast(host: FeudumHost, type: ActionType): GameAction {
    const action = host.actions.findLast((played) => played.type === type)
    assertExists(action, `${type} was played`)
    return action
}

function emptyBarrel(state: HydratedFeudumGameState, playerId: string): void {
    const seat = state.getPlayerState(playerId)
    state.supply.haversack.sulfur += seat.barrel
    seat.barrel = 0
}

function holdSulfurMine(state: HydratedFeudumGameState, playerId: string): TileId {
    const spare = emptySpace(state, 'outpost')
    landscapeOn(state, spare, 'sulfur-mine', 0)
    const tileId = state.spaces[spare].landscape?.tileId
    assertExists(tileId, 'R-1.4 A sulfur mine was taken from its stack')
    delete state.spaces[spare].landscape
    state.getPlayerState(playerId).regionTiles.push(tileId)
    return tileId
}

function seatOf(host: FeudumHost, playerId: string) {
    const seat = host.state.players.find((player) => player.playerId === playerId)
    assertExists(seat, `${playerId} is seated`)
    return seat
}

/** R-3.14.1, R-4.8-H5 The attacker can add nothing, so the answer settles the combat. */
async function answeredOutright(
    cards: readonly ActionCardKind[],
    answer: 'chip' | 'cross',
    arrange?: (state: HydratedFeudumGameState, seat: string, spaceId: SpaceId) => void
) {
    const table = await askedToDefend(cards, (state, seat) => {
        const at = state
            .getPlayerState(seat)
            .pawns.find(({ character }) => character === 'knight')?.spaceId
        assertExists(at, "The attacker's knight stands at the space")
        for (const pawn of state.getPlayerState(seat).pawns.slice(0, 3)) {
            pawn.spaceId = at
            pawn.character = 'knight'
        }
        returnGoods(state, seat)
        arrange?.(state, seat, at)
    })
    const { asked, session, third, host } = table
    try {
        await answerOnBoard(asked, answer)
        await settledAll(asked, session, third)
        const answered = playedLast(host, ActionType.AnswerAttack)
        assert(isAnswerAttack(answered), 'The defender answered')
        const said = (seat: FeudumGameSession) => {
            const own = seat.actions.findLast(({ type }) => type === ActionType.AnswerAttack)
            assertExists(own, 'The seat received the answer')
            return seat.actionLine(own) ?? ''
        }
        return {
            answered,
            defender: session.getPlayerName(table.other),
            own: said(asked),
            attackers: said(session),
            third: said(third)
        }
    } finally {
        host.close()
    }
}

describe('R-X.1 A line says what happened, on real Actions', () => {
    let host: FeudumHost | undefined
    afterEach(() => {
        host?.close()
        host = undefined
    })

    it("R-4.6.3 a Farmer trade's goods past the barn go back to the haversack: no spill", async () => {
        let farmSpaceId: SpaceId = 'space.desert.1'
        const turn = await guildTable((state, { seat }) => {
            setBeads(state, { rosary: [2, 3], chickens: [] })
            farmSpaceId = ruleFarm(state, seat, emptySpace(state, 'farm'), { wood: 3, iron: 2 })
            setBarn(state, { food: 8 })
        })
        host = turn.host
        await host.send(turn.seat, {
            type: ActionType.GuildAction,
            guildId: 'farmer',
            fn: 'trade',
            params: { farmSpaceId }
        })
        const trade = playedLast(host, ActionType.GuildAction)

        expect(trade).toMatchObject({ metadata: { details: { toHaversack: { wood: 3 } } } })
        expect(line(trade, turn.seat)).toContain(' · haversack 3 wood')
        expect(line(trade, turn.seat)).not.toContain('spilt')
    })

    it("R-6.2 final scores: each seat's gain, with parts that add up to it, then its score", async () => {
        const round = await playOutRound(5)
        host = round.host
        const scoring = playedLast(host, ActionType.ScoreGame)
        assert(isScoreGame(scoring) && scoring.metadata !== undefined, 'The game was scored')
        const { sheet } = scoring.metadata
        const [scores] = line(scoring, undefined)
            .replace(/^Final scores: /, '')
            .split(' · ')
        const rows = scores.split('; ')

        expect(sheet.some(({ total }) => total > 0)).toBe(true)
        expect(rows).toHaveLength(sheet.length)
        sheet.forEach(({ playerId, total, score, charters }, index) => {
            expect(charters).toEqual([])
            const shown = /^(\S+) \+(\d+)(?: \((.+)\))? → (\d+)$/.exec(rows[index])
            assertExists(shown, rows[index])
            const parts = (shown[3] ?? '').split(', ').filter(Boolean)
            const added = parts.reduce((sum, part) => sum + Number(/(\d+)$/.exec(part)?.[1]), 0)
            expect(shown[1]).toBe(Names[playerId])
            expect(Number(shown[2])).toBe(total)
            expect(added).toBe(total)
            expect(Number(shown[4])).toBe(score)
        })
    })

    it('R-3.7 a Move with no step says it was played, with no empty path', async () => {
        const turn = await atPlayingCards(['move', 'tax', 'guild'])
        host = turn.host
        await host.send(turn.seat, { type: ActionType.Move, steps: [] })
        const move = playedLast(host, ActionType.Move)

        expect(line(move, turn.seat)).toBe('You played Move')
        expect(line(move, undefined)).toBe(`${Names[turn.seat]} played Move`)
    })

    it('R-3.7.3 a Move of Godspeed alone leads with the Godspeed', async () => {
        const turn = await atPlayingCards(['move', 'tax', 'guild'])
        host = turn.host
        host.edit((state) => {
            const [monk] = state.getPlayerState(turn.seat).pawns
            monk.spaceId = 'space.desert.3'
            monk.character = 'monk'
            state.recomputeRanks()
        })
        await host.send(turn.seat, {
            type: ActionType.Move,
            steps: [],
            godspeed: { pawn: 1, to: 'space.desert.4', medium: 'road' }
        })
        const move = playedLast(host, ActionType.Move)

        expect(line(move, turn.seat)).toBe('You used Godspeed: monk desert → desert by road')
    })

    it('R-4.8.3 an answer that settles the combat gives its points to the attacker, from each seat', async () => {
        const { answered, own, attackers, third } = await answeredOutright(
            ['tax', 'guild'],
            'cross'
        )
        const combat = answered.metadata?.combat
        assertExists(combat, 'The answer settled the combat')

        expect(combat.attackerWins).toBe(true)
        expect(answered.metadata?.vp).toBe(0)
        expect(own).toMatch(/^You let it stand · /)
        for (const text of [own, third, attackers]) {
            expect(text.split(' · ')).toContain(`+${combat.vp} vp to the attacker`)
            expect(text.split(' · ')).not.toContain(`+${combat.vp} vp`)
        }
    })

    it('R-3.14.1, R-4.8.3 a flipped Defend that still loses reads as two scorers', async () => {
        const { answered, defender, own, attackers, third } = await answeredOutright(
            ['defend', 'tax'],
            'chip',
            (state, seat, spaceId) => giveMonster(state, seat, 'behemoth', spaceId)
        )
        const combat = answered.metadata?.combat
        const defendVp = answered.metadata?.vp ?? 0
        assertExists(combat, 'The answer settled the combat')

        expect(combat.attackerWins).toBe(true)
        expect(defendVp).toBeGreaterThan(0)
        expect(own).toMatch(new RegExp(`^You flipped Defend · \\+${defendVp} vp · `))
        expect(third).toMatch(new RegExp(`^${defender} flipped Defend · \\+${defendVp} vp · `))
        expect(attackers).toMatch(new RegExp(`^${defender} flipped Defend · \\+${defendVp} vp · `))
        for (const text of [own, third, attackers]) {
            expect(text.split(' · ')).toContain(`+${combat.vp} vp to the attacker`)
        }
    })

    it('R-4.10.1 an unfed pawn leaves its vessel at its space, worded as Migrate words it', async () => {
        const table = await atNourishing((state, { seat }) => {
            setPawns(state, seat, ['farmer'])
            holdFood(state, seat, 0)
            emptyBarrel(state, seat)
            state.recomputeRanks()
            state.supply.vessels.ship -= 1
            state.getPlayerState(seat).pawns[0].vessel = 'ship'
        })
        host = table.host
        await host.send(table.seat, { type: ActionType.Nourish, wineFed: [], unfed: [1] })
        const nourish = playedLast(host, ActionType.Nourish)

        expect(nourish).toMatchObject({ metadata: { returned: [{ left: { vessel: 'ship' } }] } })
        expect(line(nourish, table.seat).split(' · ')).toContain(
            `ship left at ${regionOf(StandingSpace)}`
        )
    })

    it('R-4.2-H4 a vessel placed under a pawn on a vessel says the old one was left', async () => {
        const turn = await atPlayingCards(['improve', 'move', 'tax', 'guild'])
        host = turn.host
        host.edit((state) => {
            setPawns(state, turn.seat, ['farmer'])
            state.recomputeRanks()
            state.supply.vessels.ship -= 1
            state.getPlayerState(turn.seat).pawns[0].vessel = 'ship'
            state.supply.vessels['flying-machine'] -= 1
            state.getPlayerState(turn.seat).vessels['flying-machine'] += 1
        })
        await host.send(turn.seat, {
            type: ActionType.PlaceVessel,
            vesselType: 'flying-machine',
            pawn: 1
        })
        const placed = playedLast(host, ActionType.PlaceVessel)

        expect(placed).toMatchObject({ metadata: { left: 'ship' } })
        const at = regionOf(StandingSpace)
        expect(line(placed, turn.seat)).toBe(
            `You placed a flying machine at ${at} · ship left at ${at}`
        )
        expect(line(placed, turn.other)).toContain(` · ship left at ${at}`)
    })

    it('R-4.3.4, R-4.10.2 a tended landscape collected with sulfur to the barrel says so', async () => {
        let tileId: TileId = 'tile.sea.i'
        let spaceId: SpaceId = 'space.desert.1'
        const turn = await atPlayingCards(['improve', 'move', 'tax', 'guild'])
        host = turn.host
        host.edit((state) => {
            spaceId = emptySpace(state, 'farm')
            serfOn(state, spaceId, turn.other, turn.seat)
            state.recomputeRanks()
            giveGood(state, turn.seat, 'wood')
            emptyBarrel(state, turn.seat)
            tileId = holdSulfurMine(state, turn.seat)
        })
        await host.send(turn.seat, {
            type: ActionType.TendLandscape,
            tileId,
            spaceId,
            collect: true,
            sulfurToBarrel: 2
        })

        expect(seatOf(host, turn.seat).barrel).toBe(2)
        expect(line(playedLast(host, ActionType.TendLandscape), turn.seat).split(' · ')).toContain(
            '2 sulfur to the barrel'
        )
    })

    it('R-4.3.4, R-4.10.2 landscapes collected with sulfur to the barrel say so', async () => {
        let spaceId: SpaceId = 'space.desert.1'
        const turn = await atPlayingCards(['move', 'tax', 'guild'])
        host = turn.host
        host.edit((state) => {
            spaceId = emptySpace(state, 'farm')
            serfOn(state, spaceId, turn.other, turn.seat)
            landscapeOn(state, spaceId, 'sulfur-mine', 0)
            fillLandscape(state, spaceId)
            emptyBarrel(state, turn.seat)
            state.recomputeRanks()
            state.flow.turn = undefined
            state.flow.landscapes = { pending: [turn.seat] }
            state.machineState = MachineState.CollectingLandscapes
            state.activePlayerIds = [turn.seat]
        })
        await host.send(turn.seat, {
            type: ActionType.CollectLandscapes,
            spaceIds: [spaceId],
            sulfurToBarrel: 1
        })

        expect(seatOf(host, turn.seat).barrel).toBe(1)
        expect(
            line(playedLast(host, ActionType.CollectLandscapes), turn.seat).split(' · ')
        ).toContain('1 sulfur to the barrel')
    })

    it('R-4.6.3, R-4.10.2 a Merchant trade with its sulfur to the barrel says so', async () => {
        const turn = await guildTable((state, { seat }) => {
            setMaster(state, seat, 'merchant')
            setMarket(state, { sulfur: 3, iron: 2 })
            setShillings(state, seat, 20)
            emptyBarrel(state, seat)
        })
        host = turn.host
        await host.send(turn.seat, {
            type: ActionType.GuildAction,
            guildId: 'merchant',
            fn: 'trade',
            params: { goods: ['sulfur', 'sulfur'], sulfurToBarrel: 2 }
        })

        expect(seatOf(host, turn.seat).barrel).toBe(2)
        expect(line(playedLast(host, ActionType.GuildAction), turn.seat).split(' · ')).toContain(
            '2 sulfur to the barrel'
        )
    })

    it('R-4.6.4 a Knight pull uses goods from the Alchemist carts: the seat turned none in', async () => {
        const turn = await guildTable((state, { seat, other }) => {
            setJourneyman(state, seat, 'knight', other)
            setCarts(state, { food: 1, wood: 2 })
            setVesselsForSale(state, [])
        })
        host = turn.host
        const goods = { ...seatOf(host, turn.seat).goods }
        await host.send(turn.seat, {
            type: ActionType.GuildAction,
            guildId: 'knight',
            fn: 'pull',
            params: { inventions: ['ship'] }
        })
        const pull = playedLast(host, ActionType.GuildAction)

        expect(seatOf(host, turn.seat).goods).toEqual(goods)
        expect(line(pull, turn.seat)).not.toContain('turned in')
        expect(line(pull, turn.seat)).toMatch(/^You used Knight pull: \S.* from the carts · /)
    })
})

function rankChangesIn(value: unknown): string[] {
    if (Array.isArray(value)) {
        return value.flatMap(rankChangesIn)
    }
    if (typeof value !== 'object' || value === null) {
        return []
    }
    return Object.entries(value).flatMap(([key, inner]) =>
        key === 'rankChanges' && Array.isArray(inner)
            ? inner.flatMap((change: unknown) =>
                  typeof change === 'object' &&
                  change !== null &&
                  'playerId' in change &&
                  typeof change.playerId === 'string'
                      ? [change.playerId]
                      : []
              )
            : rankChangesIn(inner)
    )
}

describe('R-3.7-H1 The voyage step taken unasked reads as a step, not a choice', () => {
    const step = sample<PlaceDisc>({
        ...Base,
        source: ActionSource.System,
        type: ActionType.PlaceDisc,
        place: true,
        metadata: { disc: 'voyage', space: 'track.voyage.3' }
    })
    const drawing = sample<PlaceDisc>({
        ...Base,
        source: ActionSource.System,
        type: ActionType.PlaceDisc,
        place: true,
        metadata: {
            disc: 'voyage',
            space: 'track.voyage.2',
            drawnCount: 2,
            drawnWritIds: ['writ.mandate.7', 'writ.mandate.8']
        }
    })

    it('for its seat and for another', () => {
        expect(line(step, 'p1')).toBe('Your disc stepped on to voyage space 3')
        expect(line(step, 'p3')).toBe("Ana's disc stepped on to voyage space 3")
    })

    it('with its draw, counted for another seat', () => {
        expect(line(drawing, 'p3')).toBe("Ana's disc stepped on to voyage space 2 · drew 2 writs")
    })

    it('beside its picture, which has the number, it is told in plain words', () => {
        const plain = (action: GameAction) =>
            describeAction(action, { ...viewOf('p3'), plainPlaces: true })
        const asked = (metadata: PlaceDisc['metadata']) =>
            sample<PlaceDisc>({ ...Base, type: ActionType.PlaceDisc, place: true, metadata })
        const voyage = asked({ disc: 'voyage', space: 'track.voyage.1' })
        const service = asked({ disc: 'military', space: 'track.military.2' })
        expect(plain(step)).toBe("Ana's disc stepped on to voyage")
        expect(plain(drawing)).toBe("Ana's disc stepped on to voyage · drew 2 writs")
        expect(plain(voyage)).toBe('Ana took a voyage space')
        expect(plain(service)).toBe('Ana took a service space')
        expect(line(voyage, 'p3')).toBe('Ana took voyage space 1')
        expect(line(service, 'p3')).toBe('Ana took service space 2')
    })

    it('the first placement, asked, still reads as taken', () => {
        const placed = sample<PlaceDisc>({
            ...Base,
            type: ActionType.PlaceDisc,
            place: true,
            metadata: { disc: 'voyage', space: 'track.voyage.1' }
        })
        expect(line(placed, 'p3')).toBe('Ana took voyage space 1')
    })
})
