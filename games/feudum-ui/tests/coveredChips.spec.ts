import { expect, test, type Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { boxOf } from './helpers.js'
import { expectPressable, meets } from './pressable.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

/** The first size is as short as a phone's page with a bar above the table. */
const Sizes = [
    { name: '375x712', width: 375, height: 712 },
    { name: '375x812', width: 375, height: 812 }
] as const

type Parts = Readonly<Record<string, Locator>>

const on = (table: ScenarioTable, selector: string) =>
    table.page.locator(`[data-played-in-hand] ${selector}`)

async function expectInSight(
    table: ScenarioTable,
    parts: Parts,
    clearOf: Parts = {},
    /** In px. */
    peek = 0
) {
    const { width = 0, height = 0 } = table.page.viewportSize() ?? {}
    const boxes: [string, BoundingBox][] = []
    for (const [name, part] of Object.entries(parts)) {
        await expect(part, name).toHaveCount(1)
        boxes.push([name, await boxOf(part)])
    }
    const others: [string, BoundingBox][] = []
    for (const [name, part] of Object.entries(clearOf)) {
        // A guild no seat has stars in has no chip of them.
        if ((await part.count()) > 0) {
            others.push([name, await boxOf(part)])
        }
    }
    if (peek > 0) {
        const repeat = await boxOf(on(table, '[data-played-place="repeat"]'))
        others.push(['the Repeat', { ...repeat, width: peek }])
    }
    const wrong = boxes.flatMap(([name, box], at) => [
        ...(box.x < 0 || box.x + box.width > width || box.y + box.height > height
            ? [`${name} is past the page`]
            : []),
        ...[...boxes.slice(at + 1), ...others]
            .filter(([, other]) => meets(box, other))
            .map(([other]) => `${name} meets ${other}`)
    ])
    expect(wrong).toEqual([])
}

const grownOf = (table: ScenarioTable): Parts => ({
    board: table.page.locator('[data-guild-grown]'),
    stars: table.page.locator('[data-guild-grown-chip]')
})
const readOf = (table: ScenarioTable): Parts => ({
    board: table.page.locator('[data-guild-read]'),
    stars: table.page.locator('[data-guild-read-chip]')
})

/** What a drag has left past the map's left edge turns the page to the players' list. */
async function read(table: ScenarioTable) {
    await table.boardAtRest()
    const { page } = table
    const past = async () => {
        const view = await boxOf(page.locator('[data-board-view]'))
        return view.x - (await boxOf(page.locator('[data-board-surface]'))).x
    }
    for (let room = await past(); room > 1; room = await past()) {
        await table.touchPan(Math.min(room, 280), 0)
        expect(await past(), 'the map comes with the finger').toBeLessThan(room)
    }
    await table.readGuild('merchant')
    const { x } = await boxOf(page.locator('[data-board-view]'))
    expect(x, 'the table is the page in view').toBeLessThan(100)
}

async function expectTradeChips(table: ScenarioTable, peek = 0) {
    const grown = grownOf(table)
    await table.boardAtRest(...Object.values(grown))
    const pips = on(table, '[data-trade-pips]')
    const forfeit = on(table, '[data-played-forfeit]')
    await expectInSight(table, { pips, forfeit }, grown, peek)
    await expectPressable(table, forfeit)
    // The stars and the pips take no press, so each is looked for where it stands.
    for (const part of [grown.stars, pips]) {
        if (part) {
            await expectPressable(table, part)
        }
    }
    await table.press(table.grownGuild().locator('[data-trade-role="lit"]').first())
    const done = on(table, '[data-played-done]')
    await expectInSight(table, { pips, done }, grown, peek)
    await expectPressable(table, done)
}

for (const { name, width, height } of Sizes) {
    test.describe(`the played card’s chips under a grown board at ${name}`, () => {
        test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

        for (const full of [false, true]) {
            test(`R-4.6.2 a Guild’s pips, Forfeit and Done each stand on top at their own centre${full ? ', in full screen' : ''}`, async ({
                page
            }) => {
                await openFixture(page, 'guild-pick')
                const table = new ScenarioTable(page, true)
                if (full) {
                    await table.press(page.getByRole('button', { name: 'Enter full screen' }))
                    await expect(page.locator('dialog:modal')).toHaveCount(1)
                }
                await table.playCard('Guild')
                await table.pressPick('guild:merchant')
                await expectTradeChips(table)
            })
        }

        test('R-3.15 a Guild card Repeat replays keeps them clear of the Repeat that peeks out', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick-repeat')
            const table = new ScenarioTable(page, true)
            await table.playCard('Repeat')
            await table.replay('Guild')
            await table.pressPick('guild:merchant')
            await expectTradeChips(table, 20)
        })

        test('R-4.4-H1 once a writ is kept, Shovels & Swords, its cross and the tiles it asks for stand in sight', async ({
            page
        }) => {
            await openFixture(page, 'cards-explore-two-tiles')
            const table = new ScenarioTable(page, true)
            await table.playCard('Explore')
            await expect(page.locator('[data-writ-fan] [data-writ-offer]')).toHaveCount(3)
            await table.press(page.locator('[data-writ-fan] button').first())
            const shovels = on(table, '[data-played-shovels]')
            const cross = on(table, '[data-played-decline]')
            // The kept writ crosses the card on its way to the hand.
            await table.boardAtRest(page.locator('[data-writ-offer]'))
            await expectPressable(table, shovels.or(cross))
            await table.press(shovels)
            await expectPressable(table, page.locator('button[data-tile-pays]'))
            await expectPressable(table, shovels.or(cross))
        })

        test('R-3.8-H1 short of markers, the one left and Forfeit stand in sight, off the lit spaces', async ({
            page
        }) => {
            await openFixture(page, 'cards-influence-short')
            const table = new ScenarioTable(page, true)
            await table.playCard('Influence')
            await table.boardAtRest()
            const left = on(table, '[data-markers-left]')
            const forfeit = on(table, '[data-played-forfeit]')
            const lit = await table.lit().all()
            expect(lit.length).toBeGreaterThan(1)
            await expectInSight(
                table,
                { left, forfeit },
                Object.fromEntries(lit.map((space, at) => [`space ${at}`, space]))
            )
            await expectPressable(table, forfeit)
        })

        test('R-3.15.2 with a guild read, Déjà Vu, its cross and Forfeit stand in sight', async ({
            page
        }) => {
            await openFixture(page, 'cards-repeat')
            const table = new ScenarioTable(page, true)
            await table.playCard('Repeat')
            await table.replay('Explore')
            await read(table)
            await expectInSight(
                table,
                {
                    'Déjà Vu': on(table, '[data-played-deja-vu]'),
                    cross: on(table, '[data-played-decline]'),
                    forfeit: on(table, '[data-played-forfeit]')
                },
                readOf(table),
                20
            )
        })
    })
}

async function crowdFarm(table: ScenarioTable) {
    await table.boardAtRest()
    await table.page.evaluate(() => {
        const { haulTabs, boardChrome } = window.feudumSession
        const ground = boardChrome.offer.haul
        if (!ground) {
            throw new Error('A Harvest has its tabs')
        }
        const all = { x: 0, y: 0, width: 2400, height: 1000 }
        haulTabs.see({ ...ground, kept: [all] }, { ...all, scale: 1 / ground.pixel })
    })
}

for (const { name, width, height } of [
    { name: '1440x900', width: 1440, height: 900 },
    { name: '375x812', width: 375, height: 812 },
    { name: '812x375', width: 812, height: 375 },
    { name: '667x375', width: 667, height: 375 }
]) {
    test.describe(`a Harvest with no Farmer and no room for its tabs at ${name}`, () => {
        const touch = width !== 1440
        test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })

        test('S20 R-3.11 the farm wears its number, and the goods stand once over the played card', async ({
            page
        }) => {
            await openFixture(page, 'cards-harvest-beads')
            const table = new ScenarioTable(page, touch)
            await table.playCard('Harvest')
            await crowdFarm(table)
            const haul = on(table, '[data-played-haul]')
            await expect(haul.locator('[data-chip-total="9"]')).toHaveCount(1)
            await expect(haul.locator('[data-chip-plate]')).toHaveCount(3)
            await expect(page.locator('[data-chip="haul"]')).toHaveCount(0)
            await expect(page.locator('[data-chip="haul-count"]')).toHaveText('9')
            await expectInSight(table, { haul, forfeit: on(table, '[data-played-forfeit]') })
            await expectPressable(table, page.locator('[data-chip-press]'))
        })
    })
}
