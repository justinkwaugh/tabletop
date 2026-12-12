import { Prng } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { LAND_HEX_IDS, Terrain, hex, type HexId, type LandType } from '../components/map.js'
import { NationId } from '../components/nations.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { crewShortfall, forcedSaleBlock, turnKingdomId } from '../model/development.js'
import { EndReason, NationStatus, type HydratedUrGameState } from '../model/gameState.js'
import {
    BuyBlock,
    buyBlock,
    crownAfterGain,
    crownAfterLoss,
    isNationLand,
    saleBlock,
    salePrice
} from '../model/land.js'
import { Table } from '../testing/table.js'
import { HydratedRevolt } from './development.js'

// Each test follows a row of docs/rulings.md.

const bots = () => new Prng({ seed: 3, invocations: 0 })

function playUntil(table: Table, machineState: MachineState): Table {
    return table.playBotUntil(machineState, bots())
}

function freeLand(state: HydratedUrGameState, type: LandType): HexId[] {
    return LAND_HEX_IDS.filter(
        (hexId) =>
            hex(hexId).terrain === type &&
            state.ownerOf(hexId) === undefined &&
            !isNationLand(state, hexId)
    )
}

// Gives a player every free area of a type and returns the ones a single selling action could
// sell together, keeping one area in each state.
function grantSellable(table: Table, playerId: string, type: LandType): HexId[] {
    table.edit((state) => {
        for (const hexId of freeLand(state, type)) state.land[hexId] = { playerId, flipped: false }
    })
    const state = table.hydrated
    const sellable: HexId[] = []
    for (const hexId of LAND_HEX_IDS.filter((id) => state.ownerOf(id) === playerId)) {
        if (hex(hexId).terrain !== type) continue
        if (saleBlock(state, playerId, [...sellable, hexId]) === undefined) sellable.push(hexId)
    }
    return sellable
}

describe('Der after a forest sale', () => {
    it('takes a forest the player could no longer buy (t3649958)', () => {
        const table = playUntil(new Table(3), MachineState.Settlement)
        const owner = table.active
        const kingdomForests = Map.groupBy(
            freeLand(table.hydrated, Terrain.Forest),
            (hexId) => hex(hexId).kingdom
        )
        const pair = [...kingdomForests.values()].find((forests) => forests.length >= 2)
        if (!pair) throw new Error('No state has two free forests')
        const [kept, sold] = pair
        const target = freeLand(table.hydrated, Terrain.Forest).find(
            (hexId) => hexId !== kept && hexId !== sold
        )
        if (!target) throw new Error('No third forest to take')
        table.edit((state) => {
            const der = state.nation(NationId.Der)
            der.status = NationStatus.Independent
            der.ownerPlayerId = owner
            delete der.ownerKingdomId
            state.land[kept] = { playerId: owner, flipped: false }
            state.land[sold] = { playerId: owner, flipped: false }
        })

        table.act(owner, { type: ActionType.SellLand, hexIds: [sold] })
        expect(buyBlock(table.hydrated, owner, target)).toBe(BuyBlock.SoldType)
        table.act(owner, { type: ActionType.UseDer, hexId: target })

        expect(table.hydrated.ownerOf(target)).toBe(owner)
        expect(table.hydrated.nation(NationId.Der).status).toBe(NationStatus.Dissolved)
    })
})

describe('several selling actions in one turn', () => {
    it('drop the price up to three boxes each (t3305806)', () => {
        const single = playUntil(new Table(3), MachineState.Settlement)
        const twice = playUntil(new Table(3), MachineState.Settlement)
        for (const table of [single, twice]) {
            table.edit((state) => {
                state.prices[Terrain.Hills] = 100
            })
        }
        const one = grantSellable(single, single.active, Terrain.Hills).slice(0, 4)
        const two = grantSellable(twice, twice.active, Terrain.Hills).slice(0, 4)
        expect(one).toHaveLength(4)

        single.act(single.active, { type: ActionType.SellLand, hexIds: one })
        const seller = twice.active
        twice.act(seller, { type: ActionType.SellLand, hexIds: two.slice(0, 2) })
        twice.act(seller, { type: ActionType.SellLand, hexIds: two.slice(2) })

        // One action of four drops three boxes, 100 to 76; two actions of two drop four, to 71.
        expect(single.state.prices[Terrain.Hills]).toBe(76)
        expect(twice.state.prices[Terrain.Hills]).toBe(71)
    })
})

// A state's turn whose monarch has no crew and must raise money for one.
function stateTurn(): { table: Table; monarch: string } {
    const table = playUntil(new Table(3), MachineState.StateTurn)
    const kingdomId = turnKingdomId(table.hydrated)
    const monarch = table.active
    expect(table.hydrated.kingdom(kingdomId).monarchId).toBe(monarch)
    const eridu = table.hydrated.nation(NationId.Eridu)
    expect(eridu.ownerKingdomId).not.toBe(kingdomId)
    table.edit((state) => {
        const kingdom = state.kingdom(kingdomId)
        kingdom.crews = []
        kingdom.treasury = 0
    })
    return { table, monarch }
}

describe('a monarch forced to sell for a crew', () => {
    it('may sell in several actions, stopping once the crew is paid for (t3307762)', () => {
        const { table, monarch } = stateTurn()
        const kingdomId = turnKingdomId(table.hydrated)
        // Cheap land, so that the crew takes more than one sale.
        table.edit((state) => {
            state.prices[Terrain.Hills] = 10
            state.prices[Terrain.Desert] = 10
        })
        const outside = (hexId: HexId) => hex(hexId).kingdom !== kingdomId && !hex(hexId).city
        const [hills] = grantSellable(table, monarch, Terrain.Hills).filter(outside)
        const [desert] = grantSellable(table, monarch, Terrain.Desert).filter(outside)
        const first = salePrice(table.hydrated, hills)
        // The purse falls one short of what selling the hills leaves to pay.
        table.edit((state) => {
            state.getPlayerState(monarch).money = 0
            state.getPlayerState(monarch).money = crewShortfall(state, kingdomId) - first - 1
        })
        expect(forcedSaleBlock(table.hydrated, kingdomId, [hills, desert])).toBeDefined()

        table.act(monarch, { type: ActionType.SellLand, hexIds: [hills] })
        expect(crewShortfall(table.hydrated, kingdomId)).toBe(1)
        table.act(monarch, { type: ActionType.SellLand, hexIds: [desert] })

        expect(crewShortfall(table.hydrated, kingdomId)).toBe(0)
        expect(forcedSaleBlock(table.hydrated, kingdomId, [hills])).toBe(
            'The crew can be paid for without selling land'
        )
    })
})

describe('a revolution', () => {
    it('ends the game after the same round’s rainy season (2003 rules; 2e 5.5, 7)', () => {
        const { table, monarch } = stateTurn()
        const kingdomId = turnKingdomId(table.hydrated)
        const [heir] = table.state.players
            .map((player) => player.playerId)
            .filter((id) => id !== monarch)
        // The monarch keeps one area, the state's only settled land, so has nothing to sell.
        table.edit((state) => {
            const [kept] = LAND_HEX_IDS.filter(
                (hexId) => hex(hexId).kingdom === kingdomId && state.ownerOf(hexId) === monarch
            )
            for (const hexId of LAND_HEX_IDS) {
                const owner = state.ownerOf(hexId)
                if (hex(hexId).kingdom === kingdomId) {
                    if (hexId !== kept && owner !== undefined) delete state.land[hexId]
                } else if (owner === monarch) {
                    state.land[hexId] = { playerId: heir, flipped: false }
                }
            }
            state.getPlayerState(monarch).money = 0
            for (const kingdom of state.kingdoms) {
                if (kingdom.id === kingdomId) continue
                crownAfterGain(state, kingdom.id, heir)
                crownAfterLoss(state, kingdom.id)
            }
        })
        expect(HydratedRevolt.mustRevolt(table.hydrated, monarch)).toBe(true)
        const round = table.state.rounds.series.length

        table.act(monarch, { type: ActionType.Revolt })
        const random = bots()
        for (let step = 0; step < 2000 && table.state.result === undefined; step++) {
            table.playBot(random)
        }

        expect(table.state.rounds.series).toHaveLength(round)
        expect(table.state.endReasons).toContain(EndReason.Revolution)
    })
})
