import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { HydratedTravel, Travel, isTravel } from '../actions/travel.js'
import {
    CampaignResolveVictory,
    HydratedCampaignResolveVictory
} from '../actions/campaignResolveVictory.js'
import { CampaignTargetKind } from '../model/campaign.js'
import { HydratedOathGameState } from '../model/gameState.js'
import { PlayerStatus } from '../model/oathEnums.js'
import { campaignRecords, openTurn, testPlayer, testState } from '../testing/fixture.js'
import { buildAction } from '../testing/actions.js'
import { actionPowerUse, siteTarget } from '../testing/choices.js'
import { engine } from '../testing/engine.js'
import { testGame } from '../testing/game.js'
import { served } from '../testing/projection.js'
import { OathVisibility } from '../definition/runtime.js'
import { burnFavor, burnedFavorTakenDuring } from '../util/burn.js'
import '../powers/index.js'

// "Whenever any player burns [favor], you take the [favor] instead." The record names who took it.
const VOW_OF_RENEWAL = 'denizen.discord.vow-of-renewal'
const DOWSING_STICKS = 'relic.dowsing-sticks'
const TOLL_ROADS = 'denizen.order.toll-roads'
const DANA = 'dana'
const RHYS = 'rhys'
const ANN = 'ann'
const vow = [{ cardId: VOW_OF_RENEWAL, faceUp: true }]

/** Dana is on turn at c1 holding Dowsing Sticks; Toll Roads at c2 is the bandits' when nobody rules it. */
function table(holder?: string, state: Record<string, unknown> = {}) {
    const s = testState(
        [
            testPlayer({
                playerId: DANA,
                color: Color.Red,
                siteId: 'c1',
                favor: 4,
                secrets: 3,
                supply: 6,
                relicIds: [DOWSING_STICKS],
                warbandsOnBoard: { [DANA]: 3 },
                advisers: holder === DANA ? vow : []
            }),
            testPlayer({
                playerId: RHYS,
                color: Color.Blue,
                siteId: 'h1',
                favor: 3,
                secrets: 2,
                supply: 4,
                warbandsOnBoard: { [RHYS]: 2 },
                advisers: holder === RHYS ? vow : []
            }),
            testPlayer({
                playerId: ANN,
                color: Color.Purple,
                status: PlayerStatus.Chancellor,
                siteId: 'p1',
                favor: 2,
                secrets: 2
            })
        ],
        {
            chancellorPlayerId: ANN,
            denizensBySite: { c1: [], c2: [TOLL_ROADS], p1: [], h1: [] },
            warbandsBySite: { c1: {}, c2: {}, p1: { [RHYS]: 3 } },
            siteCards: {
                c1: 'site.plains',
                c2: 'site.river',
                p1: 'site.marshes',
                h1: 'site.mountain'
            },
            ...state
        }
    )
    openTurn(s, DANA)
    return s
}

function dowse(s: HydratedOathGameState) {
    s.requireVault().relicDeck = ['relic.cup']
    const use = actionPowerUse(DANA, DOWSING_STICKS)
    use.apply(s)
    return use
}

function travelPayingTheBandits(s: HydratedOathGameState) {
    const travel = new HydratedTravel(
        buildAction(Travel, { playerId: DANA, siteId: 'c2', tolls: [TOLL_ROADS] })
    )
    travel.apply(s)
    return travel
}

describe('Vow of Renewal — the action that burned the favor records who took it', () => {
    it("a power's cost (Dowsing Sticks): its holder taking their own burned favor back", () => {
        const s = table(DANA)
        const use = dowse(s)
        expect(s.getPlayerState(DANA).favor).toBe(4)
        const record = [{ playerId: DANA, count: 2, own: true }]
        expect(use.metadata?.burnedFavorTaken).toEqual(record)
        expect(use.dehydrate().metadata?.burnedFavorTaken).toEqual(record)
    })

    it("a power's cost (Dowsing Sticks): another seat holding the Vow takes it", () => {
        const s = table(RHYS)
        const use = dowse(s)
        expect(s.getPlayerState(DANA).favor).toBe(2)
        expect(s.getPlayerState(RHYS).favor).toBe(5)
        expect(use.metadata?.burnedFavorTaken).toEqual([{ playerId: RHYS, count: 2, own: false }])
    })

    it('a toll the bandits are owed, burned: by the actor holding the Vow and by another seat', () => {
        const own = travelPayingTheBandits(table(DANA))
        expect(own.metadata?.tollsPaid?.[0]).toMatch(/burned/)
        expect(own.metadata?.burnedFavorTaken).toEqual([{ playerId: DANA, count: 1, own: true }])
        const theirs = table(RHYS)
        const travel = travelPayingTheBandits(theirs)
        expect(theirs.getPlayerState(RHYS).favor).toBe(4)
        expect(travel.metadata?.burnedFavorTaken).toEqual([
            { playerId: RHYS, count: 1, own: false }
        ])
    })

    it("a Campaign's victory burning half the defender's favor: the attacker holding the Vow takes another's, the defender their own", () => {
        const won = (holder: string) => {
            const s = table(holder, {
                campaign: {
                    attackerPlayerId: DANA,
                    defenderPlayerId: RHYS,
                    nonImperialPlayerIds: [],
                    allyPlayerIds: [],
                    targets: [siteTarget('c1'), { kind: CampaignTargetKind.PawnAndFavor }],
                    attackPool: 4,
                    defensePool: 1,
                    attackRoll: [],
                    defenseRoll: [],
                    defense: 2,
                    swords: 5,
                    defendingForce: [],
                    defendingBandits: 0,
                    ...campaignRecords(),
                    attackerVictorious: true
                }
            })
            s.getPlayerState(RHYS).siteId = 'c1'
            const resolve = new HydratedCampaignResolveVictory(
                buildAction(CampaignResolveVictory, {
                    playerId: DANA,
                    placements: [],
                    burnFavor: true
                })
            )
            resolve.apply(s)
            return resolve
        }
        expect(won(DANA).metadata?.burnedFavorTaken).toEqual([
            { playerId: DANA, count: 1, own: false }
        ])
        expect(won(RHYS).metadata?.burnedFavorTaken).toEqual([
            { playerId: RHYS, count: 1, own: true }
        ])
    })

    it('with no Vow in play the favor goes to the bank and nothing is recorded', () => {
        const s = table()
        const supply = s.favorSupply
        const use = dowse(s)
        expect(s.favorSupply).toBe(supply + 2)
        expect(use.metadata).toBeDefined()
        expect(use.metadata?.burnedFavorTaken).toBeUndefined()
        expect(travelPayingTheBandits(table()).metadata?.burnedFavorTaken).toBeUndefined()
    })

    it("sums one action's burns per taker, their own apart from others', keeps each run's own when one runs inside another, and records nothing outside a run", () => {
        const s = table(RHYS)
        const taken = burnedFavorTakenDuring(s, () => {
            burnFavor(s, DANA, 2)
            burnFavor(s, RHYS, 1)
            burnFavor(s, DANA, 0)
            burnFavor(s, ANN, 1)
            burnFavor(s, undefined, 1)
            burnFavor(s, RHYS, 2)
        })
        expect(taken).toEqual([
            { playerId: RHYS, count: 4, own: false },
            { playerId: RHYS, count: 3, own: true }
        ])
        let inner: unknown
        const outer = burnedFavorTakenDuring(s, () => {
            burnFavor(s, DANA, 1)
            inner = burnedFavorTakenDuring(s, () => burnFavor(s, DANA, 2))
            burnFavor(s, DANA, 1)
        })
        expect(inner).toEqual([{ playerId: RHYS, count: 2, own: false }])
        expect(outer).toEqual([{ playerId: RHYS, count: 2, own: false }])
        expect(burnFavor(s, DANA, 1)).toBe(RHYS)
        expect(burnedFavorTakenDuring(s, () => undefined)).toBeUndefined()
    })

    it('adds nothing to the game state; the record is the action’s and every seat is served it', () => {
        const s = table(RHYS)
        const travel = travelPayingTheBandits(s)
        expect(JSON.stringify(s.dehydrate())).not.toContain('burnedFavorTaken')
        for (const perspective of [
            { kind: 'player', playerId: DANA } as const,
            { kind: 'player', playerId: RHYS } as const,
            { kind: 'spectator' } as const
        ]) {
            const shown = OathVisibility.actions.project(travel.dehydrate(), perspective)
            expect(isTravel(shown) && shown.metadata?.burnedFavorTaken).toEqual([
                { playerId: RHYS, count: 1, own: false }
            ])
        }
    })

    it("runs on the actor's own served view, as a Travel does online", () => {
        const s = table(RHYS)
        const game = testGame([DANA, RHYS, ANN])
        const perspective = { kind: 'player', playerId: DANA } as const
        const result = engine.execute({
            game,
            state: served(s, perspective),
            perspective,
            action: buildAction(Travel, {
                playerId: DANA,
                siteId: 'c2',
                tolls: [TOLL_ROADS],
                index: 0
            })
        })
        const [travel] = result.processedActions
        expect(new HydratedOathGameState(result.updatedState).getPlayerState(RHYS).favor).toBe(4)
        expect(isTravel(travel) && travel.metadata?.burnedFavorTaken).toEqual([
            { playerId: RHYS, count: 1, own: false }
        ])
    })
})
