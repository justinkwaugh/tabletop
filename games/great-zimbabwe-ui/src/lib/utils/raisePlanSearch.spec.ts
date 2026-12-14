import { expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { RecordedHistory, type GameAction } from '@tabletop/common'
import {
    ZimbabweRuntime,
    Ritual,
    cheapestTogether,
    goodFamily,
    plannableMonuments,
    resourcesOf,
    tableOnTurnOf,
    type Offer,
    type ZimbabweGameState
} from '@tabletop/great-zimbabwe'

type Each = { ritual: Ritual; offers: Offer[] }

// Every choice of goods in turn, with nothing the plan's own search relies on.
function plainly(rituals: Each[]): string {
    let best: { lost: number; cost: number } | undefined
    const uses = new Map<string, number>()
    const visit = (at: number, from: number, held: Offer[], lost: number, cost: number) => {
        if (best && (lost > best.lost || (lost === best.lost && cost >= best.cost))) return
        if (at === rituals.length) {
            best = { lost, cost }
            return
        }
        const { ritual, offers } = rituals[at]
        if (held.length === ritual.goodsNeeded) return visit(at + 1, 0, [], lost, cost)
        for (let index = from; index < offers.length; index++) {
            const offer = offers[index]
            if (
                !ritual.allowsRepeats &&
                held.some((h) => goodFamily(h.type) === goodFamily(offer.type))
            )
                continue
            const cells = resourcesOf(offer.good)
            for (const cell of cells) uses.set(cell, (uses.get(cell) ?? 0) + 1)
            if (cells.every((cell) => (uses.get(cell) ?? 0) <= ritual.usesLeft(cell))) {
                visit(at, index + 1, [...held, offer], lost + offer.lost, cost + offer.cost)
            }
            for (const cell of cells) uses.set(cell, (uses.get(cell) ?? 0) - 1)
        }
    }
    visit(0, 0, [], 0, 0)
    return best ? `${best.lost}/${best.cost}` : 'none'
}

function planned(rituals: Each[]): string {
    const together = cheapestTogether(rituals, Infinity)
    const found = together.goods
    if (!found) return 'none'
    const uses = new Map<string, number>()
    found.forEach((goods, at) => {
        expect(goods).toHaveLength(rituals[at].ritual.goodsNeeded)
        expect(rituals[at].ritual.assess(goods.map((o) => o.good))).not.toHaveProperty('problem')
        for (const offer of goods)
            for (const cell of resourcesOf(offer.good)) uses.set(cell, (uses.get(cell) ?? 0) + 1)
    })
    for (const [cell, count] of uses)
        expect(count).toBeLessThanOrEqual(rituals[0].ritual.usesLeft(cell))
    const all = found.flat()
    return `${all.reduce((t, o) => t + o.lost, 0)}/${all.reduce((t, o) => t + o.cost, 0)}`
}

it('plans several rituals as a plain search does, over every prepared position', () => {
    const dir = new URL('../../scenarios/', import.meta.url)
    let compared = 0
    let raised = 0
    for (const name of readdirSync(dir).filter((each) => each.endsWith('.json'))) {
        const scenario: { state: ZimbabweGameState; actions: GameAction[] } = JSON.parse(
            readFileSync(new URL(name, dir), 'utf8')
        )
        const history = new RecordedHistory(scenario.state, scenario.actions)
        const stops = [scenario.actions.at(-1), ...scenario.actions.filter((_, i) => i % 12 === 0)]
        for (const stop of stops) {
            if (!stop) continue
            const state = ZimbabweRuntime.hydrator.hydrateState(history.after(stop.id))
            for (const player of state.players) {
                player.cattle = 999
                const table = tableOnTurnOf(state, player.playerId)
                const each = plannableMonuments(state, player.playerId).map((monument) => {
                    const ritual = new Ritual(state, player.playerId, monument, table)
                    return { ritual, offers: ritual.offers() }
                })
                const sets: Each[][] = []
                for (let a = 0; a < each.length; a++) {
                    for (let b = 0; b < each.length; b++) {
                        if (a === b) continue
                        sets.push([each[a], each[b]])
                        for (let c = b + 1; c < each.length; c++) {
                            if (c !== a) sets.push([each[a], each[b], each[c]])
                        }
                    }
                }
                if (each.length >= 4) sets.push(each.slice(0, 4), each)
                for (const set of sets) {
                    const size = set.reduce(
                        (t, s) => t * Math.max(1, s.offers.length ** s.ritual.goodsNeeded),
                        1
                    )
                    if (size > 3e9) continue
                    const got = planned(set)
                    const want = plainly(set)
                    compared++
                    if (want !== 'none') raised++
                    expect(got, `${name} ${stop.id}`).toBe(want)
                }
            }
        }
    }
    expect(compared).toBeGreaterThan(500)
    expect(raised).toBeGreaterThan(100)
    expect(compared - raised).toBeGreaterThan(100)
}, 60000)
