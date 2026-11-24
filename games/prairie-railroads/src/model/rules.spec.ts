import { describe, expect, it } from 'vitest'
import { PrairieRuntime } from '../definition/runtime.js'
import { CityKind, RailroadId } from '../maps/types.js'
import { GameEngine } from '@tabletop/common'
import { MASTER_SEED, createGame, startState } from '../testing/game.js'
import { built, fixtureMap, fundRailroad, hydratedState, trackState } from '../testing/state.js'
import { CURRENT_PRAIRIE_REVISION } from './gameState.js'
import { CUBES_PER_RAILROAD } from './railroads.js'
import { isDoubleBuild, westernBuildBoxes } from './track.js'

const { CRIP, ATSF, KP } = RailroadId
const engine = new GameEngine(PrairieRuntime)
const OTHER_SEED = 'fedcba9876543210fedcba9876543210'

// Each case backs an entry of docs/rules-interpretations.md.
describe('rules interpretations', () => {
    describe('the board', () => {
        it('growth raises a city to the grown income printed for it', () => {
            const state = hydratedState()
            fundRailroad(state, CRIP, { owners: ['dana'], treasury: 0, links: ['cedar-elm'] })
            const elm = fixtureMap.city('elm')
            state.grown.push('elm')
            expect(state.cityIncome('elm')).toBe(elm.grownIncome)
            expect(state.income(CRIP)).toBe(2 + elm.grownIncome)
        })

        it('start cities have no income', () => {
            const state = hydratedState()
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
            const state = hydratedState()
            expect(state.auction?.railroadId).toBe(CRIP)
            expect(state.value(CRIP)).toBe(0)
            expect(state.smallestBid()).toBe(1)
        })
    })

    describe('auctions', () => {
        it('the minimum bid for an offered share is a fifth of the railroad’s value, rounded up', () => {
            const state = hydratedState()
            fundRailroad(state, CRIP, {
                owners: ['dana'],
                treasury: 0,
                links: ['ash-birch', 'birch-cedar', 'cedar-elm', 'elm-fir', 'fir-gum']
            })
            expect(state.value(CRIP)).toBe(25)
            expect(state.minimumBid(CRIP)).toBe(5)
        })
    })

    describe('construct track', () => {
        it('a player who controls a railroad able to build must build with one they control', () => {
            const state = hydratedState()
            fundRailroad(state, CRIP, { owners: ['dana'], treasury: 10, links: ['ash-birch'] })
            fundRailroad(state, KP, { owners: ['rhys'], treasury: 10, links: ['gum-juniper'] })
            expect(state.builderRailroads('dana', false)).toEqual([CRIP])
            expect(state.builderRailroads('ann', false)).toEqual([])
        })

        it('a railroad cannot build with less than $5, with no segment it may build, or with no cube left', () => {
            const state = hydratedState()
            fundRailroad(state, CRIP, { owners: ['dana'], treasury: 4, links: ['ash-birch'] })
            expect(state.canBuild(CRIP, true)).toBe(false)

            state.railroad(CRIP).treasury = 5
            expect(state.canBuild(CRIP, true)).toBe(true)
            state.track.push(...built(ATSF, 'birch-cedar', 'birch-dogwood', 'ash-hazel'))
            expect(state.singleBuilds(CRIP)).toEqual([])
            expect(state.canBuild(CRIP, true)).toBe(false)
        })

        it('each railroad has 31 cubes for its track and its Western Build', () => {
            const state = hydratedState()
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

        it('a double build may include a one-way segment when both arrows are obeyed, the second read from the middle city', () => {
            expect(
                isDoubleBuild(trackState(built(KP, 'birch-cedar')), KP, ['cedar-elm', 'elm-fir'])
            ).toBe(true)
            expect(
                isDoubleBuild(trackState(built(KP, 'gum-juniper')), KP, ['fir-gum', 'elm-fir'])
            ).toBe(false)
        })

        it('a double build may pass through or end at a city where another railroad has track', () => {
            const state = trackState([
                ...built(CRIP, 'ash-birch', 'birch-cedar'),
                ...built(ATSF, 'dogwood-elm', 'fir-gum')
            ])
            expect(isDoubleBuild(state, CRIP, ['cedar-elm', 'elm-fir'])).toBe(true)
        })

        it('a Western Build needs its box’s segment built by that railroad, the free first segment included', () => {
            expect(westernBuildBoxes(trackState(built(CRIP, 'ash-birch')), CRIP)).toEqual([
                'west-a'
            ])
            expect(westernBuildBoxes(trackState(built(ATSF, 'birch-cedar')), ATSF)).toEqual([])
        })
    })

    describe('dividends and the end', () => {
        it('a dividend pays income divided by five, rounded up, for each share', () => {
            const state = hydratedState()
            fundRailroad(state, CRIP, {
                owners: ['dana'],
                treasury: 0,
                links: ['ash-birch', 'birch-cedar']
            })
            expect(state.income(CRIP)).toBe(4)
            expect(state.dividendPerShare(CRIP)).toBe(1)
        })

        it('in the final payoff, a railroad’s shares sold are its shares held by players', () => {
            const state = hydratedState()
            fundRailroad(state, CRIP, {
                owners: ['dana', 'rhys'],
                treasury: 30,
                links: ['ash-birch', 'birch-cedar']
            })
            expect(state.unsoldShares(CRIP)).toBe(3)
            expect(state.finalPayoffPerShare(CRIP)).toBe(Math.ceil((10 + 4) / 2))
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
    })

    describe('the implementation', () => {
        it('a game records the rules revision it was created under', () => {
            expect(startState(3).prairieRevision).toBe(CURRENT_PRAIRIE_REVISION)
        })
    })
})
