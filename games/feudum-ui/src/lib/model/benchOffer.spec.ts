import {
    ruleFarm,
    setBarn,
    setBeads,
    setCarts,
    setJourneyman,
    setMarket,
    setMaster,
    setPawns,
    setRowMarkers,
    setScrolls,
    StandingSpace
} from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { afterEach, describe, expect, it } from 'vitest'
import { knightRows, type GuildFunctionName, type GuildId, type SpaceId } from '@tabletop/feudum'
import {
    type GuildArrange,
    type GuildTable,
    guildTable,
    benchSeatOf,
    benchGoods
} from '$lib/testing/guildTable.js'
import { emptySpace } from '$lib/testing/turnTable.js'
import type { FeudumHost } from '$lib/testing/sessionHarness.js'
import {
    benchOffer,
    feastBenchSource,
    guildBenchSource,
    paramsOf,
    type BenchItem,
    type BenchOffer,
    type BenchPick,
    type BenchPresser,
    type BenchSource,
    type BenchStages
} from './benchOffer.js'
import { benchViewOf } from './benchView.js'
import { farmTradeOf } from './farmTrade.js'

const R1C1 = 'guild.noble.scroll.r1c1'
const R1C2 = 'guild.noble.scroll.r1c2'

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
})

async function table(arrange: GuildArrange): Promise<GuildTable> {
    const turn = await guildTable(arrange)
    host = turn.host
    flushSync()
    return turn
}

function presser(): BenchPresser & { readonly pressed: unknown[] } {
    const pressed: unknown[] = []
    const record = (value: unknown) => {
        pressed.push(value)
    }
    return {
        pressed,
        picks: record,
        count: record
    }
}

function offerOf(
    turn: GuildTable,
    guildId: GuildId,
    fn: GuildFunctionName,
    stages: BenchStages = { picks: [] }
): BenchOffer {
    const seat = benchSeatOf(turn)
    return benchOffer(seat, guildBenchSource(seat, guildId, fn), stages, presser())
}

function item(offer: BenchOffer, label: string | RegExp): BenchItem {
    const found = offer.items.find((row) =>
        typeof label === 'string' ? row.label === label : label.test(row.label)
    )
    if (!found) {
        throw new Error(`No item ${String(label)} in ${offer.items.map((row) => row.label).join()}`)
    }
    return found
}

describe('R-4.6.1 what the bench lights', () => {
    it('R-4.6.4 lights each barn good by kind, the barn left and the market right', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 2, wood: 1 })
        })
        const offer = offerOf(turn, 'merchant', 'pull')
        expect(offer.title).toBe('Merchant pull')
        expect(offer.areas).toEqual(['farmer', 'merchant'])
        expect(offer.line).toBe('Move up to 3')
        expect(offer.items.map(({ label, role }) => [label, role])).toEqual([
            ['Iron', 'lit'],
            ['Wood', 'lit']
        ])
    })

    it('R-4.6.1 a good past what its bin holds, the picks holding its room, dims with no line and no press', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 3, wood: 1 })
            setMarket(state, { iron: 3 })
        })
        const offer = offerOf(turn, 'merchant', 'pull', { picks: benchGoods('iron') })
        const iron = item(offer, 'Iron')
        expect(iron.role).toBe('dimmed')
        expect(iron.spent).toBe(true)
        expect(iron.refusal).toBeUndefined()
        expect(iron.press).toBeUndefined()
        expect(item(offer, 'Wood').role).toBe('lit')
    })

    it('R-4.6.1 a press hands the press’s picks to the draft', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 2 })
        })
        const seat = benchSeatOf(turn)
        const press = presser()
        const offer = benchOffer(
            seat,
            guildBenchSource(seat, 'merchant', 'pull'),
            { picks: benchGoods('iron') },
            press
        )
        const iron = item(offer, 'Iron')
        expect(iron.role).toBe('picked')
        iron.press?.()
        expect(press.pressed).toEqual([benchGoods('iron', 'iron')])
    })

    it('R-4.6.1 the inputs read from the stages: picks by kind, in press order', () => {
        const stages: BenchStages = {
            picks: [
                { kind: 'row', row: 'knight-row-3' },
                { kind: 'scroll', spaceId: R1C1 },
                { kind: 'row', row: 'knight-row-1' }
            ],
            count: 'columns'
        }
        expect(paramsOf(stages)).toEqual({
            knightRows: ['knight-row-3', 'knight-row-1'],
            scrollSpaces: [R1C1],
            count: 'columns'
        })
    })
})

describe('R-4.6.1 ghosts: each pick at its destination', () => {
    it('R-4.6.4 S41 a good lands in its bin’s next space', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 2, wood: 1 })
            setMarket(state, { iron: 1 })
        })
        expect(
            offerOf(turn, 'merchant', 'pull', { picks: benchGoods('iron', 'wood') }).ghosts
        ).toEqual([
            { item: 'good:iron', at: 'guild.merchant.space.iron-2' },
            { item: 'good:wood', at: 'guild.merchant.space.wood-1' }
        ])
    })

    it('R-4.6.5 a Farmer push’s goods land the same way', async () => {
        const turn = await table((state, { seat }) => {
            setMaster(state, seat, 'farmer')
            setBarn(state, { food: 1 })
        })
        expect(offerOf(turn, 'farmer', 'push', { picks: benchGoods('food') }).ghosts).toEqual([
            { item: 'good:food', at: 'guild.merchant.space.food-1' }
        ])
    })

    it('R-4.6.5 a Merchant push’s goods go from the market to their carts', async () => {
        const turn = await table((state, { seat }) => {
            setMaster(state, seat, 'merchant')
            setMarket(state, { wood: 1 })
        })
        const [ghost] = offerOf(turn, 'merchant', 'push', { picks: benchGoods('wood') }).ghosts
        expect(ghost?.at).toMatch(/^guild\.alchemist\./)
    })

    it('R-4.6.5, R-4.6.6 S43 a krud barrel fills every Knight row; a ship goes to the vessel space', async () => {
        const turn = await table((state, { seat }) => {
            setMaster(state, seat, 'alchemist')
            setCarts(state, { wood: 3, iron: 3, food: 3, sulfur: 3, saltpeter: 3 })
        })
        const offer = offerOf(turn, 'alchemist', 'push', {
            picks: [
                { kind: 'invention', invention: 'ship' },
                { kind: 'invention', invention: 'krud-barrel' }
            ]
        })
        const rows = knightRows(turn.session.gameState)
        expect(offer.ghosts.filter(({ item: ghost }) => ghost === 'invention:ship')).toEqual([
            { item: 'invention:ship', at: 'vessel-space' }
        ])
        expect(offer.ghosts.filter(({ item: ghost }) => ghost === 'invention:krud-barrel')).toEqual(
            rows.map(({ rowId }) => ({
                item: 'invention:krud-barrel',
                at: `knight-row:${rowId}`,
                count: 1
            }))
        )
    })

    it('R-5-H1 S45 a marker’s ghost names its scroll space; no seal is named', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'noble', other)
            setRowMarkers(state, [1, 1])
        })
        const offer = offerOf(turn, 'noble', 'pull', {
            picks: [
                { kind: 'row', row: 'knight-row-1' },
                { kind: 'scroll', spaceId: R1C1 }
            ]
        })
        expect(offer.ghosts).toEqual([{ item: 'row:knight-row-1', at: R1C1 }])
    })
})

describe('R-4.6.1, R-4.7 the result line comes from the preview', () => {
    it('R-4.6.4 S41 a pull at its threshold: points, writs, the lines completed', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 2, wood: 1 })
            setMarket(state, { saltpeter: 3, sulfur: 3, iron: 1, wood: 3, food: 3 })
        })
        const { result } = offerOf(turn, 'merchant', 'pull', {
            picks: benchGoods('iron', 'iron', 'wood')
        })
        expect(result?.line).toBe("3 vp · 2 writs, keep 1 · can't be undone")
        expect(result?.moved).toBe('3 goods · 1 row, 2 columns')
    })

    it('R-4.6.4 S42 a pull that completes nothing', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 1 })
        })
        const { result } = offerOf(turn, 'merchant', 'pull', { picks: benchGoods('iron') })
        expect(result?.line).toBe('0 vp · no writ')
        expect(result?.moved).toBe('1 good')
    })

    it('R-4.6.5 a Farmer push shows the purse’s split', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, other, 'farmer', seat)
            setBarn(state, { iron: 1 })
            state.supply.shillings -= 3
            state.guilds.farmer.purse = 3
        })
        const { result } = offerOf(turn, 'farmer', 'push', { picks: benchGoods('iron') })
        expect(result?.split).toBe(`2s to you, 1s to ${turn.session.getPlayerName(turn.other)}`)
    })

    it('R-4.6.5, R-4.7 a scoring push says its reeve points', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, other, 'farmer', seat)
            setBarn(state, { saltpeter: 1, sulfur: 1, iron: 1 })
            setMarket(state, { saltpeter: 3, sulfur: 3, iron: 3, wood: 4, food: 4 })
            const { master } = state.guilds.tracks.farmer
            if (master) {
                master.reeve = true
            }
        })
        const { result } = offerOf(turn, 'farmer', 'push', {
            picks: [
                { kind: 'good', good: 'saltpeter' },
                { kind: 'good', good: 'sulfur' },
                { kind: 'good', good: 'iron' }
            ]
        })
        expect(result?.line).toBe('6 vp')
        expect(result?.reeve).toBe('+1 vp reeve')
    })

    it('R-4.7-H1 a push below a threshold still says its reeve points', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, other, 'farmer', seat)
            setBarn(state, { iron: 1 })
            const { master } = state.guilds.tracks.farmer
            if (master) {
                master.reeve = true
            }
        })
        const { result } = offerOf(turn, 'farmer', 'push', { picks: benchGoods('iron') })
        expect(result?.line).toBe('0 vp')
        expect(result?.reeve).toBe('+1 vp reeve')
    })

    it('R-4.6-H2 a draw of two beads gives both ends', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'farmer', other)
            setBeads(state, { rosary: [5, 2], chickens: [] })
        })
        const { result, items } = offerOf(turn, 'farmer', 'pull')
        expect(items).toEqual([])
        expect(result?.line).toMatch(/^0 to 3 vp · 2 writs, keep 1 · can't be undone$/)
    })
})

describe('R-4.6.1 the count toggle', () => {
    async function pushBoth() {
        return await table((state, { seat }) => {
            setMaster(state, seat, 'farmer')
            setBarn(state, { iron: 2, wood: 1 })
            setMarket(state, { saltpeter: 3, sulfur: 3, iron: 1, wood: 3, food: 3 })
        })
    }

    it('R-4.6.5 Farmer push: both completed, the higher preselected, and each sets the count', async () => {
        const turn = await pushBoth()
        const seat = benchSeatOf(turn)
        const press = presser()
        const { count } = benchOffer(
            seat,
            guildBenchSource(seat, 'farmer', 'push'),
            { picks: benchGoods('iron', 'iron', 'wood'), count: 'columns' },
            press
        )
        expect(count?.map(({ label, picked }) => [label, picked])).toEqual([
            ['Rows (1)', false],
            ['Columns (2)', true]
        ])
        count?.[0].press?.()
        expect(press.pressed).toEqual(['rows'])
    })

    it('R-4.6.5 the points follow the count staged', async () => {
        const turn = await pushBoth()
        const rows = offerOf(turn, 'farmer', 'push', {
            picks: benchGoods('iron', 'iron', 'wood'),
            count: 'rows'
        })
        const columns = offerOf(turn, 'farmer', 'push', {
            picks: benchGoods('iron', 'iron', 'wood'),
            count: 'columns'
        })
        expect(rows.result?.line).toBe('4 vp')
        expect(columns.result?.line).toBe('5 vp')
    })

    it('R-4.6.4 S41 Merchant pull has nothing to set: the higher shows, with no press', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 2, wood: 1 })
            setMarket(state, { saltpeter: 3, sulfur: 3, iron: 1, wood: 3, food: 3 })
        })
        const { count } = offerOf(turn, 'merchant', 'pull', {
            picks: benchGoods('iron', 'iron', 'wood')
        })
        expect(count?.map(({ label, picked }) => [label, picked])).toEqual([
            ['Rows (1)', false],
            ['Columns (2)', true]
        ])
        expect(count?.every(({ press }) => press === undefined)).toBe(true)
    })

    it('R-4.6.1 one count completed: no toggle', async () => {
        const turn = await table((state, { seat }) => {
            setMaster(state, seat, 'farmer')
            setBarn(state, { iron: 1 })
            setMarket(state, { iron: 3 })
        })
        expect(offerOf(turn, 'farmer', 'push', { picks: benchGoods('iron') }).count).toBeUndefined()
    })
})

describe('R-4.6-H5 fewer than stated', () => {
    it('R-4.6-H5 a move takes as many as fit: short of them the logic’s line stands', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
            setBarn(state, { iron: 2 })
        })
        const one = offerOf(turn, 'merchant', 'pull', { picks: benchGoods('iron') })
        expect(one.line).toBe('Move up to 3')
        expect(one.primary).toEqual({ label: 'Move 1 good', enabled: false })
        expect(one.refused).toBe('2 goods fit: move them all.')
        expect(
            offerOf(turn, 'merchant', 'pull', { picks: benchGoods('iron', 'iron') }).primary
        ).toEqual({ label: 'Move 2 goods', enabled: true })
    })
})

describe('R-4.6 per guild and function', () => {
    it('R-4.6.5 Alchemist push: recipes as notes, the barrel’s at this push’s price', async () => {
        const turn = await table((state, { seat }) => {
            setMaster(state, seat, 'alchemist')
            setCarts(state, { wood: 3, iron: 3, food: 3, sulfur: 3, saltpeter: 3 })
        })
        const offer = offerOf(turn, 'alchemist', 'push')
        expect(offer.line).toBe('Invent up to 3')
        const first = item(offer, 'Krud barrel').note?.label
        const second = item(
            offerOf(turn, 'alchemist', 'push', {
                picks: [{ kind: 'invention', invention: 'krud-barrel' }]
            }),
            'Krud barrel'
        ).note?.label
        expect(first).toBeTruthy()
        expect(second).not.toBe(first)
    })

    it('R-4.6.4 Knight pull: one invention, a second replaces it', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'knight', other)
            setCarts(state, { wood: 3, iron: 3, food: 3, sulfur: 3, saltpeter: 3 })
        })
        const seat = benchSeatOf(turn)
        const press = presser()
        const offer = benchOffer(
            seat,
            guildBenchSource(seat, 'knight', 'pull'),
            { picks: [{ kind: 'invention', invention: 'ship' }] },
            press
        )
        item(offer, 'Krud barrel').press?.()
        expect(press.pressed).toEqual([[{ kind: 'invention', invention: 'krud-barrel' }]])
    })

    it('R-4.6.5 S45 Knight push: rows of different colours, then as many empty scrolls', async () => {
        const turn = await table((state, { seat }) => {
            setMaster(state, seat, 'knight')
            setRowMarkers(state, [1, 1, 1])
        })
        const none = offerOf(turn, 'knight', 'push')
        expect(none.line).toBe('Move up to 3')
        expect(none.items.some(({ id }) => id.endsWith('r1c1'))).toBe(false)

        const one = offerOf(turn, 'knight', 'push', {
            picks: [{ kind: 'row', row: 'knight-row-1' }]
        })
        expect(item(one, /r1c1$/).role).toBe('lit')
        expect(one.primary?.enabled).toBe(false)
        const used = one.items.find(({ id }) => id === 'row:knight-row-1')
        expect(used?.role).toBe('picked')
        expect(used?.press).toBeUndefined()
    })

    it('R-4.6.5 Noble push: two seals, a flip of unseen values', async () => {
        const turn = await table((state, { seat }) => {
            setMaster(state, seat, 'noble')
            setScrolls(state, [R1C1, R1C2])
        })
        const scrolls: BenchPick[] = [
            { kind: 'scroll', spaceId: R1C1 },
            { kind: 'scroll', spaceId: R1C2 }
        ]
        const offer = offerOf(turn, 'noble', 'push', { picks: scrolls })
        expect(offer.primary).toEqual({ label: "Flip 2 seals · can't be undone", enabled: true })
        expect(offer.result?.line).toMatch(/can't be undone$/)
    })

    it('R-4.6.5, R-4.6-H5 Noble push with one seal on the scrolls: the line states 1 flip, not 2', async () => {
        const turn = await table((state, { seat }) => {
            setMaster(state, seat, 'noble')
            setScrolls(state, [R1C1])
        })
        const offer = offerOf(turn, 'noble', 'push', { picks: [{ kind: 'scroll', spaceId: R1C1 }] })
        expect(offer.line).toBe('Flip 1 seal')
        expect(offer.primary).toEqual({ label: "Flip 1 seal · can't be undone", enabled: true })
    })

    it('R-4.6.4 Monk pull: one seal, "Flip"', async () => {
        const turn = await table((state, { seat, other }) => {
            setJourneyman(state, seat, 'monk', other)
            setScrolls(state, [R1C1, R1C2])
        })
        const offer = offerOf(turn, 'monk', 'pull', {
            picks: [{ kind: 'scroll', spaceId: R1C2 }]
        })
        expect(offer.primary).toEqual({ label: "Flip · can't be undone", enabled: true })
    })

    it('R-4.6.5 Monk push: nothing to pick, "Draw a bead", the coffer’s split', async () => {
        const turn = await table((state, { seat }) => {
            setMaster(state, seat, 'monk')
            setBeads(state, { rosary: [5, 2], chickens: [] })
            state.supply.shillings -= 2
            state.guilds.monk.coffer = 2
        })
        const offer = offerOf(turn, 'monk', 'push')
        expect(offer.items).toEqual([])
        expect(offer.primary?.label).toBe("Draw a bead · can't be undone")
        expect(offer.result?.split).toBe('1s to you, 1s stay in the coffer')
    })
})

describe('R-4.6.3 the Farmer trade, from the map', () => {
    it('R-4.6.3 the ruled farms with goods, each with what it sends', async () => {
        let farm: SpaceId = StandingSpace
        const turn = await table((state, { seat }) => {
            farm = ruleFarm(state, seat, emptySpace(state, 'farm'), { food: 2, wood: 2 })
        })
        const view = farmTradeOf(benchSeatOf(turn))
        expect(view.farms).toEqual([
            {
                spaceId: farm,
                sent: 4,
                goods: [
                    { good: 'wood', count: 2 },
                    { good: 'food', count: 2 }
                ]
            }
        ])
        expect(view.rewards).toEqual([])
    })

    it('R-4.6.3 a farm staged: every split of its rewards into food and shillings', async () => {
        let farm: SpaceId = StandingSpace
        const turn = await table((state, { seat }) => {
            farm = ruleFarm(state, seat, emptySpace(state, 'farm'), { food: 4 })
        })
        const view = farmTradeOf(benchSeatOf(turn), farm)
        expect(view.farms).toEqual([])
        expect(view.rewards).toEqual([
            { takeFood: 0, food: 0, shillings: 2 },
            { takeFood: 1, food: 1, shillings: 1 },
            { takeFood: 2, food: 2, shillings: 0 }
        ])
        expect(farmTradeOf(benchSeatOf(turn), farm, 1).params).toEqual({
            farmSpaceId: farm,
            takeFood: 1
        })
    })

    it('R-1.1-H2 food past what the haversack holds is refused', async () => {
        let farm: SpaceId = StandingSpace
        const turn = await table((state, { seat, other }) => {
            farm = ruleFarm(state, seat, emptySpace(state, 'farm'), { wood: 4 })
            state.getPlayerState(other).goods.food += state.supply.haversack.food - 1
            state.supply.haversack.food = 1
        })
        const { rewards } = farmTradeOf(benchSeatOf(turn), farm)
        expect(rewards.map(({ takeFood, refusal }) => [takeFood, refusal])).toEqual([
            [0, undefined],
            [1, undefined],
            [2, 'The haversack holds 1 food.']
        ])
    })
})

describe('R-3.16.3 S47 a Feast’s bench', () => {
    function feastOffer(
        turn: GuildTable,
        guildId: GuildId,
        stages: BenchStages = { picks: [] }
    ): BenchOffer {
        const seat = benchSeatOf(turn)
        const source: BenchSource | undefined = feastBenchSource(seat, {
            spaceId: StandingSpace,
            opponentId: turn.other,
            guildId
        })
        if (!source) {
            throw new Error('The opponent holds a rank')
        }
        return benchOffer(seat, source, stages, presser())
    }

    it('R-3.16.3, R-3.16-H2 the result line names the feast’s vp and no reeve', async () => {
        const turn = await table((state, { seat, other }) => {
            setMaster(state, other, 'merchant')
            setPawns(state, seat, ['knight'])
            setMarket(state, { wood: 1 })
            state.supply.haversack.sulfur -= 1
            state.getPlayerState(seat).barrel = 1
        })
        const offer = feastOffer(turn, 'merchant', { picks: benchGoods('wood') })
        expect(offer.title).toBe('Merchant push')
        expect(offer.result?.line).toContain('+3 vp feast')
        expect(offer.result?.reeve).toBeUndefined()
        expect(JSON.stringify(offer.result)).not.toContain('reeve')
    })

    it('R-4.6.4 an Alchemist pull’s market goods stand on the Merchant’s area and land in the Alchemist’s carts', async () => {
        const turn = await table((state, { seat, other, third }) => {
            setJourneyman(state, other, 'alchemist', third)
            setPawns(state, seat, ['knight'])
            setMarket(state, { wood: 1, food: 1 })
        })
        const offer = feastOffer(turn, 'alchemist', { picks: benchGoods('wood') })
        expect(offer.title).toBe('Alchemist pull')
        const view = benchViewOf(offer, turn.session.gameState, turn.seat)
        const [merchant, alchemist] = view.areas
        expect(merchant?.guild).toBe('merchant')
        expect(merchant?.placed.map(({ item }) => item.id)).toEqual(['good:wood', 'good:food'])
        expect(alchemist?.guild).toBe('alchemist')
        expect(alchemist?.placed).toEqual([])
        expect(alchemist?.ghosts.map(({ at }) => at)).toEqual([
            expect.stringMatching(/^guild\.alchemist\./)
        ])
    })

    it('R-3.16.3 no rank, no bench', async () => {
        const turn = await table(() => {})
        const seat = benchSeatOf(turn)
        expect(
            feastBenchSource(seat, {
                spaceId: StandingSpace,
                opponentId: turn.other,
                guildId: 'merchant'
            })
        ).toBeUndefined()
    })
})
