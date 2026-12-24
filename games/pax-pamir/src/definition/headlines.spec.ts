import { describe, expect, it } from 'vitest'
import { Empire } from '../components/empires.js'
import { Capability, Headline } from '../components/khyberKnives.js'
import { Mode, UnitKind } from '../components/modes.js'
import { Connection, Region } from '../components/regions.js'
import { TOPPLES } from '../components/cards.js'
import { deckSize } from '../components/setup.js'
import { TargetKind } from '../model/campaign.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { PieceKind, Side, SpyPost } from '../model/pieces.js'
import { lay, openTable, spy } from '../testing/position.js'
import { Table } from '../testing/table.js'
import { ActionType } from './actions.js'
import { BADAL_TOKENS_OPTION, KHYBER_KNIVES, KhyberKnives } from './gameConfig.js'
import { MachineState } from './states.js'

const { British, Russian, Afghan } = Empire
const config = { [KHYBER_KNIVES]: KhyberKnives.Full, [BADAL_TOKENS_OPTION]: true }

type Ids = [string, string, string]

// A British, a Russian and an Afghan player, with a Headline in the free column.
function news(
    headline: number,
    change: (state: HydratedPaxGameState, ids: Ids) => void = () => {}
) {
    const table = openTable([British, Russian, Afghan], {
        config,
        market: [
            [headline, 2, 4, 5, 11, 13],
            [16, 22, 23, 24, 25, 26]
        ]
    })
    const [me = '', second = '', third = ''] = table.state.turnManager.turnOrder
    table.edit((state) => change(state, [me, second, third]))
    const buy = (fields = {}) =>
        table.act(me, { type: ActionType.BuyCard, cardId: headline, ...fields })
    // Ends the turn with the Headline still there.
    const lapse = () => {
        table.edit((state) => {
            state.turn.actionsLeft = 0
            state.turn.taken = 2
        })
        table.act(me, { type: ActionType.EndTurn })
    }
    const rupees = () =>
        [me, second, third].map((playerId) => table.hydrated.getPlayerState(playerId).rupees)
    return { table, me, second, third, buy, lapse, rupees }
}

describe('Khyber Knives', () => {
    it('deals ten more cards and starts with small reserves', () => {
        const table = new Table(3, 11, undefined, config)
        expect(deckSize(3, true)).toBe(74)
        expect(table.state.deck.items.length + 12).toBe(74 + 4)
        const { hydrated } = table
        expect([British, Russian, Afghan].map((empire) => hydrated.cylindersLeft(empire))).toEqual([
            10, 8, 6
        ])
    })
})

describe('a Headline', () => {
    it('takes cylinders from the reserve first, and the rest from where its buyer says', () => {
        const { table, me, buy } = news(Headline.SplendidIsolation, (state) => {
            state.addArmies(Region.Punjab, British, 5)
            state.addRoads(Connection.KabulPunjab, British, 3)
        })
        buy()
        expect(table.state.pools).toEqual({ british: 6, russian: 8, afghan: 7 })
        expect(table.state.machineState).toBe(MachineState.Withdrawing)
        expect(table.active).toBe(me)
        const army = { kind: PieceKind.Army, region: Region.Punjab, empire: British }
        expect(() => table.act(me, { type: ActionType.WithdrawUnits, units: [army] })).toThrow()
        table.act(me, { type: ActionType.WithdrawUnits, units: [army, army] })
        expect(table.hydrated.armies(Region.Punjab, British)).toBe(3)
        expect(table.hydrated.cylindersLeft(British)).toBe(0)
        expect(table.state.discards).toContain(Headline.SplendidIsolation)
    })

    it('happens as it slips off the market, with the empire’s first player choosing', () => {
        const { table, second, me, lapse } = news(Headline.BritainRecoils, (state, [, second]) => {
            state.addArmies(Region.Punjab, British, 4)
            state.addArmies(Region.Persia, British, 4)
            // Two spies on British bands outweigh the Loyalty card of the only British player.
            lay(state, second, 20, 21, 1)
            const { playerId } = state.getPlayerState(second)
            state.getPlayerState(second).tableau.forEach((card) => {
                if (card.cardId !== 20) card.spies.push({ playerId, post: SpyPost.Patriot })
            })
        })
        lapse()
        expect(table.active).toBe(second)
        const army = { kind: PieceKind.Army, region: Region.Persia, empire: British }
        table.act(second, { type: ActionType.WithdrawUnits, units: [army, army] })
        expect(table.hydrated.armies(Region.Persia, British)).toBe(2)
        expect(table.state.turnManager.series.at(-1)?.playerId).not.toBe(me)
    })

    it('does nothing when its buyer sabotages it', () => {
        const { table, buy } = news(Headline.LadySaleCaptured)
        buy({ sabotaged: true })
        expect(table.state.pools).toEqual({ british: 10, russian: 8, afghan: 6 })
        expect(table.state.discards).toContain(Headline.LadySaleCaptured)
        expect(table.state.turn.actionsLeft).toBe(1)
    })

    it('fills a reserve no further than there are cylinders', () => {
        const { table, buy } = news(Headline.LadySaleCaptured, (state) => {
            state.pools = { british: 13, russian: 8, afghan: 12 }
        })
        buy()
        expect(table.state.pools).toEqual({ british: 14, russian: 8, afghan: 12 })
    })

    it('Women of Kabul sends the spies of British players home from the cards of Kabul', () => {
        const { table, buy, me } = news(Headline.WomenOfKabul, (state, [me, second, third]) => {
            lay(state, third, 5, 4)
            spy(state, me, 5)
            spy(state, me, 5)
            spy(state, second, 5)
            spy(state, me, 4)
        })
        buy()
        expect(table.hydrated.tableauCard(5).spies).toHaveLength(1)
        expect(table.hydrated.spySeats(me)).toHaveLength(1)
        expect(table.state.pools?.afghan).toBe(8)
    })

    it('pays every player loyal to the empire it names', () => {
        const { buy, rupees } = news(Headline.OutrageInKabul)
        buy()
        expect(rupees()).toEqual([4, 4, 6])
    })

    it('keeps half of everybody’s rupees until the next Topple, and shares them out evenly', () => {
        const { table, me, buy, rupees } = news(
            Headline.PashtunwaliResurgent,
            (state, [me, second, third]) => {
                state.getPlayerState(me).rupees = 7
                state.getPlayerState(second).rupees = 9
                state.getPlayerState(third).rupees = 1
            }
        )
        buy()
        expect(rupees()).toEqual([4, 5, 1])
        expect(table.state.headlines).toEqual([
            { cardId: Headline.PashtunwaliResurgent, rupees: 7 }
        ])
        table.edit((state) => {
            state.market[0][0] = { cardId: 99, rupees: 0 }
        })
        table.act(me, { type: ActionType.BuyCard, cardId: 99 })
        expect(rupees()).toEqual([6, 7, 3])
        expect(table.state.headlines).toEqual([])
        expect(table.state.discards).toContain(Headline.PashtunwaliResurgent)
    })

    it('Confidence Failure costs everyone half their hand, rounded down', () => {
        const { table, me, second, buy } = news(
            Headline.ConfidenceFailure,
            (state, [me, second, third]) => {
                state.getPlayerState(me).hand = [30]
                state.getPlayerState(second).hand = [31, 32, 33]
                state.getPlayerState(third).hand = [34, 35]
            }
        )
        buy()
        expect(table.active).toBe(second)
        expect(() => table.act(second, { type: ActionType.ShedHand, cardIds: [31, 32] })).toThrow()
        table.act(second, { type: ActionType.ShedHand, cardIds: [32] })
        table.act(table.active, { type: ActionType.ShedHand, cardIds: [35] })
        expect(table.active).toBe(me)
        expect(table.hydrated.players.map((player) => player.hand.length).toSorted()).toEqual([
            1, 1, 2
        ])
    })

    it('closes a region: its units go, its roads and spies stay, and no card of it is played', () => {
        const { table, me, second, buy } = news(
            Headline.PersianIsolationism,
            (state, [me, second]) => {
                lay(state, me, 9)
                spy(state, me, 9)
                state.addTribes(Region.Persia, second, 2)
                state.addArmies(Region.Persia, British, 1)
                state.addRoads(Connection.PersiaHerat, British, 1)
                state.getPlayerState(me).hand = [48, 47]
                lay(state, second, 53)
            }
        )
        buy()
        const { hydrated } = table
        expect(hydrated.tribes(Region.Persia, second)).toBe(0)
        expect(hydrated.armies(Region.Persia, British)).toBe(0)
        expect(hydrated.roads(Connection.PersiaHerat, British)).toBe(1)
        expect(hydrated.spySeats(me)).toHaveLength(1)
        // The last tribe is not eliminated in a campaign, so it costs no political card.
        expect(hydrated.ownerOf(53)?.playerId).toBe(second)
        expect(hydrated.getPlayerState(second).badal).toBe(1)
        expect(() =>
            table.act(me, { type: ActionType.PlayCard, cardId: 48, side: Side.Left })
        ).toThrow('No card of Persia')
        table.act(me, { type: ActionType.PlayCard, cardId: 47, side: Side.Left })
    })

    it('brings no Badal token when nobody bought it', () => {
        const { table, second, lapse } = news(Headline.PersianIsolationism, (state, [, second]) => {
            state.addTribes(Region.Persia, second, 2)
        })
        lapse()
        expect(table.hydrated.tribes(Region.Persia, second)).toBe(0)
        expect(table.hydrated.getPlayerState(second).badal).toBe(0)
    })

    it('Persian Imperialism opens Persia, whose Wazir may place up to three armies', () => {
        const { table, second, buy } = news(Headline.PersianImperialism, (state, [, second]) => {
            state.headlines = [{ cardId: Headline.PersianIsolationism }]
            state.addTribes(Region.Persia, second, 1)
        })
        buy()
        expect(table.state.headlines).toEqual([])
        expect(table.state.pools?.russian).toBe(10)
        expect(table.active).toBe(second)
        expect(() => table.act(second, { type: ActionType.Reinforce, count: 4 })).toThrow()
        table.act(second, { type: ActionType.Reinforce, count: 2 })
        expect(table.hydrated.armies(Region.Persia, Russian)).toBe(2)
        expect(table.state.machineState).toBe(MachineState.Acting)
    })

    it('Famine in India stops taxes and the Wazir in Punjab', () => {
        const { table, me, buy } = news(Headline.FamineInIndia, (state, [me]) => {
            lay(state, me, 56, 25)
            state.addTribes(Region.Punjab, me, 2)
        })
        buy()
        expect(table.state.regime).toBe(Mode.Military)
        expect(() => table.act(me, { type: ActionType.Tax, cardId: 56, takings: [] })).toThrow(
            'famine'
        )
        const units = [{ kind: PieceKind.Tribe, region: Region.Punjab }]
        const consolidate = { type: ActionType.Consolidate, wazir: Region.Punjab, units }
        expect(() => table.act(me, { ...consolidate, cardId: 25 })).toThrow('famine')
    })

    it('Riots in Kabul cost four units there, of its Wazir’s choice', () => {
        const { table, me, third, buy } = news(Headline.RiotsInKabul, (state, [me, , third]) => {
            state.addTribes(Region.Kabul, third, 3)
            state.addTribes(Region.Kabul, me, 1)
            state.addArmies(Region.Kabul, Russian, 1)
            state.addRoads(Connection.KabulHerat, British, 1)
        })
        buy()
        expect(table.active).toBe(third)
        const own = { kind: PieceKind.Tribe, region: Region.Kabul, playerId: third }
        const units = [
            { kind: PieceKind.Tribe, region: Region.Kabul, playerId: me },
            { kind: PieceKind.Army, region: Region.Kabul, empire: Russian },
            { kind: PieceKind.Road, connection: Connection.KabulHerat, empire: British },
            own
        ]
        table.act(third, { type: ActionType.WithdrawUnits, units })
        expect(table.hydrated.tribes(Region.Kabul, third)).toBe(2)
        expect(table.hydrated.tribes(Region.Kabul, me)).toBe(0)
        expect(table.hydrated.roads(Connection.KabulHerat, British)).toBe(0)
    })

    it('Riots in Kabul come to nothing without a Wazir', () => {
        const { table, buy } = news(Headline.RiotsInKabul, (state) => {
            state.addArmies(Region.Kabul, Russian, 1)
        })
        buy()
        expect(table.hydrated.armies(Region.Kabul, Russian)).toBe(1)
        expect(table.state.machineState).toBe(MachineState.Acting)
    })

    it('Bad Weather holds campaigns up until three more Headlines are gone', () => {
        const { table, me, buy } = news(Headline.BadWeather, (state, [me]) => {
            lay(state, me, 25)
            state.addArmies(Region.Kandahar, British, 1)
        })
        buy()
        const march = {
            type: ActionType.Campaign,
            cardId: 25,
            from: Region.Kandahar,
            defender: Russian,
            targets: [{ kind: TargetKind.Army }]
        }
        expect(() => table.act(me, march)).toThrow('Bad weather')
        for (const [index, headline] of [
            Headline.LadySaleCaptured,
            Headline.BenignNeglect,
            Headline.OutrageInKabul
        ].entries()) {
            table.edit((state) => {
                state.turn.actionsLeft = 1
                state.market[0][0] = { cardId: headline, rupees: 0 }
            })
            expect(table.hydrated.headline(Headline.BadWeather)?.left).toBe(3 - index)
            table.act(me, {
                type: ActionType.BuyCard,
                cardId: headline,
                ...(index === 0 ? { sabotaged: true } : {})
            })
        }
        expect(table.hydrated.headline(Headline.BadWeather)).toBeUndefined()
    })

    it('Europe Frustrated costs the first players of Russia and Britain a Patriot or a gift', () => {
        const { table, me, second, buy } = news(
            Headline.EuropeFrustrated,
            (state, [me, second]) => {
                lay(state, second, 12)
                state.getPlayerState(me).gifts = [2, 4]
            }
        )
        buy()
        // The Russian has only one thing to lose, so nobody is asked.
        expect(table.hydrated.getPlayerState(second).tableau).toHaveLength(0)
        expect(table.state.machineState).toBe(MachineState.GivingUp)
        expect(table.active).toBe(me)
        table.act(me, { type: ActionType.GiveUpPiece, piece: { kind: PieceKind.Gift, gift: 4 } })
        expect(table.hydrated.getPlayerState(me).gifts).toEqual([2])
        expect(table.state.machineState).toBe(MachineState.Acting)
    })

    it('Increasing Overhead asks a rupee for each capability, those asleep included', () => {
        const { table, me, second, buy, rupees } = news(
            Headline.IncreasingOverhead,
            (state, [me, second]) => {
                state.getPlayerState(me).capabilities = [
                    { cardId: Capability.Harem, awake: true },
                    { cardId: Capability.Jihad, awake: false },
                    { cardId: Capability.Hiding, awake: true }
                ]
                state.getPlayerState(me).rupees = 2
                state.getPlayerState(second).capabilities = [
                    { cardId: Capability.Propaganda, awake: false }
                ]
                state.getPlayerState(second).rupees = 0
            }
        )
        buy()
        expect(table.active).toBe(me)
        table.act(me, {
            type: ActionType.PayOverhead,
            kept: [Capability.Harem, Capability.Hiding]
        })
        expect(rupees()).toEqual([0, 0, 4])
        const { hydrated } = table
        expect(hydrated.getPlayerState(me).capabilities).toHaveLength(2)
        expect(hydrated.getPlayerState(second).capabilities).toEqual([])
        expect(hydrated.discards).toEqual(
            expect.arrayContaining([Capability.Jihad, Capability.Propaganda])
        )
    })

    it('leaves the trimming of the tableau for after it', () => {
        const { table, me, lapse } = news(Headline.BenignNeglect, (state, [me]) => {
            lay(state, me, 2, 3, 4, 5)
        })
        lapse()
        expect(table.state.regime).toBe(Mode.Economic)
        expect(table.state.machineState).toBe(MachineState.TrimmingTableau)
        expect(table.active).toBe(me)
        expect(table.hydrated.unitTotal(British, UnitKind.Army)).toBe(0)
    })
})

describe('a Headline and the last Topple in the free column', () => {
    const [last, ...gone] = TOPPLES
    const act = Headline.SlaveryAbolitionAct
    // The British and the Russian player are level on points and stars, the Russian a rupee ahead.
    const closing = (...rows: [number, number]) => {
        const { table, me, second, lapse } = news(act, (state, [me, second]) => {
            state.discards.push(...gone)
            rows.forEach((cardId, row) => {
                state.market[row][0] = { cardId, rupees: 0 }
            })
            for (const playerId of [me, second]) state.getPlayerState(playerId).points = 3
            state.getPlayerState(second).rupees = 5
        })
        lapse()
        return { table, me, second }
    }

    it('happens first when it lies in the top row, and can decide the game', () => {
        const { table, me } = closing(act, last)
        expect(table.state.machineState).toBe(MachineState.EndOfGame)
        expect(table.state.winningPlayerIds).toEqual([me])
        expect(table.state.tasks).toEqual([])
    })

    it('comes too late below the Topple', () => {
        const { table, second } = closing(last, act)
        expect(table.state.machineState).toBe(MachineState.EndOfGame)
        expect(table.state.winningPlayerIds).toEqual([second])
    })
})
