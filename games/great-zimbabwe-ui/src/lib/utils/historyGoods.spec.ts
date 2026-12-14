import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { RecordedHistory, type GameAction } from '@tabletop/common'
import {
    ZimbabweRuntime,
    cellsOf,
    isRaiseMonument,
    type ZimbabweGameState
} from '@tabletop/great-zimbabwe'
import { squareCentre } from './geometry.js'
import { historyGoods } from './historyGoods.js'

const file = new URL('../../scenarios/game-end.json', import.meta.url)
const scenario: { state: ZimbabweGameState; actions: GameAction[] } = JSON.parse(
    readFileSync(file, 'utf8')
)
const history = new RecordedHistory(scenario.state, scenario.actions)
const raises = scenario.actions.filter(isRaiseMonument)

describe('the goods of a ritual in the history', () => {
    it('are each traced from the monument, on the map as it stood once it was raised', () => {
        expect(raises.length).toBeGreaterThan(5)
        let hubs = 0
        let inputs = 0
        for (const raise of raises) {
            const state = ZimbabweRuntime.hydrator.hydrateState(history.after(raise.id))
            const goods = historyGoods(raise, state)
            expect(goods).toHaveLength(raise.goods.length)
            goods.forEach((traced, index) => {
                const good = raise.goods[index]
                const { delivery, lines, pieces } = traced
                expect(delivery).toEqual(raise.metadata?.deliveries[index])
                const passed = [...delivery.hubs, ...delivery.inputHubs]
                hubs += passed.length
                inputs += good.input ? 1 : 0

                expect(lines.carried).toHaveLength(good.input ? 2 : 1)
                expect(lines.carried[0][0]).toEqual(squareCentre(raise.cell))
                const maker = cellsOf(state.craftsman(good.craftsmanId)).map(squareCentre)
                expect(maker).toContainEqual(lines.carried[0].at(-1))
                for (const hub of passed) {
                    expect(lines.carried.flat()).toContainEqual(squareCentre(hub))
                    expect(pieces).toContainEqual([hub])
                }
                const resources = [
                    good.resourceCell,
                    ...(good.secondResourceCell !== undefined ? [good.secondResourceCell] : []),
                    ...(good.input ? [good.input.resourceCell] : [])
                ]
                expect(lines.sources).toEqual(resources)
                expect(lines.drawn.map((line) => line.at(-1))).toEqual(resources.map(squareCentre))
                expect(pieces[0]).toEqual([raise.cell])
                for (const cell of resources) expect(pieces).toContainEqual([cell])
            })
        }
        expect(hubs).toBeGreaterThan(0)
        expect(inputs).toBeGreaterThan(0)
    })
})
