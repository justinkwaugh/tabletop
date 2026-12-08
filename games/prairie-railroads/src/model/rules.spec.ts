import { describe, expect, it } from 'vitest'
import { ActionType } from '../definition/actions.js'
import { PrairieRuntime } from '../definition/runtime.js'
import { MachineState } from '../definition/states.js'
import { FIXTURE_MAP } from '../maps/fixture/data.js'
import { PrairieMap } from '../maps/prairieMap.js'
import { PRAIRIE_MAP } from '../maps/maps.js'
import { CityKind, RailroadId } from '../maps/types.js'
import { GameEngine, GameResult } from '@tabletop/common'
import { MASTER_SEED, createGame, startState } from '../testing/game.js'
import { built, fixtureMap, fundRailroad, hydratedState, trackState } from '../testing/state.js'
import {
    Table,
    atFirstTurn,
    constructTrack,
    emptyDrawDeck,
    fixNextRoll,
    nextRoll,
    passInitialOffering,
    putOnTop
} from '../testing/table.js'
import { GameEnd } from '../actions/finalPayoff.js'
import { SkipReason } from '../actions/skipAction.js'
import { CardKind, noCards } from './cards.js'
import { CURRENT_PRAIRIE_REVISION, type HydratedPrairieGameState } from './gameState.js'
import { CUBES_PER_RAILROAD } from './railroads.js'
import {
    doubleBuilds,
    freeFirstLinks,
    isDoubleBuild,
    railroadLinkIds,
    singleBuilds,
    startingCity,
    westernBuildBoxes
} from './track.js'
import { westernBuildCost } from './westernBuilds.js'

const { CRIP, ATSF, KP, MKT, SLSF, MP } = RailroadId
const engine = new GameEngine(PrairieRuntime)
const OTHER_SEED = 'fedcba9876543210fedcba9876543210'

// Each case backs an entry of docs/rules-interpretations.md, except those marked as a printed
// rule: the file lists only the choices made where the rulebook is silent or ambiguous, and those
// cases pin the plain rules beside them.
describe('rules interpretations', () => {
    describe('the board', () => {
        it('growth raises a city to the grown income printed for it', () => {
            const state = hydratedState(4, fixtureMap)
            fundRailroad(state, CRIP, { owners: ['dana'], treasury: 0, links: ['cedar-elm'] })
            const elm = fixtureMap.city('elm')
            state.grown.push('elm')
            expect(state.cityIncome('elm')).toBe(elm.grownIncome)
            expect(state.income(CRIP)).toBe(2 + elm.grownIncome)
        })

        it('there are seven Western Build boxes, one for each row of the grid; at most six are built, the sixth for $40', () => {
            expect(PRAIRIE_MAP.westernBuildBoxes.map((box) => box.id)).toEqual(
                [...'abcdefg'].map((row) => `west-${row}`)
            )
            const kansas = new Table(4)
            passInitialOffering(kansas)
            expect(kansas.hydrated.railroads).toHaveLength(6)
            expect([0, 1, 2, 3, 4, 5].map((builtSoFar) => westernBuildCost(builtSoFar))).toEqual([
                15, 20, 25, 30, 35, 40
            ])
            const state = kansas.hydrated
            const everyRailroad = state.railroads.map((railroad, index) => ({
                railroadId: railroad.id,
                boxId: PRAIRIE_MAP.westernBuildBoxes[index].id
            }))
            const track = everyRailroad.flatMap(({ railroadId, boxId }) =>
                built(railroadId, PRAIRIE_MAP.westernBuildBox(boxId).linkId)
            )
            const full = { map: PRAIRIE_MAP, track, westernBuilds: everyRailroad }
            expect(
                state.railroads.flatMap((railroad) => westernBuildBoxes(full, railroad.id))
            ).toEqual([])
        })

        // A printed rule.
        it('start cities have no income', () => {
            const state = hydratedState(4, fixtureMap)
            const starts = fixtureMap.cities.filter((city) => city.kind === CityKind.Start)
            expect(starts.length).toBeGreaterThan(0)
            state.grown.push(...starts.map((city) => city.id))
            expect(starts.map((city) => state.cityIncome(city.id))).toEqual(starts.map(() => 0))
        })
    })

    describe('setup and the initial auctions', () => {
        it('the starting player is chosen from the public random stream', () => {
            const game = createGame(5)
            const state = engine.generateUninitializedState(game, MASTER_SEED)
            state.protectedPrng = engine.generateUninitializedState(game, OTHER_SEED).protectedPrng
            const started = PrairieRuntime.initializer.initializeGameState(game, state)
            expect(started.turnManager.turnOrder).toEqual(startState(5).turnManager.turnOrder)
            expect(started.activePlayerIds).toEqual([started.turnManager.turnOrder[0]])
        })

        it('the smallest bid in an initial auction is $1', () => {
            const state = hydratedState(4, fixtureMap)
            expect(state.auction?.railroadId).toBe(CRIP)
            expect(state.value(CRIP)).toBe(0)
            expect(state.smallestBid()).toBe(1)
        })

        it('the opener of an initial auction may pass without bidding, and takes the share free when every player passes', () => {
            const table = new Table(4, { map: fixtureMap })
            const [opener, ...others] = table.state.turnManager.turnOrder
            table.play({ type: ActionType.PassBid })
            expect(table.state.activePlayerIds).toEqual([others[0]])
            others.forEach(() => table.play({ type: ActionType.PassBid }))
            expect(table.hydrated.railroad(CRIP)).toEqual({
                id: CRIP,
                treasury: 0,
                owners: [opener]
            })
            expect(table.hydrated.getPlayerState(opener).cash).toBe(70)
            expect(table.state.freeBuild).toEqual({ railroadId: CRIP, playerId: opener })
        })

        it('the free first segment is chosen by the share’s new owner, must be open, and is built only from the tail of a one-way segment', () => {
            const table = new Table(4, { map: fixtureMap })
            const [opener] = table.state.turnManager.turnOrder
            table.state.turnManager.turnOrder.forEach(() =>
                table.play({ type: ActionType.PassBid })
            )
            expect(table.state.activePlayerIds).toEqual([opener])
            expect(table.hydrated.freeFirstLinks(CRIP)).toEqual(['ash-birch', 'ash-hazel'])
            expect(freeFirstLinks(trackState(fixtureMap, built(KP, 'ash-birch')), CRIP)).toEqual([
                'ash-hazel'
            ])

            const firstFromFir = new PrairieMap({
                ...FIXTURE_MAP,
                freeFirstBuilds: { ...FIXTURE_MAP.freeFirstBuilds, [KP]: { originIds: ['fir'] } }
            })
            expect(freeFirstLinks({ map: firstFromFir, track: [], westernBuilds: [] }, KP)).toEqual(
                ['fir-gum']
            )
        })

        it('MP’s free first segment may also leave Kansas City, as the board shows', () => {
            expect(PRAIRIE_MAP.freeFirstBuild(MP).originIds).toContain('kansas-city')
            expect(freeFirstLinks(trackState(PRAIRIE_MAP, []), MP)).toEqual(
                expect.arrayContaining(['lawrence-kansas-city', 'ottawa-kansas-city'])
            )
        })

        it('a railroad with none of its free segments open builds nothing', () => {
            const table = new Table(4, { map: fixtureMap })
            passInitialOffering(table)
            const state = table.hydrated
            expect(state.freeFirstLinks(MKT)).toEqual([])
            expect(state.isOpen(MKT)).toBe(true)
            expect(railroadLinkIds(state, MKT)).toEqual([])
        })

        it('the MP share’s buyer heads the turn order; seat order is unchanged', () => {
            const table = new Table(4, { map: fixtureMap })
            const seats = [...table.state.turnManager.turnOrder]
            passInitialOffering(table, { [MP]: seats[2] })
            expect(table.hydrated.railroad(MP).owners).toEqual([seats[2]])
            expect(table.state.turnManager.turnOrder).toEqual([
                ...seats.slice(2),
                ...seats.slice(0, 2)
            ])
            expect(table.state.machineState).toBe(MachineState.ChoosingCard)
        })
    })

    describe('auctions', () => {
        // A printed rule.
        it('bidding is open and ascending, clockwise from the opener, and a player who passes is out', () => {
            const table = new Table(4, { map: fixtureMap })
            const seats = table.state.turnManager.turnOrder
            table.play({ type: ActionType.PlaceBid, amount: 1 })
            expect(table.state.activePlayerIds).toEqual([seats[1]])
            table.play({ type: ActionType.PassBid })
            table.play({ type: ActionType.PlaceBid, amount: 2 })
            table.play({ type: ActionType.PassBid })
            table.play({ type: ActionType.PlaceBid, amount: 3 })
            expect(table.state.activePlayerIds).toEqual([seats[2]])
        })

        it('raises are in whole dollars, at least $1 over the high bid', () => {
            const table = new Table(4, { map: fixtureMap })
            table.play({ type: ActionType.PlaceBid, amount: 5 })
            expect(table.hydrated.smallestBid()).toBe(6)
            expect(() => table.play({ type: ActionType.PlaceBid, amount: 5 })).toThrow()
            expect(() => table.play({ type: ActionType.PlaceBid, amount: 6.5 })).toThrow()
            table.play({ type: ActionType.PlaceBid, amount: 6 })
            expect(table.state.auction?.bidding.highBid).toBe(6)
        })

        it('players who cannot afford the next bid drop out automatically', () => {
            const table = new Table(4, { map: fixtureMap })
            const [first, second, ...rest] = table.state.turnManager.turnOrder
            table.edit((state) => {
                state.getPlayerState(second).cash = 10
            })
            const [bid] = table.play({ type: ActionType.PlaceBid, amount: 10 })
            expect(bid).toHaveProperty('metadata', { withdrawnPlayerIds: [second] })
            expect(table.hydrated.bidding().remainingPlayerIds).toEqual([first, ...rest])
        })

        it('the minimum bid for an offered share is a fifth of the railroad’s value, rounded up, and never less than $1', () => {
            const state = hydratedState(4, fixtureMap)
            fundRailroad(state, CRIP, {
                owners: ['dana'],
                treasury: 0,
                links: ['ash-birch', 'birch-cedar', 'cedar-elm', 'elm-fir', 'fir-gum']
            })
            expect(state.value(CRIP)).toBe(25)
            expect(state.minimumBid(CRIP)).toBe(5)
            fundRailroad(state, ATSF, { owners: ['dana'], treasury: 0 })
            expect(state.value(ATSF)).toBe(0)
            expect(state.minimumBid(ATSF)).toBe(1)
        })

        it('an offered share of a railroad with no value is never sold for nothing', () => {
            const table = atFirstTurn(4, fixtureMap)
            table.edit((state) => {
                state.track = state.track.filter((link) => link.railroadId !== CRIP)
            })
            table.play({ type: ActionType.PlayCard, kind: CardKind.OfferStock })
            const [offer] = table.play({
                type: ActionType.OfferShare,
                railroadId: CRIP,
                ownShare: false
            })
            expect(offer).toHaveProperty('metadata.minimum', 1)
            expect(table.hydrated.smallestBid()).toBe(1)
            expect(() => table.play({ type: ActionType.PlaceBid, amount: 0 })).toThrow()
            table.play({ type: ActionType.PlaceBid, amount: 1 })
            expect(table.state.auction?.bidding.highBid).toBe(1)
        })

        it('an offered share nobody bids on stays where it was', () => {
            const unbid = (ownShare: boolean) => {
                const table = atFirstTurn(4, fixtureMap)
                const [player] = table.state.turnManager.turnOrder
                table.play({ type: ActionType.PlayCard, kind: CardKind.OfferStock })
                table.play({ type: ActionType.OfferShare, railroadId: CRIP, ownShare })
                while (table.state.machineState === MachineState.Bidding) {
                    table.play({ type: ActionType.PassBid })
                }
                return { owners: table.hydrated.railroad(CRIP).owners, player }
            }
            const fromTreasury = unbid(false)
            expect(fromTreasury.owners).toEqual([fromTreasury.player])
            const own = unbid(true)
            expect(own.owners).toEqual([own.player])
        })

        it('when a player offers their own share, bidding starts with the next player clockwise', () => {
            const table = atFirstTurn(4, fixtureMap)
            const [player, next] = table.state.turnManager.turnOrder
            table.play({ type: ActionType.PlayCard, kind: CardKind.OfferStock })
            table.play({ type: ActionType.OfferShare, railroadId: CRIP, ownShare: true })
            expect(table.activePlayerId).toBe(next)
            expect(table.validActions(player)).toEqual([])
        })
    })

    describe('offer stock', () => {
        // The turn player holds no share and only the KP has shares left, unless the change
        // says otherwise.
        const offerTable = (change: (state: HydratedPrairieGameState) => void) => {
            const table = atFirstTurn(4, fixtureMap)
            const [player, other] = table.state.turnManager.turnOrder
            table.edit((state) => {
                for (const railroad of state.railroads) {
                    railroad.owners = [other, other, other, other, other]
                }
                state.railroad(KP).owners = [other]
                change(state)
            })
            return { table, player, other }
        }

        it('a personal Offer Stock may be played with nothing to offer; the card is used and the turn ends', () => {
            const { table, player, other } = offerTable((state) => {
                state.railroad(KP).owners = [...state.railroad(CRIP).owners]
            })
            const actions = table.play({ type: ActionType.PlayCard, kind: CardKind.OfferStock })
            expect(actions.at(-1)).toMatchObject({
                type: ActionType.SkipAction,
                playerId: player,
                reason: SkipReason.NothingToOffer
            })
            expect(table.state.used[CardKind.OfferStock]).toBe(1)
            expect(table.turnPlayerId).toBe(other)
        })

        // A printed rule.
        it('a drawn Offer Stock offers only treasury shares', () => {
            // The CRIP and the KP each have four shares left; the turn player holds a CRIP.
            const { table, player } = offerTable((state) => {
                state.railroad(CRIP).owners = [state.turnManager.turnOrder[0]]
                putOnTop(state, CardKind.OfferStock)
            })
            table.play({ type: ActionType.DrawCard })
            expect(table.hydrated.shareOffers(player)).toEqual([
                { railroadId: CRIP, ownShare: false },
                { railroadId: KP, ownShare: false }
            ])
            expect(() =>
                table.play({ type: ActionType.OfferShare, railroadId: CRIP, ownShare: true })
            ).toThrow('A drawn Offer Stock offers only treasury shares')
        })

        it('a drawn Offer Stock with no unsold share anywhere does nothing', () => {
            // Every share is sold, five of them to the turn player.
            const { table, player } = offerTable((state) => {
                state.railroad(KP).owners = Array.from(
                    { length: 5 },
                    () => state.turnManager.turnOrder[0]
                )
                putOnTop(state, CardKind.OfferStock)
            })
            const actions = table.play({ type: ActionType.DrawCard })
            expect(actions.at(-1)).toMatchObject({
                type: ActionType.SkipAction,
                playerId: player,
                reason: SkipReason.NoUnsoldShare
            })
        })
    })

    describe('construct track', () => {
        it('a player who controls a railroad able to build must build with one they control', () => {
            const state = hydratedState(4, fixtureMap)
            fundRailroad(state, CRIP, { owners: ['dana'], treasury: 10, links: ['ash-birch'] })
            fundRailroad(state, KP, { owners: ['rhys'], treasury: 10, links: ['gum-juniper'] })
            expect(state.builderRailroads('dana', false)).toEqual([CRIP])
            expect(state.builderRailroads('ann', false)).toEqual([])
        })

        it('a railroad cannot build with less than $5, with no segment it may build, or with no cube left', () => {
            const state = hydratedState(4, fixtureMap)
            fundRailroad(state, CRIP, { owners: ['dana'], treasury: 4, links: ['ash-birch'] })
            expect(state.canBuild(CRIP, true)).toBe(false)

            state.railroad(CRIP).treasury = 5
            expect(state.canBuild(CRIP, true)).toBe(true)
            state.track.push(...built(ATSF, 'birch-cedar', 'birch-dogwood', 'ash-hazel'))
            expect(state.singleBuilds(CRIP)).toEqual([])
            expect(state.canBuild(CRIP, true)).toBe(false)
        })

        it('each railroad has 31 cubes for its track and its Western Build', () => {
            const state = hydratedState(4, fixtureMap)
            fundRailroad(state, CRIP, { owners: ['dana'], treasury: 50, links: ['ash-birch'] })
            expect(state.cubesLeft(CRIP)).toBe(CUBES_PER_RAILROAD - 1)
            state.track.push(
                ...built(CRIP, ...Array.from({ length: 29 }, (_, index) => `filler-${index}`))
            )
            expect(state.cubesLeft(CRIP)).toBe(1)
            expect(state.doubleBuilds(CRIP)).toEqual([])
            state.westernBuilds.push({ boxId: 'west-a', railroadId: CRIP })
            expect(state.cubesLeft(CRIP)).toBe(0)
            expect(state.canBuild(CRIP, false)).toBe(false)
        })

        it('a railroad builds only one segment out of its starting city, by a single or a double build, on its own turn or another player’s', () => {
            const fromPaola = trackState(PRAIRIE_MAP, built(SLSF, 'ottawa-paola'))
            expect(startingCity(fromPaola, SLSF)).toBe('paola')
            expect(singleBuilds(fromPaola, SLSF)).toContain('ottawa-garnett')
            expect(singleBuilds(fromPaola, SLSF)).not.toContain('garnett-paola')
            expect(doubleBuilds(fromPaola, SLSF).map(([first]) => first)).not.toContain(
                'garnett-paola'
            )
            expect(isDoubleBuild(fromPaola, SLSF, ['garnett-paola', 'garnett-iola'])).toBe(false)

            const backToKansasCity = trackState(
                PRAIRIE_MAP,
                built(MKT, 'lawrence-kansas-city', 'lawrence-ottawa')
            )
            expect(startingCity(backToKansasCity, MKT)).toBe('kansas-city')
            expect(singleBuilds(backToKansasCity, MKT)).not.toContain('ottawa-kansas-city')

            const outOfPaola = (delegated: boolean) => {
                const table = atFirstTurn(4)
                expect(railroadLinkIds(table.hydrated, SLSF)).toEqual(['ottawa-paola'])
                const [, builder, tied] = table.state.turnManager.turnOrder
                table.edit((state) => {
                    state.railroad(SLSF).treasury = 30
                    if (delegated) {
                        state.railroad(SLSF).owners = [builder, tied]
                    }
                })
                constructTrack(table)
                if (delegated) {
                    table.play({
                        type: ActionType.DelegateBuild,
                        railroadId: SLSF,
                        builderId: builder
                    })
                }
                return table
            }
            for (const delegated of [false, true]) {
                expect(() =>
                    outOfPaola(delegated).play({
                        type: ActionType.BuildTrack,
                        railroadId: SLSF,
                        linkIds: ['garnett-paola']
                    })
                ).toThrow('That segment cannot be built')
                expect(
                    outOfPaola(delegated).play({
                        type: ActionType.BuildTrack,
                        railroadId: SLSF,
                        linkIds: ['ottawa-garnett']
                    })
                ).toMatchObject([{ metadata: { cost: 5 } }])
            }
        })

        it('a railroad’s starting city is the start city its free first segment left; another railroad may still build out of it, and other start cities its track reaches are not barred', () => {
            const fromPaola = trackState(PRAIRIE_MAP, built(SLSF, 'ottawa-paola'))
            expect(freeFirstLinks(fromPaola, MKT)).toContain('garnett-paola')
            const reachesPaola = trackState(
                PRAIRIE_MAP,
                built(MKT, 'lawrence-kansas-city', 'lawrence-ottawa', 'ottawa-paola')
            )
            expect(singleBuilds(reachesPaola, MKT)).toContain('garnett-paola')
            expect(
                PRAIRIE_MAP.westernBuildBoxes
                    .flatMap((box) => PRAIRIE_MAP.link(box.linkId).ends)
                    .filter((cityId) => PRAIRIE_MAP.city(cityId).kind === CityKind.Start)
            ).toEqual([])
        })

        it('a double build may include a one-way segment when both arrows are obeyed, the second read from the middle city', () => {
            expect(
                isDoubleBuild(trackState(fixtureMap, built(KP, 'birch-cedar')), KP, [
                    'cedar-elm',
                    'elm-fir'
                ])
            ).toBe(true)
            expect(
                isDoubleBuild(trackState(fixtureMap, built(KP, 'gum-juniper')), KP, [
                    'fir-gum',
                    'elm-fir'
                ])
            ).toBe(false)
        })

        it('a double build may pass through or end at a city where another railroad has track', () => {
            const state = trackState(fixtureMap, [
                ...built(CRIP, 'ash-birch', 'birch-cedar'),
                ...built(ATSF, 'dogwood-elm', 'fir-gum')
            ])
            expect(isDoubleBuild(state, CRIP, ['cedar-elm', 'elm-fir'])).toBe(true)
        })

        it('a Western Build needs its box’s segment built by that railroad, the free first segment included', () => {
            expect(
                westernBuildBoxes(trackState(fixtureMap, built(CRIP, 'ash-birch')), CRIP)
            ).toEqual(['west-a'])
            expect(
                westernBuildBoxes(trackState(fixtureMap, built(ATSF, 'birch-cedar')), ATSF)
            ).toEqual([])
        })

        it('a Western Build’s dividend pays only that railroad’s shareholders, at its income divided by five, rounded up; it is not one of the eight Pay Dividends', () => {
            const table = atFirstTurn(4, fixtureMap)
            const [player, other] = table.state.turnManager.turnOrder
            table.edit((state) => {
                state.railroad(CRIP).owners = [player]
                state.railroad(CRIP).treasury = 30
                state.railroad(KP).owners = [other]
            })
            constructTrack(table)
            const before = table.hydrated
            const [build] = table.play({
                type: ActionType.BuildWesternBuild,
                railroadId: CRIP,
                boxId: 'west-a'
            })
            const perShare = Math.ceil(before.income(CRIP) / 5)
            expect(build).toMatchObject({ metadata: { perShare } })
            const gained = (playerId: string) =>
                table.hydrated.getPlayerState(playerId).cash - before.getPlayerState(playerId).cash
            expect([gained(player), gained(other)]).toEqual([perShare, 0])
            expect(table.hydrated.dividendsPlayed()).toBe(0)
        })

        it('a player building another player’s card may use every build the card allows', () => {
            const delegated = (drawn: boolean) => {
                const table = atFirstTurn(4, fixtureMap)
                const [, builder, tied] = table.state.turnManager.turnOrder
                table.edit((state) => {
                    state.railroad(CRIP).owners = [builder, tied]
                    state.railroad(CRIP).treasury = 30
                })
                constructTrack(table, { drawn })
                table.play({ type: ActionType.DelegateBuild, railroadId: CRIP, builderId: builder })
                return table
            }
            const double = { type: ActionType.BuildTrack, railroadId: CRIP }
            const doubleFor = (drawn: boolean) => () =>
                delegated(drawn).play({ ...double, linkIds: ['birch-cedar', 'cedar-elm'] })
            expect(doubleFor(false)()).toMatchObject([{ metadata: { cost: 15 } }])
            expect(doubleFor(true)).toThrow('A drawn Construct Track builds a single segment')
            const western = {
                type: ActionType.BuildWesternBuild,
                railroadId: CRIP,
                boxId: 'west-a'
            }
            expect(delegated(false).play(western)).toMatchObject([{ metadata: { cost: 15 } }])
            expect(() => delegated(true).play(western)).toThrow(
                'A drawn Construct Track builds a single segment'
            )
        })

        it('when the card’s player is one of a railroad’s tied controllers, they build with it themselves', () => {
            const table = atFirstTurn(4, fixtureMap)
            const [player, other] = table.state.turnManager.turnOrder
            table.edit((state) => {
                state.railroad(CRIP).owners = [player, other]
                state.railroad(CRIP).treasury = 30
            })
            constructTrack(table)
            expect(table.validActions(player)).toEqual([
                ActionType.BuildTrack,
                ActionType.BuildWesternBuild
            ])
            expect(() =>
                table.play({ type: ActionType.DelegateBuild, railroadId: CRIP, builderId: other })
            ).toThrow('You must build with a railroad you control')
        })

        it('growth is discovered even when no railroad can then build', () => {
            const table = atFirstTurn(4, fixtureMap)
            expect(table.hydrated.buildableRailroads(false)).toEqual([])
            const actions = table.play({ type: ActionType.PlayCard, kind: CardKind.ConstructTrack })
            expect(actions.map((action) => action.type)).toEqual([
                ActionType.PlayCard,
                ActionType.RollGrowth,
                ActionType.SkipAction
            ])
            expect(table.state.grown).toHaveLength(1)
        })

        it('when every city on the growth chart has grown, growth does nothing', () => {
            const table = atFirstTurn(4, fixtureMap)
            const chartCities = fixtureMap.growthChart.flatMap((row) => [
                row.primaryId,
                row.secondaryId
            ])
            table.edit((state) => state.grown.push(...new Set(chartCities)))
            const grown = [...table.state.grown]
            const [, roll] = table.play({
                type: ActionType.PlayCard,
                kind: CardKind.ConstructTrack
            })
            expect(roll).toMatchObject({
                type: ActionType.RollGrowth,
                metadata: { choiceOwed: false }
            })
            expect(roll).not.toHaveProperty('metadata.cityId')
            expect(table.state.grown).toEqual(grown)
        })

        it('when growth falls back to a choice, the card’s player chooses the city', () => {
            const table = atFirstTurn(4, fixtureMap)
            const [drawer, other] = table.state.turnManager.turnOrder
            table.edit((state) => {
                putOnTop(state, CardKind.ConstructTrack)
                fixNextRoll(state, 13)
                state.grown.push('elm', 'fir')
            })
            table.play({ type: ActionType.DrawCard })
            expect(table.state.machineState).toBe(MachineState.ChoosingGrowth)
            expect(table.state.activePlayerIds).toEqual([drawer])
            expect(table.validActions(other)).toEqual([])
            table.play({ type: ActionType.ChooseGrowth, cityId: 'gum' })
            expect(table.state.grown).toContain('gum')
        })

        it('growth may land on a city no railroad reaches', () => {
            const table = atFirstTurn(4, fixtureMap)
            table.edit((state) => fixNextRoll(state, 12))
            expect(table.hydrated.growthIncomeGains('cedar')).toEqual([])
            const [, roll] = table.play({
                type: ActionType.PlayCard,
                kind: CardKind.ConstructTrack
            })
            expect(roll).toMatchObject({ metadata: { cityId: 'cedar', incomeGains: [] } })
            expect(table.state.grown).toEqual(['cedar'])
        })
    })

    describe('dividends and the end', () => {
        // A printed rule.
        it('a dividend pays income divided by five, rounded up, for each share', () => {
            const state = hydratedState(4, fixtureMap)
            fundRailroad(state, CRIP, {
                owners: ['dana'],
                treasury: 0,
                links: ['ash-birch', 'birch-cedar']
            })
            expect(state.income(CRIP)).toBe(4)
            expect(state.dividendPerShare(CRIP)).toBe(1)
        })

        it('in the final payoff, a railroad’s shares sold are its shares held by players', () => {
            const state = hydratedState(4, fixtureMap)
            fundRailroad(state, CRIP, {
                owners: ['dana', 'rhys'],
                treasury: 30,
                links: ['ash-birch', 'birch-cedar']
            })
            expect(state.unsoldShares(CRIP)).toBe(3)
            expect(state.finalPayoffPerShare(CRIP)).toBe(Math.ceil((10 + 4) / 2))
        })

        // The seventh Pay Dividends card has been played; the eighth comes from the hand or
        // the top of the Draw deck.
        const eighthCard = (drawn: boolean) => {
            const table = atFirstTurn(4, fixtureMap)
            table.edit((state) => {
                state.used[CardKind.PayDividends] = 7
                putOnTop(state, CardKind.PayDividends)
            })
            const actions = table.play(
                drawn
                    ? { type: ActionType.DrawCard }
                    : { type: ActionType.PlayCard, kind: CardKind.PayDividends }
            )
            return { table, actions }
        }

        // A printed rule.
        it('the eighth Pay Dividends card ends the game whether it was played from a hand or drawn', () => {
            for (const drawn of [false, true]) {
                const { table, actions } = eighthCard(drawn)
                expect(actions.at(-1)).toMatchObject({ type: ActionType.FinalPayoff })
                expect(table.hydrated.dividendsPlayed()).toBe(8)
                expect(table.state.machineState).toBe(MachineState.EndOfGame)
            }
        })

        // A printed rule.
        it('the game ends as soon as the eighth Pay Dividends card is played; no turn is left to finish', () => {
            const { table, actions } = eighthCard(false)
            expect(actions.map((action) => action.type)).toEqual([
                ActionType.PlayCard,
                ActionType.FinalPayoff
            ])
            expect(table.hydrated.turnManager.currentTurn()).toBeUndefined()
            expect(table.state.activePlayerIds).toEqual([])
        })

        // A printed rule.
        it('the game also ends at the start of a turn when that player holds no cards and the Draw deck is empty; a player who still holds cards plays one', () => {
            const table = atFirstTurn(4, fixtureMap)
            const [first, second, third] = table.state.turnManager.turnOrder
            table.edit((state) => {
                emptyDrawDeck(state)
                state.getPlayerState(second).hand = { ...noCards(), [CardKind.OfferStock]: 1 }
                state.getPlayerState(third).hand = noCards()
            })
            table.play({ type: ActionType.PlayCard, kind: CardKind.PayDividends }, first)
            expect(table.state.machineState).toBe(MachineState.OfferingStock)
            expect(table.turnPlayerId).toBe(second)
            while (table.state.result === undefined) {
                const [playerId] = table.state.activePlayerIds
                table.play(
                    table.state.machineState === MachineState.OfferingStock
                        ? { type: ActionType.OfferShare, railroadId: CRIP, ownShare: false }
                        : { type: ActionType.PassBid },
                    playerId
                )
            }
            expect(table.history.at(-1)).toMatchObject({
                type: ActionType.FinalPayoff,
                metadata: { end: GameEnd.OutOfCards }
            })
            expect(table.hydrated.turnManager.lastPlayer()).toBe(third)
        })

        // A printed rule.
        it('players tied on the most money share the win', () => {
            const table = atFirstTurn(4, fixtureMap)
            const [first, second] = table.state.turnManager.turnOrder
            table.edit((state) => {
                state.used[CardKind.PayDividends] = 7
                state.getPlayerState(first).cash = 120
                state.getPlayerState(second).cash = 120
                for (const railroad of state.railroads) {
                    railroad.owners = [state.turnManager.turnOrder[2]]
                }
            })
            table.play({ type: ActionType.PlayCard, kind: CardKind.PayDividends })
            expect(table.state.winningPlayerIds.toSorted()).toEqual([first, second].toSorted())
            expect(table.state.result).toBe(GameResult.Draw)
        })

        it('the bank never runs out of money', () => {
            const table = atFirstTurn(4, fixtureMap)
            const [first] = table.state.turnManager.turnOrder
            table.edit((state) => {
                state.railroad(CRIP).owners = [first, first, first, first, first]
                state.track.push(...built(CRIP, 'birch-cedar', 'cedar-elm', 'dogwood-elm'))
                state.grown.push('birch', 'cedar', 'elm', 'dogwood')
            })
            const before = table.hydrated
            const perShare = before.dividendPerShare(CRIP)
            table.play({ type: ActionType.PlayCard, kind: CardKind.PayDividends })
            expect(table.hydrated.getPlayerState(first).cash).toBeGreaterThanOrEqual(
                before.getPlayerState(first).cash + 5 * perShare
            )
            expect(Object.keys(table.state)).not.toContain('bank')
        })
    })

    describe('hidden information', () => {
        it('the Draw deck is shuffled at setup from the protected random stream', () => {
            const game = createGame(5)
            const state = engine.generateUninitializedState(game, OTHER_SEED)
            state.protectedPrng = engine.generateUninitializedState(game, MASTER_SEED).protectedPrng
            const started = PrairieRuntime.initializer.initializeGameState(game, state)
            expect(started.drawDeck.items).toEqual(startState(5).drawDeck.items)
        })

        it('the Draw deck’s order is hidden; the number of cards left is public', () => {
            const state = startState(4)
            const view = PrairieRuntime.visibility.state.project(
                state,
                { kind: 'player', playerId: state.players[0].playerId },
                { config: {} }
            )
            expect(view.drawDeck).toEqual({ items: [], remaining: state.drawDeck.remaining })
        })

        it('cash, shares, every player’s remaining cards and the used cards are public', () => {
            const state = startState(4)
            const [first, ...others] = state.players
            for (const other of others) {
                const view = PrairieRuntime.visibility.state.project(
                    state,
                    { kind: 'player', playerId: other.playerId },
                    { config: {} }
                )
                const shown = view.players.find((player) => player.playerId === first.playerId)
                expect(shown).toEqual(first)
                expect(view.railroads).toEqual(state.railroads)
                expect(view.used).toEqual(state.used)
            }
        })

        it('growth dice come from the protected random stream and are public once rolled', () => {
            const table = atFirstTurn(4, fixtureMap)
            const dice = nextRoll(table.hydrated)
            const [, roll] = table.play({
                type: ActionType.PlayCard,
                kind: CardKind.ConstructTrack
            })
            expect(roll).toMatchObject({ type: ActionType.RollGrowth, metadata: { dice } })
            const other = table.state.turnManager.turnOrder[1]
            const shown = PrairieRuntime.visibility.actions.project(
                roll,
                { kind: 'player', playerId: other },
                { config: {} }
            )
            expect(shown).toMatchObject({ type: ActionType.RollGrowth, metadata: { dice } })
        })

        it('undo stops at a draw and at a growth roll', () => {
            const played = atFirstTurn(4, fixtureMap)
            played.play({ type: ActionType.PlayCard, kind: CardKind.OfferStock })
            expect(played.canUndo(played.turnPlayerId)).toBe(true)

            const drawn = atFirstTurn(4, fixtureMap)
            drawn.edit((state) => putOnTop(state, CardKind.OfferStock))
            drawn.play({ type: ActionType.DrawCard })
            expect(drawn.canUndo(drawn.turnPlayerId)).toBe(false)

            const rolled = atFirstTurn(4, fixtureMap)
            const player = rolled.turnPlayerId
            rolled.edit((state) => {
                state.railroad(CRIP).treasury = 10
            })
            rolled.play({ type: ActionType.PlayCard, kind: CardKind.ConstructTrack })
            expect(rolled.state.machineState).toBe(MachineState.ConstructingTrack)
            expect(rolled.canUndo(player)).toBe(false)
        })
    })

    describe('the implementation', () => {
        it('a game records the rules revision it was created under', () => {
            expect(startState(3).prairieRevision).toBe(CURRENT_PRAIRIE_REVISION)
        })
    })
})
