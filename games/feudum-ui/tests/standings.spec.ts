import { expect } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { meets } from './pressable.js'
import { scenario } from './scenarioTable.js'

scenario(
    'S75 R-4.5, R-4.7 Guild standings: each seat’s stars read on the board and in a read guild’s chip, at every width, with no Guilds button',
    'standings-five-seats',
    async (table) => {
        await expect(
            table.page.locator('[data-guild-strip], [data-guild-rails], [data-guild-rail]')
        ).toHaveCount(0)
        await expect(
            table.page.locator('[data-board-surface] [data-world^="rank:guild.merchant"]')
        ).toHaveCount(3)
        await expect(
            table.page.locator('[data-board-surface] [data-world^="rank:"] [data-rank-stars]')
        ).not.toHaveCount(0)
        await table.readGuild('merchant')
        const seats = table.page.locator('[data-guild-read-chip] [data-read-seat]')
        expect(
            await seats.evaluateAll((all) => all.map((seat) => seat.getAttribute('data-read-seat')))
        ).toEqual(['p1', 'p3', 'p4', 'p5'])
        await expect(seats.last()).toHaveAttribute('data-faded', '')
        await expect(seats.last()).toHaveAttribute('title', 'Esme, 1 star, outranked')
        await table.page.keyboard.press('Escape')
        const column = table.page.locator('[data-seat-column]')
        await expect(column.locator('[data-seat-panel]').first()).toBeAttached()
        await expect(table.page.locator('[data-guild-standings], [data-guilds-chip]')).toHaveCount(
            0
        )
        if (!table.phone) {
            await expect(column.locator('[data-seat-panel]').first()).toBeVisible()
        }
    }
)

/** R-1.3 */
const Held = '[data-world^="good:"], [data-world^="bead:"], [data-world^="seal:"]'

scenario(
    'R-1.3, R-4.5.1, R-4.6.2 Contract, The table: a read board’s stars, barn, purse, coffer and rosary are bare numbers, clear of its pieces and of each other',
    'guild-marks',
    async (table) => {
        for (const [guild, tags] of [
            [
                'farmer',
                [
                    ['data-barn', '10 of 10 goods in the barn', '10'],
                    ['data-purse', "12 shillings in the Farmer's purse", '12']
                ]
            ],
            ['monk', [['data-coffer', "5 shillings in the Monk's coffer", '5']]],
            ['knight', []]
        ] as const) {
            const read = await table.readGuild(guild)
            await expect(read).not.toContainText('★')
            const markers = await read.locator('[data-world^="rank:"] [data-rank-stars]').all()
            expect(markers.length).toBeGreaterThan(0)
            for (const marker of markers) {
                await expect(marker).toHaveText(/^\s*\d+\s*$/)
            }
            const marks = [...markers]
            for (const [attribute, name, shown] of tags) {
                const tag = read.locator(`[${attribute}]`)
                await expect(tag).toHaveAttribute('aria-label', name)
                await expect(tag.locator('[data-tag-number]')).toHaveText(shown)
                marks.push(tag)
            }
            const boxes = await Promise.all(marks.map(boxOf))
            const held = await Promise.all((await read.locator(Held).all()).map(boxOf))
            const whole = await boxOf(read)
            boxes.forEach((box, index) => {
                expect(
                    [...boxes.slice(index + 1), ...held].filter((one) => meets(box, one))
                ).toEqual([])
                expect(box.x).toBeGreaterThan(whole.x)
                expect(box.x + box.width).toBeLessThan(whole.x + whole.width)
            })
            await table.page.keyboard.press('Escape')
            await expect(table.page.locator('[data-guild-read]')).toHaveCount(0)
        }
    }
)
