import type { Page } from '@playwright/test'
import { assertExists, type Point } from '@tabletop/common'
import { ActionType, type SpaceId } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { mapPlace } from './mapPlace.js'
import { openFixture, scenario, ScenarioTable, type Width } from './scenarioTable.js'
import { playMoveAgain } from './voyages.js'
import { holdWrits, putBack, readWrit } from './writSteps.js'

async function stands(table: ScenarioTable): Promise<Point> {
    await table.settled()
    await table.boardAtRest()
    const { table: map, view } = await mapPlace(table)
    return { x: map.x - view.x, y: map.y - view.y }
}

const apart = (one: Point, other: Point) => Math.hypot(one.x - other.x, one.y - other.y)
const looksBack = (page: Page) => page.evaluate(() => window.feudumSession.isViewingHistory)

async function lookBack(table: ScenarioTable): Promise<void> {
    const { page } = table
    for (const _ of [1, 2]) {
        await page.evaluate(() => window.feudumSession.history.goToPreviousAction())
        await stands(table)
    }
    expect(await looksBack(page)).toBe(true)
}

async function onToTheLive(table: ScenarioTable): Promise<void> {
    for (let step = 0; step < 4 && (await looksBack(table.page)); step += 1) {
        await table.page.evaluate(() => window.feudumSession.history.goToNextAction())
        await stands(table)
    }
    expect(await looksBack(table.page)).toBe(false)
}

async function lookBackAndOn(table: ScenarioTable): Promise<void> {
    await lookBack(table)
    await onToTheLive(table)
}

const EachSize: readonly Width[] = [
    'desk',
    'tablet',
    'slim',
    'phone',
    'upright',
    'sideways',
    'narrow'
]

const turnPassed = (table: ScenarioTable) =>
    expect
        .poll(() => table.page.evaluate(() => window.feudumSession.ownTurn === undefined))
        .toBe(true)

async function influenced(table: ScenarioTable): Promise<void> {
    await table.playCard('Influence')
    await table.pressPick((await table.lit().first().getAttribute('data-pick')) ?? 'nothing lit')
    await turnPassed(table)
}

async function moved(table: ScenarioTable): Promise<void> {
    await table.page.evaluate(async () => {
        const fixture = window.feudumFixture
        fixture.host.edit((state) => {
            for (const [index, pawn] of state.getPlayerState(fixture.seat).pawns.entries()) {
                Object.assign(pawn, { spaceId: index === 0 ? 'space.desert.2' : undefined })
            }
        })
        await fixture.reload()
    })
    await table.playCard('Move')
    await table.pressPick('space:space.desert.5')
    await turnPassed(table)
}

scenario(
    'Contract, The board’s view: stepped back over the turn’s pass and on again, the live map stands where it stood',
    'move-port',
    async (table) => {
        await moved(table)
        const live = await stands(table)
        await lookBackAndOn(table)
        expect(apart(await stands(table), live)).toBeLessThanOrEqual(1)
    },
    EachSize
)

for (const [when, fixture, plays] of [
    ['its turn passed', 'cards-influence-two', influenced],
    ['nothing played', 'log-turn', stands]
] as const) {
    scenario(
        `Contract, The board’s view: a live map a hand has slid stands there again after a look back: ${when}`,
        fixture,
        async (table) => {
            await plays(table)
            await stands(table)
            await (table.phone ? table.touchPan(50, 0) : table.dragView(50, 0))
            const live = await stands(table)
            await lookBackAndOn(table)
            expect(apart(await stands(table), live)).toBeLessThanOrEqual(1)
        },
        EachSize
    )
}

const Charter = 'writ.charter.central-kingdom'
const offered = (table: ScenarioTable) => table.page.locator('[data-writ-fan] [data-writ-offer]')

/** R-3.7.5 The two writs lie over a map the pick had slid. */
async function drawn(table: ScenarioTable): Promise<void> {
    await openFixture(table.page, 'voyage-advance')
    await holdWrits(table, Charter)
    await playMoveAgain(table)
    await table.boardAtRest()
    await table.press(table.pick('space:space.forest.2').locator('[role="button"]').first())
    await expect(offered(table)).toHaveCount(2)
    await stands(table)
}

async function kept(table: ScenarioTable): Promise<void> {
    await table.press(offered(table).first().locator('button').first())
    await turnPassed(table)
    await stands(table)
}

async function readAfterAnother(table: ScenarioTable): Promise<void> {
    const { seat, kind } = await table.page.evaluate(() => {
        const { activePlayerIds, players } = window.feudumFixture.host.state
        const active = players.find(({ playerId }) => playerId === activePlayerIds[0])
        return { seat: active?.playerId, kind: active?.hand?.[0] }
    })
    assertExists(seat, 'A seat has the turn')
    assertExists(kind, 'It has a card to forfeit')
    await table.another(seat, { type: ActionType.ForfeitCard, kind })
    await readWrit(table, Charter)
    await putBack(table)
}

for (const [when, goesOn] of [
    ['as a writ is kept', stands],
    ['looked back over once more', lookBack],
    ['once another seat has played and a charter is closed', readAfterAnother]
] as const) {
    scenario(
        `Contract, The board’s view: a look back leaves the live map where it stood for that position alone: ${when}`,
        'voyage-advance',
        async (table) => {
            await drawn(table)
            const under = await stands(table)
            await kept(table)
            await goesOn(table)
            const unlooked = await stands(table)
            await drawn(table)
            await lookBackAndOn(table)
            expect(apart(await stands(table), under)).toBeLessThanOrEqual(1)
            await kept(table)
            await goesOn(table)
            expect(apart(await stands(table), unlooked)).toBeLessThanOrEqual(1)
        },
        ['desk', 'tablet', 'slim', 'phone', 'upright']
    )
}

async function beforeTheUndone(table: ScenarioTable): Promise<void> {
    await openFixture(table.page, 'cards-influence-two')
    await table.page.evaluate(async () => {
        const fixture = window.feudumFixture
        fixture.host.edit((state) => {
            for (const [playerId, spaces] of [
                ['p1', ['space.badlands.1']],
                ['p2', ['space.desert.4', 'space.mountain.1']],
                ['p3', ['space.forest.3']]
            ] as const) {
                const player = state.getPlayerState(playerId)
                player.hand = ['influence', ...(player.hand?.slice(1) ?? [])]
                for (const [index, pawn] of player.pawns.entries()) {
                    Object.assign(pawn, { spaceId: spaces.at(index) })
                }
            }
        })
        await fixture.reload()
        await fixture.show('p3')
    })
    await stands(table)
    await influences(table, 'p1', 'space.badlands.1')
}

async function influences(table: ScenarioTable, playerId: string, spaceId: SpaceId) {
    await table.another(playerId, { type: ActionType.Influence, spaceIds: [spaceId] })
    await stands(table)
}

/** As many Actions as before, another position. */
async function undoneForAnother(table: ScenarioTable, from: number): Promise<void> {
    const actions = await actionCount(table)
    await table.page.evaluate((index) => window.feudumFixture.host.takeBackFrom(index), from)
    await influences(table, 'p2', 'space.mountain.1')
    expect(await actionCount(table)).toBe(actions)
}

const actionCount = (table: ScenarioTable) =>
    table.page.evaluate(() => window.feudumFixture.host.state.actionCount)

scenario(
    'Contract, The board’s view: another Action played for an undone one while a seat looks back, the live map isn’t put back where it stood for the undone one',
    'cards-influence-two',
    async (table) => {
        await beforeTheUndone(table)
        const from = await actionCount(table)
        await influences(table, 'p2', 'space.desert.4')
        const live = await stands(table)
        await table.page.evaluate(() => window.feudumSession.history.goToPreviousAction())
        const looked = await stands(table)
        expect(apart(looked, live)).toBeGreaterThan(20)
        await undoneForAnother(table, from)
        await onToTheLive(table)
        expect(apart(await stands(table), looked)).toBeLessThanOrEqual(1)
    },
    ['sideways', 'narrow']
)

for (const { width, height } of [
    { width: 375, height: 812 },
    { width: 390, height: 844 },
    { width: 812, height: 375 },
    { width: 667, height: 375 }
]) {
    test.describe(`turned and back: ${width} x ${height}`, () => {
        test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

        async function turnAndBack(table: ScenarioTable): Promise<{ turned: Point; back: Point }> {
            await table.page.setViewportSize({ width: height, height: width })
            const turned = await stands(table)
            await table.page.setViewportSize({ width, height })
            return { turned, back: await stands(table) }
        }

        for (const [name, ...presses] of [
            ['at rest'],
            ['with a pick open', 'Influence'],
            ['with a pick slid by a hand', 'Influence', 'hand'],
            ['slid by a hand', 'hand']
        ] as const) {
            test(`Contract, The board’s view: a phone turned and turned back has its map where it stood: ${name}`, async ({
                page
            }) => {
                await openFixture(page, 'cards-influence-two')
                const table = new ScenarioTable(page, true)
                await stands(table)
                for (const press of presses) {
                    await (press === 'hand' ? table.touchPan(60, 0) : table.playCard(press))
                    await stands(table)
                }
                const before = await stands(table)
                const first = await turnAndBack(table)
                expect(apart(first.back, before)).toBeLessThanOrEqual(1)
                const again = await turnAndBack(table)
                expect(apart(again.turned, first.turned)).toBeLessThanOrEqual(1)
                expect(apart(again.back, before)).toBeLessThanOrEqual(1)
            })
        }

        test('Contract, The board’s view: turned back after another Action was played for an undone one, a phone’s map stands as for a seat that never looked back', async ({
            page
        }) => {
            const table = new ScenarioTable(page, true)
            const ends = async (looksBackFirst: boolean) => {
                await page.setViewportSize({ width, height })
                await beforeTheUndone(table)
                const from = await actionCount(table)
                await influences(table, 'p2', 'space.desert.4')
                await table.touchPan(60, 0)
                const noted = await stands(table)
                await page.setViewportSize({ width: height, height: width })
                await stands(table)
                if (looksBackFirst) {
                    await page.evaluate(() => window.feudumSession.history.goToPreviousAction())
                    await stands(table)
                }
                await undoneForAnother(table, from)
                await onToTheLive(table)
                await page.setViewportSize({ width, height })
                return { noted, back: await stands(table) }
            }
            const never = await ends(false)
            expect(apart(never.back, never.noted)).toBeGreaterThan(20)
            const looked = await ends(true)
            expect(apart(looked.noted, never.noted)).toBeLessThanOrEqual(1)
            expect(apart(looked.back, never.back)).toBeLessThanOrEqual(1)
        })
    })
}
