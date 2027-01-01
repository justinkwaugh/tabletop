import { expect, type Locator } from '@playwright/test'
import { ActionType } from '@tabletop/feudum'
import { stepBack } from './locators.js'
import { mapPlace } from './mapPlace.js'
import { reach } from './helpers.js'
import { chipSizeOn, expectFramed, expectPressable, meets, shapeOf } from './pressable.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'

const EverySize: readonly Width[] = ['desk', 'laptop', 'phone', 'upright', 'sideways', 'narrow']

const AnaKnight = 'pawn:p1:1'
const Feudum = 'feudum:space.forest.2'
const Salt = 'Add saltpeter'
const Iron = 'Turn in iron: +2 attack'
const Wood = 'Turn in wood: +2 attack'
const Bow = 'Use bow for free: +1 attack'

const onBoard = (table: ScenarioTable, selector: string) =>
    table.page.locator(`[data-board-surface] ${selector}`)
const chipPress = (table: ScenarioTable, label: string) =>
    onBoard(table, `[data-commit-chip="${label}"] [data-chip-press]`)
const cross = (table: ScenarioTable, key: string) =>
    onBoard(table, `[data-commit-row="${key}"] [data-decline] [role="button"]`)
const send = (table: ScenarioTable) => onBoard(table, '[data-fight-send] [role="button"]')
const tallyPanel = (table: ScenarioTable) => onBoard(table, '[data-tally-panel]')
const total = (table: ScenarioTable, side: 'attack' | 'defence') =>
    onBoard(table, `[data-tally-total="${side}"]`)

const partsOf = (table: ScenarioTable): Record<string, Locator> => ({
    chip: onBoard(table, '[data-commit-chip] [data-chip] > rect:first-child'),
    cross: onBoard(table, '[data-commit-row] [data-decline] > circle'),
    tally: tallyPanel(table),
    send: onBoard(table, '[data-send-tab]'),
    ring: onBoard(
        table,
        ':is([data-pick-role="lit"], [data-pick-role="picked"] [data-pick-raised]) > rect:first-child'
    )
})

async function expectWholeAndApart(table: ScenarioTable): Promise<void> {
    const parts = partsOf(table)
    const drawn: { name: string; kind: string; part: Locator }[] = []
    for (const [kind, all] of Object.entries(parts)) {
        for (const [index, part] of (await all.all()).entries()) {
            drawn.push({ name: `${kind} ${index}`, kind, part })
        }
    }
    await expectFramed(
        table,
        drawn.map(({ part }) => part)
    )
    const boxes = await Promise.all(
        drawn.map(async ({ name, kind, part }) => ({ name, kind, box: await shapeOf(part) }))
    )
    // The send stands over the panel's foot; pawns side by side share a ring's edge.
    const together = new Set(['tally send', 'ring ring'])
    const meeting = boxes.flatMap((one, index) =>
        boxes
            .slice(index + 1)
            .filter(
                (other) => !together.has(`${one.kind} ${other.kind}`) && meets(one.box, other.box)
            )
            .map((other) => `${one.name} meets ${other.name}`)
    )
    expect(meeting).toEqual([])
}

/** In px: under this a press is no finger's. */
const LeastPress = 36
/** In px. */
const SnugChip = 30

/** A phone 667 wide held sideways, while a weapon's row is offered. */
function isSnug({ page }: ScenarioTable, rows: number): boolean {
    return page.viewportSize()?.width === 667 && rows > 1
}

const presses = (table: ScenarioTable) =>
    onBoard(
        table,
        ':is([data-commit-chip] [data-chip-press], [data-commit-row] [data-decline] [role="button"], [data-fight-send] [role="button"])'
    )

async function openStage(table: ScenarioTable, fixture: string): Promise<void> {
    if (fixture === 'conquer-no-ask' || fixture === 'conquer-feudum') {
        await table.playCard('Conquer')
        await table.pressPick(fixture === 'conquer-feudum' ? Feudum : AnaKnight)
        await table.boardAtRest()
        await table.press(send(table))
        await table.settled()
    }
    if (fixture === 'conquer-feudum') {
        await table.another('p1', {
            type: ActionType.AnswerAttack,
            flipDefend: false,
            revealsInfo: true
        })
        await table.settled()
    }
    await expect(chipPress(table, Salt)).toHaveCount(1)
    await table.boardAtRest()
}

for (const [fixture, target, rows] of [
    ['conquer-commit', AnaKnight, 2],
    ['conquer-commit-writs', AnaKnight, 3],
    ['conquer-no-ask', AnaKnight, 1],
    ['conquer-feudum', Feudum, 1]
] as const) {
    scenario(
        `R-4.8.2 Contract, Follow-ups: ${fixture}: the fight lit on a dark map, its rows, tally and send whole, apart and each pressed at its middle`,
        fixture,
        async (table) => {
            await openStage(table, fixture)
            await expect(onBoard(table, '[data-commit-row]')).toHaveCount(rows)
            await expect(onBoard(table, '[data-dim-veil="ground"]').first()).toBeAttached()
            await expect(table.pick(target)).toHaveAttribute('data-pick-role', 'picked')
            const { spaceId, attackers } = await table.page.evaluate(() => {
                const { state } = window.feudumFixture.host
                const space = state.flow.combat?.spaceId
                const seat = state.players.find(({ playerId }) => playerId === 'p2')
                const pawns = seat?.pawns.filter(({ spaceId: at }) => at === space) ?? []
                return { spaceId: space, attackers: pawns.map(({ n }) => `pawn:p2:${n}`) }
            })
            expect(spaceId).toBe('space.forest.2')
            expect(attackers.length).toBeGreaterThan(1)
            for (const attacker of attackers) {
                await expect(table.pick(attacker)).toHaveAttribute('data-pick-role', 'lit')
            }
            await expect(table.lit()).toHaveCount(attackers.length)
            await expect(
                onBoard(
                    table,
                    ':is([data-pick-role="lit"], [data-pick-role="picked"]) [role="button"]'
                )
            ).toHaveCount(0)

            const chip = isSnug(table, rows) ? SnugChip : chipSizeOn(table).chip
            const { chip: chips } = partsOf(table)
            for (const one of await chips.all()) {
                expect((await shapeOf(one)).height).toBeCloseTo(chip, 0)
                await expect(one).toHaveAttribute('fill', 'var(--feudum-tally)')
                await expect(one).toHaveAttribute('stroke', 'var(--feudum-accent)')
            }
            await expectWholeAndApart(table)
            for (const press of await presses(table).all()) {
                const { across, down } = await reach(press)
                expect(Math.min(across, down)).toBeGreaterThanOrEqual(LeastPress)
            }
            await expectPressable(table, presses(table))
        },
        EverySize
    )
}

scenario(
    'R-4.8.2 Contract, Phone layout: in a view too small for a phone’s sizes the tally has the board’s own size from the first frame of the adding to the fight’s end',
    'conquer-asks-armed',
    async (table) => {
        await table.playCard('Conquer')
        await table.pressPick(AnaKnight)
        await table.boardAtRest()
        await table.press(send(table))
        await table.settled()
        await table.page.evaluate(() => {
            const seen: string[] = []
            Reflect.set(window, 'tallySeen', seen)
            const look = () => {
                const panel = document.querySelector('[data-board-surface] [data-tally-panel]')
                const width = panel ? Math.round(panel.getBoundingClientRect().width) : 'gone'
                const now = `${window.feudumSession.commitPanel ? 'adding' : 'asked'} ${width}`
                if (seen.at(-1) !== now) {
                    seen.push(now)
                }
                requestAnimationFrame(look)
            }
            look()
        })
        await table.another('p1', {
            type: ActionType.AnswerAttack,
            flipDefend: false,
            revealsInfo: true
        })
        await table.settled()
        await table.press(chipPress(table, Salt))
        await table.press(chipPress(table, Iron))
        await table.press(table.undo())
        await table.press(send(table))
        await table.settled()
        await expect(tallyPanel(table)).toHaveCount(0)
        const seen = await table.page.evaluate(() => {
            const all: unknown = Reflect.get(window, 'tallySeen')
            return Array.isArray(all) ? all.map(String) : []
        })
        // The send's own stage may last no frame.
        expect(seen.filter((one) => one !== 'asked 103')).toEqual([
            'asked 134',
            'adding 103',
            'asked gone'
        ])
    },
    ['narrow']
)

async function supplyShown(table: ScenarioTable) {
    const goods = ['saltpeter', 'iron', 'wood'] as const
    const onPlate = (good: string) =>
        table.page
            .locator(`[data-own-plate="p2"] [data-plate-cell="good:${good}"]`)
            .getAttribute('data-plate-count')
    const inPanel = (good: string) =>
        table.page.evaluate(
            (one) =>
                window.feudumSession.seatPanel('p2').supply.goods.find((each) => each.good === one)
                    ?.count,
            good
        )
    const shown: Record<string, readonly number[]> = {}
    for (const good of goods) {
        shown[good] = [Number(await onPlate(good)), Number(await inPanel(good))]
    }
    return shown
}

const Steps: readonly {
    readonly what: string
    readonly does: (table: ScenarioTable) => Promise<void>
    readonly less: { readonly saltpeter?: number; readonly iron?: number; readonly wood?: number }
    readonly more: number
}[] = [
    {
        what: 'saltpeter',
        does: (t) => t.press(chipPress(t, Salt)),
        less: { saltpeter: 1 },
        more: 1
    },
    { what: 'Undo', does: (t) => t.press(t.undo()), less: {}, more: 0 },
    { what: 'the bow', does: (t) => t.press(chipPress(t, Bow)), less: {}, more: 1 },
    { what: 'Undo of the bow', does: (t) => t.press(t.undo()), less: {}, more: 0 },
    {
        what: 'saltpeter',
        does: (t) => t.press(chipPress(t, Salt)),
        less: { saltpeter: 1 },
        more: 1
    },
    {
        what: 'iron',
        does: (t) => t.press(chipPress(t, Iron)),
        less: { saltpeter: 1, iron: 1 },
        more: 3
    },
    {
        what: 'wood',
        does: (t) => t.press(chipPress(t, Wood)),
        less: { saltpeter: 1, iron: 1, wood: 1 },
        more: 5
    },
    {
        what: 'the saltpeter cross',
        does: (t) => t.press(cross(t, 'saltpeter')),
        less: { iron: 1, wood: 1 },
        more: 4
    },
    {
        what: 'Undo of the cross',
        does: (t) => t.press(t.undo()),
        less: { saltpeter: 1, iron: 1, wood: 1 },
        more: 5
    }
]

scenario(
    'R-4.8.2 Contract, The own plate; Pick framing: each press, cross and Undo is counted in the seat’s supply and the tally, and moves neither the map nor the tally’s top',
    'conquer-commit-writs',
    async (table) => {
        const held = await supplyShown(table)
        const place = await mapPlace(table)
        const { x, y } = await shapeOf(tallyPanel(table))
        const before = Number(await total(table, 'attack').textContent())
        for (const { what, does, less, more } of Steps) {
            await does(table)
            await table.settled()
            const left = Object.fromEntries(
                Object.entries(held).map(([good, counts]) => [
                    good,
                    counts.map((count) => count - (Reflect.get(less, good) ?? 0))
                ])
            )
            expect(await supplyShown(table), what).toEqual(left)
            await expect(total(table, 'attack'), what).toHaveText(String(before + more))
            const logic = await table.page.evaluate(() => {
                const { strength } = window.feudumSession.commitPanel ?? {}
                return (
                    strength && {
                        attack: strength.attack.total,
                        defence: strength.defence.total,
                        winner: strength.attackerWins ? 'attack' : 'defence'
                    }
                )
            })
            expect(logic?.attack, what).toBe(before + more)
            await expect(total(table, 'defence'), what).toHaveText(String(logic?.defence))
            await expect(onBoard(table, '[data-tally-total][data-wins]'), what).toHaveAttribute(
                'data-tally-total',
                logic?.winner ?? ''
            )
            expect(await mapPlace(table), what).toEqual(place)
            const now = await shapeOf(tallyPanel(table))
            expect([now.x, now.y], what).toEqual([x, y])
            await expectWholeAndApart(table)
        }
    },
    EverySize
)

scenario(
    'R-4.8.2 Contract, Keyboard and touch: a press that takes its own chip away hands the keyboard’s focus to the send',
    'conquer-commit',
    async (table) => {
        const pressed = async (target: Locator) => {
            await target.focus()
            await table.page.keyboard.press('Enter')
            await table.settled()
            await expect(target).toHaveCount(0)
            await expect(send(table)).toBeFocused()
        }
        await pressed(chipPress(table, Salt))
        await pressed(chipPress(table, Iron))
        await pressed(cross(table, 'saltpeter'))
    },
    ['desk']
)

scenario(
    'R-4.8.2 Contract, The own plate: a good added stays off the seat’s count through the send, and is told no second time',
    'conquer-commit',
    async (table) => {
        const [held] = (await supplyShown(table)).saltpeter
        await table.press(chipPress(table, Salt))
        await expect(table.page.locator('[data-plate-tag]')).toHaveCount(0)
        await table.page.evaluate(() => {
            const seen: string[] = []
            Reflect.set(window, 'saltSeen', seen)
            const look = () => {
                const cell = document.querySelector(
                    '[data-own-plate="p2"] [data-plate-cell="good:saltpeter"]'
                )
                const tag = cell?.querySelector('[data-plate-tag]') ? ' tagged' : ''
                const now = `${cell?.getAttribute('data-plate-count') ?? 'none'}${tag}`
                if (seen.at(-1) !== now) {
                    seen.push(now)
                }
                requestAnimationFrame(look)
            }
            look()
        })
        await table.press(send(table))
        await table.settled()
        await expect(tallyPanel(table)).toHaveCount(0)
        const seen = await table.page.evaluate(() => {
            const all: unknown = Reflect.get(window, 'saltSeen')
            return Array.isArray(all) ? all.map(String) : []
        })
        expect(seen).toEqual([String(held - 1)])
    },
    ['desk', 'phone']
)

scenario(
    'R-4.8.2 Contract, Pick framing: the view keeps its box from the pick to the result, and the map its scale where a pick only slides it',
    'conquer-no-ask',
    async (table) => {
        await table.playCard('Conquer')
        await table.pressPick(AnaKnight)
        const { view, scale } = await mapPlace(table)
        const upright =
            (await table.page.locator('.feudum-table').getAttribute('data-phone')) === 'upright'
        const expectKept = async (when: string) => {
            const now = await mapPlace(table)
            expect(now.view, when).toEqual(view)
            // An upright phone's pick frames the map closer, each for what it lights.
            if (!upright) {
                expect(now.scale, when).toBeCloseTo(scale, 4)
            }
        }
        await table.press(send(table))
        await table.settled()
        await expectKept('sent')
        await table.press(chipPress(table, Salt))
        await expectKept('saltpeter added')
        await table.press(send(table))
        await table.settled()
        await expect(tallyPanel(table)).toHaveCount(0)
        await expectKept('fought')
    },
    EverySize
)

async function changedWhileAdding(table: ScenarioTable): Promise<readonly string[]> {
    return table.page.evaluate(async () => {
        const own = await window.feudumFixture.host.openSeat('p2')
        const watched = document.querySelector('.feudum-table')
        if (!watched) {
            throw new Error('A table is shown')
        }
        const changed: string[] = []
        const observer = new MutationObserver((records) =>
            changed.push(...records.map(({ type, attributeName }) => attributeName ?? type))
        )
        observer.observe(watched, {
            attributes: true,
            characterData: true,
            childList: true,
            subtree: true
        })
        const rest = () => new Promise((resolve) => setTimeout(resolve, 300))
        const row = (key: string) => own.commitPanel?.rows.find((one) => one.key === key)
        const steps = [
            () => row('saltpeter')?.choices[0]?.press?.(),
            () => row('saltpeter')?.choices[0]?.press?.(),
            () => row('writ.mandate.3')?.choices[1]?.press?.(),
            () => row('writ.mandate.1')?.choices[0]?.press?.(),
            () => own.undo(),
            () => row('saltpeter')?.cross.press(),
            () => own.undo()
        ]
        for (const [at, step] of steps.entries()) {
            const adds = JSON.stringify(own.commitPanel?.rows.map(({ key }) => key))
            const extras = JSON.stringify(own.commitPanel?.extras)
            await step()
            await rest()
            if (
                JSON.stringify(own.commitPanel?.extras) === extras &&
                JSON.stringify(own.commitPanel?.rows.map(({ key }) => key)) === adds
            ) {
                throw new Error(`Step ${at} changed nothing on the attacker's own screen`)
            }
        }
        observer.disconnect()
        return changed
    })
}

const markup = (table: ScenarioTable) => table.page.locator('.feudum-table').innerHTML()

for (const [who, seat] of [
    ['the defender', 'p1'],
    ['the third seat', 'p3'],
    ['a spectator', 'spectator']
] as const) {
    scenario(
        `R-X.1 nothing the attacker adds and has not sent changes a mark on the page of ${who}`,
        'conquer-commit-writs',
        async (table) => {
            await table.showSeat(seat)
            await table.boardAtRest()
            await expect(onBoard(table, '[data-dim-veil="ground"]')).toHaveCount(0)
            await expect(onBoard(table, '[data-commit-row]')).toHaveCount(0)
            const before = await markup(table)
            expect(await changedWhileAdding(table)).toEqual([])
            expect((await markup(table)) === before, 'the page is as it was').toBe(true)
        },
        ['desk', 'phone']
    )
}

scenario(
    'R-X.1 History View shows nothing added and not sent, on the attacker’s own page, nor has the present it on leaving',
    'conquer-commit',
    async (table) => {
        const [had] = (await supplyShown(table)).saltpeter
        await table.press(chipPress(table, Salt))
        await expect(total(table, 'attack')).toHaveText('4')
        await stepBack(table.page).click()
        await table.settled()
        await expect(onBoard(table, '[data-commit-row]')).toHaveCount(0)
        await expect(onBoard(table, '[data-tally-entry="saltpeter"]')).toHaveCount(0)
        await expect(onBoard(table, '[data-dim-veil="ground"]')).toHaveCount(0)
        const then = await supplyShown(table)
        expect(then.saltpeter).toEqual([had, had])
        await table.page.locator('button[aria-label="go to current"]:visible').click()
        await table.settled()
        await expect(total(table, 'attack')).toHaveText('3')
        expect((await supplyShown(table)).saltpeter).toEqual([had, had])
    },
    ['desk']
)
