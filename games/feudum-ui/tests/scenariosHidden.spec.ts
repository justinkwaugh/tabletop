import { assertExists } from '@tabletop/common'
import { expect } from '@playwright/test'
import { wholeLog } from './helpers.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'
import { expectReplayLands, replayLast } from './replayWatch.js'

const Charter = 'writ.charter.central-kingdom'

async function logText(table: ScenarioTable): Promise<string> {
    await table.press(table.page.getByRole('tab', { name: 'History' }))
    const text = await (await wholeLog(table.page)).evaluate((element) => element.outerHTML)
    await table.press(table.page.getByRole('tab', { name: 'Players' }))
    return text
}

scenario(
    "S57 R-3.1, R-4.4.4, R-5.1 Others' hands and writs",
    'writs-charter-held',
    async (table) => {
        const own = await table.seatPanel('p1')
        const face = own.locator(`[data-writ-face="${Charter}"]`)
        await expect(face).toBeVisible()
        const writName = await face.locator('svg').first().getAttribute('aria-label')
        assertExists(writName, 'A writ says its name')
        await expect(own.locator('[data-hand-backs]')).toHaveAccessibleName('1 in hand')
        await expect(own.locator('[data-seat-card]:not([data-card-played])')).toHaveCount(0)
        await expect(own.locator('[data-set-aside]')).toHaveCount(0)
        await table.closeSeatPanel()
        expect(await logText(table)).toContain('kept')

        await table.showSeat('p2')
        const theirs = await table.seatPanel('p1')
        await expect(theirs.locator('[data-hand-backs]')).toHaveAttribute('data-hand-backs', '1')
        await expect(theirs.locator('[data-set-aside]')).toHaveCount(0)
        await expect(theirs.locator('[data-seat-card]:not([data-card-played])')).toHaveCount(0)
        await expect(theirs.locator('[data-writ-back="open"]')).toHaveCount(1)
        await expect(theirs.locator('[data-writ-face]')).toHaveCount(0)
        const html = await theirs.innerHTML()
        expect(html).not.toContain(Charter)
        expect(html).not.toContain(writName)
        await table.closeSeatPanel()

        await expect(theirs.locator('[data-enlarge="card back"]')).toHaveCount(0)
        await expect(theirs.locator('[data-enlarge^="writ"]')).toHaveCount(0)

        const log = await logText(table)
        expect(log).toContain('kept')
        expect(log).not.toContain(Charter)
        expect(log).not.toContain(writName)
    }
)

/** The platform grants Host View and this page hosts no game, so a host's session is staged. */
scenario('S57 R-5.1 In Host View the faces show', 'writs-charter-held', async (table) => {
    await table.showSeat('p2')
    await table.page.evaluate(() => {
        const session = window.feudumSession
        const shown = session.gameState
        const whole: typeof shown = Reflect.construct(shown.constructor, [
            structuredClone(window.feudumFixture.host.state)
        ])
        Object.defineProperty(session, 'isViewingHost', { get: () => true })
        session.gameState = whole
    })
    await table.settled()
    const theirs = await table.seatPanel('p1')
    await expect(theirs.locator(`[data-writ-face="${Charter}"]`)).toBeVisible()
    await expect(theirs.locator('[data-writ-back]')).toHaveCount(0)
    await expect(theirs.locator('[data-hand-backs]')).toHaveAttribute('data-hand-backs', '1')
    await expect(theirs.locator('[data-seat-card="tax"]:not([data-card-played])')).toHaveCount(1)
    await table.closeSeatPanel()
})

scenario('S58 R-5-H1, R-4.6.5 Seals for everyone', 'seals-noble-push', async (table) => {
    await table.showSeat('p2')
    const owner = await table.seatPanel('p2')
    const held = owner.locator('[data-seals]')
    await expect(held).toHaveAttribute('data-seals', '1')
    await expect(held.getByRole('img', { name: "king's seal" })).toHaveCount(1)
    expect(await held.innerText()).not.toMatch(/\+\d/)
    await table.closeSeatPanel()
    const sealCount = () => table.countOnBoard('[data-motion^="seal:"]')
    const beadCount = () => table.countOnBoard('[data-motion^="bead:"]')
    expect(await sealCount()).toBe(3)

    await table.showSeat('p1')
    const shownTo = await table.seatPanel('p2')
    await expect(shownTo.locator('[data-seals]')).toHaveAttribute('data-seals', '1')
    await table.closeSeatPanel()
    const before = await beadCount()

    await table.playCard('Guild')
    await table.pressPick('guild:noble')
    await table.openOnGrown('push')
    // R-4.6.5, R-X.2 The first seal stages; the second's press flips both at once.
    await table.pressPair('scroll:guild.noble.scroll.r1c3')
    await expect(table.page.locator('[data-primary]')).toHaveCount(0)
    const flights = await table.flightsOf(() => table.pressPair('scroll:guild.noble.scroll.r2c2'))
    expect(flights.filter((flight) => flight.startsWith('seals: '))).toHaveLength(2)
    expect(flights).toEqual(
        expect.arrayContaining([
            'board: seal:guild.noble.scroll.r1c3',
            'board: seal:guild.noble.scroll.r2c2'
        ])
    )

    await expect.poll(beadCount).toBe(before + 2)
    expect(await sealCount()).toBe(1)
    const beads = async () =>
        (
            await table.page
                .locator('[data-board-surface] [data-motion^="bead:"]')
                .evaluateAll((all) => all.map((bead) => bead.getAttribute('data-motion')))
        )
            .map(String)
            .sort()
    const pushLine = async () =>
        (await logText(table)).match(/flipped seals to [^<"]*/)?.[0] ?? 'no line'
    const seen = { beads: await beads(), line: await pushLine() }
    expect(seen.line).toMatch(/^flipped seals to bead \+\d+, bead \+\d+ · rosary now \d+/)
    for (const other of ['p2', 'p3']) {
        await table.showSeat(other)
        expect(await beads()).toEqual(seen.beads)
        expect(await pushLine()).toBe(seen.line)
    }
})

scenario(
    'S64 R-4.6.5 Replay a Noble push: each bead lands where the rosary draws it',
    'seals-noble-push',
    async (table) => {
        await table.playCard('Guild')
        await table.pressPick('guild:noble')
        await table.openOnGrown('push')
        await table.pressPair('scroll:guild.noble.scroll.r1c3', 'scroll:guild.noble.scroll.r2c2')
        // R-4.7 The reeve offer's pick would frame its area again as the replay takes the pick
        // away.
        await table.keepTheDisc()
        await table.watchBoard('monk')
        expectReplayLands(await replayLast(table, '[data-world^="bead:"]'))
    }
)
