import { describe, expect, it } from 'vitest'
import { Empire } from '../components/empires.js'
import { Capability } from '../components/khyberKnives.js'
import { Mode, UnitKind } from '../components/modes.js'
import { Connection, Region } from '../components/regions.js'
import { TargetKind } from '../model/campaign.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { influence, supremacyCheck } from '../model/influence.js'
import { Side, SpyPost } from '../model/pieces.js'
import { travelDestinations } from '../model/travel.js'
import { lay, openTable, spy } from '../testing/position.js'
import { ActionType } from './actions.js'
import { BADAL_TOKENS_OPTION, KHYBER_KNIVES, KhyberKnives } from './gameConfig.js'
import { MachineState } from './states.js'

const { British, Russian, Afghan } = Empire
const config = { [KHYBER_KNIVES]: KhyberKnives.Full, [BADAL_TOKENS_OPTION]: true }

// Cards by what they are used for here.
const ASSASSIN = 1 // Punjab, one intelligence star
const TRAVELER = 3 // Persia, two intelligence stars, also Counter-Espionage
const BRIBER = 6 // Kandahar, one intelligence star
const SOLDIER = 25 // Kandahar, one military star
const VETERAN = 24 // Punjab, two military stars
const GENERAL = 43 // Punjab, three military stars, a British Patriot
const NOBLE = 57 // Kabul, three political stars
const TRADER = 71 // Herat, two economic stars
const MERCHANT = 79 // Punjab, three economic stars
const PEDDLER = 91 // Kabul, one economic star
const LENDER = 92 // Persia, two economic stars, Leveraged

type Ids = [string, string, string]

// A British, a Russian and an Afghan player, the first of them about to act.
function table3(
    change: (state: HydratedPaxGameState, ids: Ids) => void = () => {},
    { market = [16, 22, 23, 26, 27, 28], regime }: { market?: number[]; regime?: Mode } = {}
) {
    const table = openTable([British, Russian, Afghan], {
        config,
        market: [market, [2, 4, 5, 11, 13, 14]],
        ...(regime ? { regime } : {})
    })
    const [me = '', second = '', third = ''] = table.state.turnManager.turnOrder
    table.edit((state) => change(state, [me, second, third]))
    const player = (playerId: string) => table.hydrated.getPlayerState(playerId)
    return { table, me, second, third, player }
}

function own(state: HydratedPaxGameState, playerId: string, capability: Capability, awake = true) {
    const player = state.getPlayerState(playerId)
    player.capabilities = [...(player.capabilities ?? []), { cardId: capability, awake }]
}

// A table where the first player already has a capability awake.
function having(
    capability: Capability,
    change: (state: HydratedPaxGameState, ids: Ids) => void = () => {},
    options: Parameters<typeof table3>[1] = {}
) {
    return table3((state, ids) => {
        own(state, ids[0], capability)
        change(state, ids)
    }, options)
}

describe('buying a Capability', () => {
    const buying = (change?: Parameters<typeof table3>[0]) =>
        table3(change, { market: [Capability.Harem, 22, 23, 26, 27, 28] })

    it('keeps it apart from hand and tableau, even with a full hand', () => {
        const { table, me, player } = buying((state, [me]) => {
            state.getPlayerState(me).hand = [30, 31, 32, 33, 34]
        })
        table.act(me, { type: ActionType.BuyCard, cardId: Capability.Harem })
        expect(player(me).capabilities).toEqual([{ cardId: Capability.Harem, awake: false }])
        expect(player(me).hand).toHaveLength(5)
        expect(player(me).tableau).toHaveLength(0)
        expect(table.state.turn.actionsLeft).toBe(1)
    })

    it('gives a tableau card a star and a unit of its kind', () => {
        const { table, me, player } = buying((state, [me]) => {
            lay(state, me, SOLDIER)
        })
        table.act(me, { type: ActionType.BuyCard, cardId: Capability.Harem, augments: SOLDIER })
        const { hydrated } = table
        expect(hydrated.rankOf(SOLDIER)).toBe(2)
        expect(player(me).stars(Mode.Military)).toBe(2)
        expect(hydrated.armies(Region.Kandahar, British)).toBe(1)
        expect(player(me).capabilities ?? []).toEqual([])
    })

    it('raises a card no further than three stars, and only one of the buyer’s', () => {
        const { table, me } = buying((state, [me, second]) => {
            lay(state, me, GENERAL)
            lay(state, second, SOLDIER)
        })
        const buy = (augments: number) => () =>
            table.act(me, { type: ActionType.BuyCard, cardId: Capability.Harem, augments })
        expect(buy(GENERAL)).toThrow('three stars')
        expect(buy(SOLDIER)).toThrow('not in your tableau')
    })

    it('makes the card dearer to bribe, and goes with it', () => {
        const { table, me, second, player } = table3((state, [me, second]) => {
            lay(state, me, BRIBER)
            lay(state, second, PEDDLER)
            state.tableauCard(PEDDLER).augments = [Capability.Harem]
            spy(state, me, PEDDLER)
            state.getPlayerState(me).rupees = 5
        })
        const bribe = { type: ActionType.Bribe, cardId: BRIBER, targetId: PEDDLER, side: Side.Left }
        table.act(me, bribe)
        expect(player(me).rupees).toBe(1)
        expect(player(me).tableauCard(PEDDLER)?.augments).toEqual([Capability.Harem])
        expect(player(second).tableau).toEqual([])
    })

    it('is discarded with the card, whose debt has grown with it', () => {
        const { table, me, second, player } = table3((state, [me, second]) => {
            lay(state, me, ASSASSIN)
            lay(state, second, LENDER)
            state.tableauCard(LENDER).augments = [Capability.Harem]
            spy(state, me, LENDER)
        })
        table.act(me, {
            type: ActionType.Assassinate,
            cardId: ASSASSIN,
            targetId: LENDER,
            takePrize: false
        })
        expect(player(second).rupees).toBe(1)
        expect(table.state.discards).toEqual(expect.arrayContaining([LENDER, Capability.Harem]))
    })
})

describe('a kept Capability', () => {
    it('becomes active with its stars, and stays so without them', () => {
        const { table, me, player } = table3((state, [me]) => {
            own(state, me, Capability.Propaganda, false)
            state.getPlayerState(me).hand = [MERCHANT]
        })
        expect(player(me).commands(Capability.Propaganda)).toBe(false)
        table.act(me, { type: ActionType.PlayCard, cardId: MERCHANT, side: Side.Right })
        while (table.state.machineState === MachineState.PlacingUnits) {
            table.act(me, { type: ActionType.PlaceUnit, connection: Connection.KabulPunjab })
        }
        expect(player(me).commands(Capability.Propaganda)).toBe(true)
        table.edit((state) => {
            state.getPlayerState(me).tableau = []
        })
        expect(player(me).commands(Capability.Propaganda)).toBe(true)
    })

    it('becomes active in somebody else’s turn too', () => {
        const { table, me, second, player } = table3((state, [me, second]) => {
            own(state, second, Capability.Dungeon, false)
            state.addTribes(Region.Kandahar, second, 1)
            state.addArmies(Region.Kandahar, British, 1)
            state.addTribes(Region.Kandahar, me, 1)
            state.getPlayerState(me).hand = [22]
        })
        table.edit((state) => state.addTribes(Region.Kandahar, second, 2))
        table.act(me, { type: ActionType.DiscardCard, cardId: 22 })
        expect(player(second).commands(Capability.Dungeon)).toBe(true)
    })

    it('becomes active as soon as rupees decide who rules', () => {
        const { table, me, player } = table3((state, [me, second]) => {
            own(state, me, Capability.Dungeon, false)
            lay(state, me, MERCHANT)
            lay(state, second, 80)
            for (const playerId of [me, second]) {
                state.addTribes(Region.Kabul, playerId, 1)
            }
            const [card] = state.market[0]
            if (card) card.rupees = 2
        })
        expect(player(me).commands(Capability.Dungeon)).toBe(false)
        table.act(me, {
            type: ActionType.Commerce,
            cardId: MERCHANT,
            takings: [{ cardId: 16, rupees: 2 }]
        })
        expect(player(me).commands(Capability.Dungeon)).toBe(true)
    })

    it('is lost in a purge while inactive, and stays when active', () => {
        const { table, me, player } = table3(
            (state, [me]) => {
                own(state, me, Capability.Harem, false)
                own(state, me, Capability.Jihad)
            },
            { market: [99, 22, 23, 26, 27, 28] }
        )
        table.act(me, { type: ActionType.BuyCard, cardId: 99 })
        expect(player(me).capabilities).toEqual([{ cardId: Capability.Jihad, awake: true }])
        expect(table.state.discards).toContain(Capability.Harem)
    })

    it('lifts the limits on hand and tableau', () => {
        const { me, player } = having(Capability.Harem, (state, [me]) => {
            own(state, me, Capability.PoliticalMachine)
        })
        expect(player(me).handSize()).toBe(Infinity)
        expect(player(me).tableauSize()).toBe(Infinity)
    })
})

describe('the capabilities that are actions', () => {
    it('Conscription makes a tribe two armies', () => {
        const { table, me } = having(Capability.Conscription, (state, [me]) => {
            state.addTribes(Region.Herat, me, 1)
        })
        expect(() => table.act(me, { type: ActionType.Conscript, region: Region.Persia })).toThrow(
            'no tribe there'
        )
        table.act(me, { type: ActionType.Conscript, region: Region.Herat })
        expect(table.hydrated.tribes(Region.Herat, me)).toBe(0)
        expect(table.hydrated.armies(Region.Herat, British)).toBe(2)
        expect(table.state.turn.actionsLeft).toBe(1)
    })

    it('Ghilzai Outreach puts a tribe in Herat or Kandahar for two rupees', () => {
        const { table, me, player } = having(Capability.GhilzaiOutreach)
        const recruit = (region: Region) => table.act(me, { type: ActionType.RecruitTribe, region })
        expect(() => recruit(Region.Kabul)).toThrow('Herat or Kandahar')
        recruit(Region.Herat)
        expect(table.hydrated.tribes(Region.Herat, me)).toBe(1)
        expect(player(me).rupees).toBe(2)
        expect(table.state.market.map((row) => row[5]?.rupees)).toEqual([1, 1])
    })

    it('Spy Recruiter puts a spy on one of its owner’s cards', () => {
        const { table, me, player } = having(Capability.SpyRecruiter, (state, [me, second]) => {
            lay(state, me, SOLDIER)
            lay(state, second, TRADER)
        })
        const recruit = (targetId: number) =>
            table.act(me, { type: ActionType.RecruitSpy, targetId })
        expect(() => recruit(TRADER)).toThrow('not in your tableau')
        recruit(SOLDIER)
        expect(player(me).tableauCard(SOLDIER)?.spies).toHaveLength(1)
        expect(player(me).rupees).toBe(2)
    })

    it('Hiding takes a card back however full the hand is, and its debt falls due', () => {
        const { table, me, player } = having(Capability.Hiding, (state, [me, second]) => {
            lay(state, me, LENDER)
            spy(state, second, LENDER)
            state.getPlayerState(me).rupees = 7
            state.getPlayerState(me).hand = [30, 31, 32, 33, 34]
        })
        table.act(me, { type: ActionType.HideCard, targetId: LENDER })
        expect(player(me).hand).toContain(LENDER)
        expect(player(me).tableau).toEqual([])
        expect(player(me).rupees).toBe(1)
        expect(table.hydrated.spySeats(table.state.turnManager.turnOrder[1] ?? '')).toEqual([])
    })

    it('Dungeon keeps a cube from its owner until it is let go', () => {
        const { table, me, second, player } = having(Capability.Dungeon, (state, [me, second]) => {
            lay(state, me, SOLDIER, TRADER)
            spy(state, second, SOLDIER)
        })
        const before = table.hydrated.cubesLeft(second)
        const prisoner = { cardId: SOLDIER, playerId: second, post: SpyPost.Card }
        table.act(me, { type: ActionType.Imprison, spy: prisoner })
        expect(player(me).prisoners).toEqual([second])
        expect(table.hydrated.cubesLeft(second)).toBe(before)
        expect(player(second).badal).toBe(1)
        table.act(me, { type: ActionType.FreePrisoner, prisonerId: second, targetId: TRADER })
        expect(player(me).prisoners).toEqual([])
        expect(player(me).tableauCard(TRADER)?.spies).toEqual([
            { playerId: second, post: SpyPost.Card }
        ])
        expect(table.state.turn.actionsLeft).toBe(1)
    })

    it('Terror Tactics takes a spy home and two rupees out of the game', () => {
        const { table, me, second, player } = having(
            Capability.TerrorTactics,
            (state, [me, second]) => {
                lay(state, second, TRADER)
                spy(state, me, TRADER)
                const [card] = state.market[1]
                if (card) card.rupees = 1
            }
        )
        const place = { cardId: TRADER, post: SpyPost.Card }
        const terrorize = (takings: object[]) => () =>
            table.act(me, { type: ActionType.Terrorize, spy: place, takings })
        expect(terrorize([{ playerId: second, rupees: 1 }])).toThrow('Choose 2')
        expect(terrorize([{ playerId: me, rupees: 2 }])).toThrow('others')
        terrorize([
            { playerId: second, rupees: 1 },
            { cardId: 2, rupees: 1 }
        ])()
        expect(player(me).rupees).toBe(4)
        expect(player(second).rupees).toBe(3)
        expect(table.state.market[1][0]?.rupees).toBe(0)
        expect(table.hydrated.spySeats(me)).toEqual([])
    })

    it('needs an active card and an action left', () => {
        const { table, me } = table3((state, [me]) => {
            own(state, me, Capability.GhilzaiOutreach, false)
        })
        const recruit = () => table.act(me, { type: ActionType.RecruitTribe, region: Region.Herat })
        expect(recruit).toThrow('no such capability')
        table.edit((state) => {
            state.getPlayerState(me).capabilities = [
                { cardId: Capability.GhilzaiOutreach, awake: true }
            ]
            state.turn.actionsLeft = 0
        })
        expect(recruit).toThrow('no actions left')
    })
})

describe('the capabilities that count at a Topple', () => {
    const units = (state: HydratedPaxGameState, empire: Empire, unit: UnitKind) =>
        state.unitTotal(empire, unit)

    it('count spies, tribes and armies twice', () => {
        const { table } = table3((state, [me, second, third]) => {
            own(state, me, Capability.CriticalIntelligence)
            own(state, second, Capability.DynastyBuilding)
            own(state, third, Capability.LegendaryVictory)
            lay(state, me, SOLDIER)
            spy(state, me, SOLDIER)
            state.addTribes(Region.Herat, second, 3)
            state.addArmies(Region.Kabul, Afghan, 2)
        })
        const { hydrated } = table
        expect(units(hydrated, British, UnitKind.Spy)).toBe(2)
        expect(units(hydrated, Russian, UnitKind.Tribe)).toBe(6)
        expect(units(hydrated, Afghan, UnitKind.Army)).toBe(4)
        expect(supremacyCheck(hydrated, Russian).units).toBe(6)
    })

    it('Koh-i-Noor doubles gifts once paid for, without an action', () => {
        const { table, me, player } = table3((state, [me]) => {
            own(state, me, Capability.KohINoor, false)
            state.getPlayerState(me).gifts = [2, 4]
        })
        const count = () => influence(table.hydrated, player(me), British)
        const before = count()
        table.act(me, { type: ActionType.PayKohINoor })
        expect(count()).toBe(before + 2)
        expect(player(me).rupees).toBe(2)
        expect(table.state.turn.actionsLeft).toBe(2)
    })

    it('Trustworthy doubles Patriots until its owner changes sides', () => {
        const { table, me, player } = having(Capability.Trustworthy, (state, [me]) => {
            lay(state, me, GENERAL)
            state.getPlayerState(me).hand = [12]
            own(state, me, Capability.CriticalIntelligence, false)
        })
        const before = influence(table.hydrated, player(me), British)
        table.edit((state) => {
            state.getPlayerState(me).capabilities = []
        })
        expect(influence(table.hydrated, player(me), British)).toBe(before - 1)
        table.edit((state) => {
            own(state, me, Capability.Trustworthy)
            own(state, me, Capability.CriticalIntelligence, false)
        })
        table.act(me, { type: ActionType.PlayCard, cardId: 12, side: Side.Left })
        expect(player(me).loyalty).not.toBe(British)
        expect(player(me).capabilities).toEqual([
            { cardId: Capability.CriticalIntelligence, awake: true }
        ])
    })

    it('Legendary Victory needs four units in the campaigns of one turn', () => {
        const { table, me, player } = table3((state, [me]) => {
            own(state, me, Capability.LegendaryVictory, false)
            lay(state, me, SOLDIER)
            state.tableauCard(SOLDIER).augments = [Capability.Harem]
            state.addArmies(Region.Punjab, British, 1)
            state.addRoads(Connection.KabulPunjab, Russian, 4)
        })
        const raid = (cardId: number, count: number) =>
            table.act(me, {
                type: ActionType.Campaign,
                cardId,
                from: Region.Punjab,
                defender: Russian,
                targets: Array.from({ length: count }, () => ({
                    kind: TargetKind.Road,
                    connection: Connection.KabulPunjab
                }))
            })
        raid(SOLDIER, 1)
        expect(player(me).commands(Capability.LegendaryVictory)).toBe(false)
        table.edit((state) => {
            state.turn.used = []
            state.tableauCard(SOLDIER).augments = [Capability.Harem, Capability.Hiding]
        })
        raid(SOLDIER, 3)
        expect(player(me).commands(Capability.LegendaryVictory)).toBe(true)
    })

    it('Logistical Innovations spares its owner’s empire and tribes in a purge', () => {
        const { table, me, second } = having(
            Capability.LogisticalInnovations,
            (state, [me, second]) => {
                state.addArmies(Region.Punjab, British, 3)
                state.addArmies(Region.Herat, Russian, 3)
                state.addTribes(Region.Kabul, me, 2)
                state.addTribes(Region.Persia, second, 2)
            },
            { market: [99, 22, 23, 26, 27, 28] }
        )
        table.act(me, { type: ActionType.BuyCard, cardId: 99 })
        const { hydrated } = table
        expect(hydrated.armies(Region.Punjab, British)).toBe(3)
        expect(hydrated.armies(Region.Herat, Russian)).toBe(1)
        expect(hydrated.tribes(Region.Kabul, me)).toBe(2)
        expect(hydrated.tribes(Region.Persia, second)).toBe(1)
    })
})

describe('the capabilities that last', () => {
    it('pirates take a rupee from Commerce in their waters', () => {
        const trade = (capability: Capability) => {
            const { table, me, second, player } = table3((state, [me, second]) => {
                own(state, second, capability)
                lay(state, me, TRADER)
                const [card] = state.market[0]
                if (card) card.rupees = 2
            })
            const takings = [{ cardId: 16, rupees: 2 }]
            table.act(me, { type: ActionType.Commerce, cardId: TRADER, takings })
            return [player(me).rupees, player(second).rupees]
        }
        expect(trade(Capability.SistaniPirates)).toEqual([5, 5])
        expect(trade(Capability.KhyberPirates)).toEqual([6, 4])
    })

    it('Propaganda keeps bribes away', () => {
        const { table, me } = table3((state, [me, second]) => {
            own(state, second, Capability.Propaganda)
            lay(state, me, BRIBER)
            lay(state, second, PEDDLER)
            spy(state, me, PEDDLER)
        })
        expect(() =>
            table.act(me, {
                type: ActionType.Bribe,
                cardId: BRIBER,
                targetId: PEDDLER,
                side: Side.Left
            })
        ).toThrow('Propaganda')
    })

    it('Intelligence Infrastructure and Strange Bedfellows shorten the way of spies', () => {
        const from = { cardId: TRAVELER, post: SpyPost.Card }
        const reach = (...capabilities: Capability[]) => {
            const { table, me } = table3((state, [me, second, third]) => {
                for (const capability of capabilities) own(state, me, capability)
                lay(state, me, TRAVELER, SOLDIER)
                lay(state, second, TRADER, NOBLE, LENDER)
                lay(state, third, PEDDLER, MERCHANT)
                spy(state, me, TRAVELER)
            })
            const reached = travelDestinations(table.hydrated, me, from, 1)
            return [...new Set(reached.map(({ place }) => place.cardId))]
        }
        expect(reach()).toEqual([SOLDIER, MERCHANT])
        expect(reach(Capability.IntelligenceInfrastructure)).toEqual([
            SOLDIER,
            TRADER,
            PEDDLER,
            MERCHANT
        ])
        expect(reach(Capability.StrangeBedfellows)).toEqual([SOLDIER, LENDER, MERCHANT])
    })

    it('Safe House brings the assassin’s spy back to its owner’s tableau', () => {
        const { table, me, player } = having(Capability.SafeHouse, (state, [me, second]) => {
            lay(state, me, ASSASSIN, SOLDIER)
            lay(state, second, TRADER)
            spy(state, me, TRADER)
        })
        const kill = (fields = {}) => ({
            type: ActionType.Assassinate,
            cardId: ASSASSIN,
            targetId: TRADER,
            takePrize: false,
            ...fields
        })
        expect(() => table.act(me, kill())).toThrow('Choose the card')
        table.act(me, kill({ refugeId: SOLDIER }))
        expect(player(me).tableauCard(SOLDIER)?.spies).toHaveLength(1)
    })

    it('Charismatic Courtiers play cards without a toll', () => {
        const { table, me, second, player } = having(
            Capability.CharismaticCourtiers,
            (state, [me, second]) => {
                state.addTribes(Region.Kandahar, second, 3)
                state.getPlayerState(me).hand = [SOLDIER]
            }
        )
        table.act(me, { type: ActionType.PlayCard, cardId: SOLDIER, side: Side.Left })
        expect([player(me).rupees, player(second).rupees]).toEqual([4, 4])
    })

    it('Claim of Ancient Lineage brings two rupees to a pauper’s turn', () => {
        const { table, me, second, third, player } = table3((state, [, second]) => {
            own(state, second, Capability.ClaimOfAncientLineage)
            state.getPlayerState(second).rupees = 0
            state.turn.taken = 2
        })
        table.act(me, { type: ActionType.EndTurn })
        expect(table.state.machineState).toBe(MachineState.TakingRupee)
        expect(table.active).toBe(second)
        table.act(second, { type: ActionType.TakeRupee, fromPlayerId: me })
        table.act(second, { type: ActionType.TakeRupee, fromPlayerId: third })
        expect([me, second, third].map((each) => player(each).rupees)).toEqual([3, 2, 3])
        expect(table.state.machineState).toBe(MachineState.Acting)
    })

    it('Reputation for Cruelty makes discards free, every second one for a rupee', () => {
        const { table, me, second, player } = having(
            Capability.ReputationForCruelty,
            (state, [me]) => {
                state.getPlayerState(me).hand = [30, 31, 32]
                state.turn.actionsLeft = 0
                state.turn.taken = 2
            }
        )
        table.act(me, { type: ActionType.DiscardCard, cardId: 30 })
        table.act(me, { type: ActionType.DiscardCard, cardId: 31 })
        table.act(me, { type: ActionType.TakeRupee, fromPlayerId: second })
        table.act(me, { type: ActionType.DiscardCard, cardId: 32 })
        expect(player(me).rupees).toBe(5)
        expect(player(me).hand).toEqual([])
        expect(table.state.turn.actionsLeft).toBe(0)
    })
})

describe('campaigns with capabilities', () => {
    const army = { kind: TargetKind.Army }

    it('Jihad marches tribes with the armies, and armies fall first', () => {
        const { table, me } = having(Capability.Jihad, (state, [me]) => {
            lay(state, me, VETERAN)
            state.addArmies(Region.Kandahar, British, 1)
            state.addTribes(Region.Kandahar, me, 2)
            state.addRoads(Connection.KabulKandahar, British, 1)
            state.addArmies(Region.Kabul, Russian, 2)
        })
        table.act(me, {
            type: ActionType.Campaign,
            cardId: VETERAN,
            from: Region.Kandahar,
            to: Region.Kabul,
            armies: 1,
            tribes: 2,
            defender: Russian,
            targets: [army, army]
        })
        const { hydrated } = table
        expect(hydrated.armies(Region.Kabul, British)).toBe(0)
        expect(hydrated.tribes(Region.Kabul, me)).toBe(1)
        expect(hydrated.tribes(Region.Kandahar, me)).toBe(0)
    })

    it('Jihad lets its owner say how many of the attackers that fall are tribes', () => {
        const { table, me } = having(Capability.Jihad, (state, [me]) => {
            lay(state, me, VETERAN)
            state.addArmies(Region.Kabul, British, 1)
            state.addTribes(Region.Kabul, me, 2)
            state.addArmies(Region.Kabul, Russian, 1)
        })
        const attack = (tribesLost: number) =>
            table.act(me, {
                type: ActionType.Campaign,
                cardId: VETERAN,
                from: Region.Kabul,
                defender: Russian,
                targets: [army],
                tribesLost
            })
        expect(() => attack(2)).toThrow('That many tribes cannot fall')
        attack(1)
        const { hydrated } = table
        expect(hydrated.armies(Region.Kabul, British)).toBe(1)
        expect(hydrated.tribes(Region.Kabul, me)).toBe(1)
    })

    it('Jihad defends as armies do: its tribes shield roads and cost an attacker each', () => {
        const { table, me, second } = table3((state, [me, second]) => {
            own(state, second, Capability.Jihad)
            lay(state, me, VETERAN)
            state.addArmies(Region.Kabul, British, 2)
            state.addTribes(Region.Kabul, second, 1)
            state.addRoads(Connection.KabulPunjab, Russian, 1)
        })
        const road = { kind: TargetKind.Road, connection: Connection.KabulPunjab }
        const tribe = { kind: TargetKind.Tribe, playerId: second }
        const attack = (...targets: object[]) => ({
            type: ActionType.Campaign,
            cardId: VETERAN,
            from: Region.Kabul,
            defender: Russian,
            targets
        })
        expect(() => table.act(me, attack(road))).toThrow('fight as armies')
        table.act(me, attack(tribe, road))
        expect(table.hydrated.armies(Region.Kabul, British)).toBe(1)
        expect(table.hydrated.tribes(Region.Kabul, second)).toBe(0)
    })

    it('Guerrilla Warfare loses nothing in a campaign of one star', () => {
        const fight = (cardId: number) => {
            const { table, me } = having(Capability.GuerrillaWarfare, (state, [me]) => {
                lay(state, me, cardId)
                state.addArmies(Region.Kabul, British, 2)
                state.addArmies(Region.Kabul, Russian, 2)
            })
            table.act(me, {
                type: ActionType.Campaign,
                cardId,
                from: Region.Kabul,
                defender: Russian,
                targets: [army]
            })
            return table.hydrated.armies(Region.Kabul, British)
        }
        expect(fight(SOLDIER)).toBe(2)
        expect(fight(VETERAN)).toBe(1)
    })
})

describe('a piece of the Dungeon', () => {
    it('stays there through a honeymoon', () => {
        const { table, me, second, player } = having(
            Capability.Dungeon,
            (state, [me, second]) => {
                state.getPlayerState(me).prisoners = [second]
                state.addTribes(Region.Persia, second, 4)
                state.addArmies(Region.Persia, Russian, 1)
                state.addRoads(Connection.PersiaHerat, Russian, 1)
                lay(state, me, SOLDIER)
                spy(state, second, SOLDIER)
            },
            { market: [99, 22, 23, 26, 27, 28] }
        )
        table.act(me, { type: ActionType.BuyCard, cardId: 99 })
        expect(table.state.lastSupreme).toBe(Russian)
        expect(player(me).prisoners).toEqual([second])
        expect(table.hydrated.cubesLeft(second)).toBe(9)
    })
})
