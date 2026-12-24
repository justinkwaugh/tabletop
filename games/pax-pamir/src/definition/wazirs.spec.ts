import { describe, expect, it } from 'vitest'
import { Empire } from '../components/empires.js'
import { Mode, SpecialAction } from '../components/modes.js'
import { Connection, Region } from '../components/regions.js'
import { PieceKind, Side, SpyPost } from '../model/pieces.js'
import { availableSpecials } from '../model/specials.js'
import { wazirProblem, wazirsOf } from '../model/wazirs.js'
import { lay, openTable, spy } from '../testing/position.js'
import type { Table } from '../testing/table.js'
import { ActionType } from './actions.js'
import { KHYBER_KNIVES, KhyberKnives } from './gameConfig.js'
import { MachineState } from './states.js'

const { British, Russian } = Empire
const config = { [KHYBER_KNIVES]: KhyberKnives.Wazirs }

// Ghaem Magham Farahani, three stars in Persia, and Claude Wade, two there.
const THREE_STARS = 4
const TWO_STARS = 3

// The first player rules a region and has two cards that can act.
function ruling(region: Region, { regime = Mode.Military, rupees = 12 } = {}) {
    const table = openTable([British, Russian], { config, regime })
    const [me, other] = table.state.turnManager.turnOrder
    table.edit((state) => {
        state.addTribes(region, me, 1)
        lay(state, me, THREE_STARS, TWO_STARS)
        state.getPlayerState(me).rupees = rupees
    })
    return { table, me, other }
}

function lent(table: Table, playerId: string) {
    return availableSpecials(table.hydrated, playerId).filter(({ wazir }) => wazir !== undefined)
}

const tribe = (region: Region) => ({ kind: PieceKind.Tribe, region })
const army = (region: Region) => ({ kind: PieceKind.Army, region })

describe('holding a Wazir', () => {
    it('goes with the rule of the region, and nobody holds one without a ruler', () => {
        const { table, me, other } = ruling(Region.Punjab)
        const held = (playerId: string) =>
            wazirsOf(table.hydrated, playerId).map(({ region }) => region)
        expect(held(me)).toEqual([Region.Punjab])
        table.edit((state) => state.addArmies(Region.Punjab, Russian, 1))
        table.edit((state) => state.addTribes(Region.Punjab, other, 1))
        expect(held(me)).toEqual([])
        expect(held(other)).toEqual([Region.Punjab])
        table.edit((state) => {
            state.addArmies(Region.Punjab, Russian, -1)
            state.addTribes(Region.Punjab, other, -1)
            state.addTribes(Region.Punjab, me, -1)
        })
        expect([...held(me), ...held(other)]).toEqual([])
    })

    it('is not part of the base game', () => {
        const table = openTable([British, Russian])
        const [me] = table.state.turnManager.turnOrder
        table.edit((state) => {
            state.addTribes(Region.Punjab, me, 1)
            lay(state, me, THREE_STARS)
        })
        expect(table.state.wazirs).toBeUndefined()
        expect(lent(table, me)).toEqual([])
    })

    it('lends its two actions to every card that has not acted', () => {
        const { table, me } = ruling(Region.Transcaspian)
        expect(lent(table, me)).toEqual(
            [THREE_STARS, TWO_STARS].flatMap((cardId) =>
                [SpecialAction.Consolidate, SpecialAction.Campaign].map((action) => ({
                    cardId,
                    action,
                    wazir: Region.Transcaspian
                }))
            )
        )
    })
})

describe('Consolidate', () => {
    it('places any mix of units for two rupees each, and uses up the card and the Wazir', () => {
        const { table, me, other } = ruling(Region.Punjab)
        const mystic = 1
        table.edit((state) => lay(state, other, mystic))
        table.act(me, {
            type: ActionType.Consolidate,
            cardId: THREE_STARS,
            wazir: Region.Punjab,
            units: [
                army(Region.Punjab),
                { kind: PieceKind.Road, connection: Connection.KabulPunjab },
                { kind: PieceKind.Spy, cardId: mystic, post: SpyPost.Card }
            ]
        })
        const state = table.hydrated
        expect(state.armies(Region.Punjab, British)).toBe(1)
        expect(state.roads(Connection.KabulPunjab, British)).toBe(1)
        expect(state.tableauCard(mystic).spies).toEqual([{ playerId: me, post: SpyPost.Card }])
        expect(state.getPlayerState(me).rupees).toBe(6)
        expect(state.market.flat().filter((card) => card?.rupees === 1)).toHaveLength(6)
        expect(state.turn.actionsLeft).toBe(1)
        expect(state.turn.used).toEqual([THREE_STARS])
        expect(lent(table, me)).toEqual([])
    })

    it('is held to the stars of the host, the rupees and the region', () => {
        const { table, me, other } = ruling(Region.Punjab, { rupees: 5 })
        const buy = (cardId: number, units: object[]) => () =>
            table.act(me, {
                type: ActionType.Consolidate,
                cardId,
                wazir: Region.Punjab,
                units
            })
        const here = tribe(Region.Punjab)
        expect(buy(TWO_STARS, [here, here, here])).toThrow('more units')
        expect(buy(THREE_STARS, [here, here, here])).toThrow('6 rupees')
        expect(buy(THREE_STARS, [tribe(Region.Kabul)])).toThrow('region of the Wazir')
        expect(
            buy(THREE_STARS, [{ kind: PieceKind.Road, connection: Connection.PersiaHerat }])
        ).toThrow('region of the Wazir')
        table.edit((state) => lay(state, other, 1))
        expect(
            buy(THREE_STARS, [{ kind: PieceKind.Spy, cardId: 1, post: SpyPost.Patriot }])
        ).toThrow('region of the Wazir')
        expect(buy(THREE_STARS, [])).toThrow()
    })

    it('is free under Political Fragmentation', () => {
        const { table, me } = ruling(Region.Punjab, { regime: Mode.Political })
        table.act(me, {
            type: ActionType.Consolidate,
            cardId: THREE_STARS,
            wazir: Region.Punjab,
            units: [tribe(Region.Punjab)],
            payeeId: 14
        })
        expect(table.hydrated.turn.actionsLeft).toBe(2)
        expect(table.hydrated.turn.taken).toBe(1)
    })

    it('moves units from elsewhere once the supply is empty', () => {
        const { table, me } = ruling(Region.Punjab)
        table.edit((state) => state.addTribes(Region.Herat, me, 8))
        table.act(me, {
            type: ActionType.Consolidate,
            cardId: THREE_STARS,
            wazir: Region.Punjab,
            units: [tribe(Region.Punjab), tribe(Region.Punjab), tribe(Region.Punjab)]
        })
        expect(table.state.machineState).toBe(MachineState.PlacingUnits)
        expect(table.hydrated.tribes(Region.Punjab, me)).toBe(2)
        table.act(me, { type: ActionType.PlaceUnit, moved: tribe(Region.Herat) })
        expect(table.hydrated.tribes(Region.Punjab, me)).toBe(3)
        // One may be left where it is instead.
        table.act(me, { type: ActionType.PlaceUnit, moved: tribe(Region.Punjab) })
        expect(table.hydrated.tribes(Region.Punjab, me)).toBe(3)
        expect(table.hydrated.tribes(Region.Herat, me)).toBe(7)
        expect(table.state.machineState).toBe(MachineState.Acting)
    })
})

describe('Regime Change', () => {
    it('sets the regime of the Wazir for six rupees', () => {
        const { table, me } = ruling(Region.Punjab)
        table.act(me, {
            type: ActionType.ChangeRegime,
            cardId: TWO_STARS,
            wazir: Region.Punjab
        })
        expect(table.state.regime).toBe(Mode.Economic)
        expect(table.hydrated.getPlayerState(me).rupees).toBe(6)
        expect(table.state.turn.actionsLeft).toBe(1)
    })

    it('needs another regime and the rupees', () => {
        const same = ruling(Region.Punjab, { regime: Mode.Economic })
        const problem = wazirProblem(
            same.table.hydrated,
            same.me,
            Region.Punjab,
            SpecialAction.RegimeChange
        )
        expect(problem).toBe('That is the regime already')
        const poor = ruling(Region.Punjab, { rupees: 5 })
        expect(lent(poor.table, poor.me).map(({ action }) => action)).toEqual([
            SpecialAction.Consolidate,
            SpecialAction.Consolidate
        ])
    })
})

describe('the actions a Wazir shares with cards', () => {
    it('travels at the rank of the host', () => {
        const { table, me } = ruling(Region.Kandahar)
        table.edit((state) => {
            lay(state, me, 1)
            spy(state, me, THREE_STARS)
        })
        table.act(me, {
            type: ActionType.Travel,
            cardId: TWO_STARS,
            wazir: Region.Kandahar,
            legs: [
                {
                    from: { cardId: THREE_STARS, post: SpyPost.Card },
                    to: { cardId: 1, post: SpyPost.Card }
                }
            ]
        })
        expect(table.hydrated.tableauCard(1).spies).toHaveLength(1)
        expect(table.state.wazirs?.find(({ hostId }) => hostId !== undefined)).toEqual({
            region: Region.Kandahar,
            hostId: TWO_STARS
        })
    })

    it('campaigns with a card that has no Campaign of its own', () => {
        const { table, me } = ruling(Region.Transcaspian)
        table.edit((state) => {
            state.addArmies(Region.Transcaspian, British, 1)
            state.addRoads(Connection.TranscaspianHerat, British, 1)
        })
        const march = { from: Region.Transcaspian, to: Region.Herat, armies: 1 }
        const campaign = { type: ActionType.Campaign, cardId: TWO_STARS, ...march }
        expect(() => table.act(me, campaign)).toThrow('no such action')
        table.act(me, { ...campaign, wazir: Region.Transcaspian })
        expect(table.hydrated.armies(Region.Herat, British)).toBe(1)
    })

    it('acts once a turn, and is free again the next', () => {
        const { table, me, other } = ruling(Region.Kandahar)
        const travel = { type: ActionType.Travel, wazir: Region.Kandahar, legs: [] }
        table.act(me, { ...travel, cardId: TWO_STARS })
        expect(() => table.act(me, { ...travel, cardId: THREE_STARS })).toThrow('already acted')
        table.edit((state) => state.getPlayerState(me).hand.push(12))
        table.act(me, { type: ActionType.PlayCard, cardId: 12, side: Side.Left })
        while (table.active === me && table.state.machineState === MachineState.PlacingUnits) {
            table.act(me, {
                type: ActionType.PlaceUnit,
                connection: Connection.KabulKandahar
            })
        }
        table.act(me, { type: ActionType.EndTurn })
        expect(table.active).toBe(other)
        expect(table.state.wazirs?.every(({ hostId }) => hostId === undefined)).toBe(true)
    })
})
