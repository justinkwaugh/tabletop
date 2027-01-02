import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'

test.use({ reducedMotion: 'reduce' })

async function openScenario(page: Page, name: string) {
    await page.goto('/', { waitUntil: 'networkidle' })
    const entry = page.getByText(name, { exact: true })
    await expect(async () => {
        await page.getByRole('button', { name: 'Scenarios' }).click()
        await expect(entry).toBeVisible({ timeout: 1000 })
    }).toPass()
    await entry.click()
    await expect(page.locator('.panel')).toContainText('Play or activate a card')
}

test('a scenario opens on the turn, and a card stood on offers its power', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
    })
    await openScenario(page, 'Middle game')
    await page.locator('[aria-label="Space 0, -1"]').click({ force: true })
    await expect(page.locator('.panel')).toContainText('The Chariot')
    expect(errors).toEqual([])
})

test('the Devil turns as many pyramids as the player likes, each undone in turn', async ({
    page
}) => {
    await openScenario(page, 'Extra cards')
    const panel = page.locator('.panel')
    const pyramid = (id: number) =>
        page.locator(`[aria-label="Pyramid ${id}"]`).dispatchEvent('click')
    const point = (way: string) => page.getByLabel(way, { exact: true }).dispatchEvent('click')
    // The Doppelganger is the Devil, last discarded.
    await page.getByLabel('The Doppelganger').first().dispatchEvent('click')
    await expect(panel).toContainText('as The Devil')
    await pyramid(5)
    await expect(panel).toContainText('turn any pyramids')
    await pyramid(15)
    await point('Point left')
    await expect(panel).toContainText('turn more, or')
    await pyramid(5)
    await point('Stand upright')
    await page
        .getByText(/^undo$/i)
        .first()
        .click()
    await expect(panel).toContainText('turn more, or')
    await pyramid(5)
    await point('Point towards you')
    await panel.getByRole('button', { name: 'Done' }).click()
    await expect(panel).not.toContainText('The Devil')
    await page.getByText('History', { exact: true }).click()
    await expect(page.locator('body')).toContainText('turned 2 pyramids')
})

test('a card of the hand is dragged along it, dragged out of it to play, or tapped', async ({
    page
}) => {
    await openScenario(page, 'Middle game')
    const names = () =>
        page
            .locator('.hand .fan .hit')
            .evaluateAll((cards) => cards.map((card) => card.getAttribute('aria-label')))
    const drag = async (dx: number, dy: number) => {
        const card = await page.locator('.hand .fan .slot').first().boundingBox()
        if (!card) throw new Error('No hand')
        const [x, y] = [card.x + 14, card.y + card.height * 0.4]
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x + dx, y + dy, { steps: 6 })
        await page.mouse.up()
    }
    const played = page.locator('.hand .fan .slot.out')
    const [first, ...rest] = await names()
    await drag(150, 0)
    await expect.poll(async () => (await names()).indexOf(first)).toBeGreaterThan(0)
    expect((await names()).filter((name) => name !== first)).toEqual(rest)
    await expect(played).toHaveCount(0)
    await drag(20, -170)
    await expect(played).toHaveCount(1)
    await page
        .getByText(/^undo$/i)
        .first()
        .click()
    await expect(played).toHaveCount(0)
    // Once it is back in its place, which a click waits for.
    await page.locator('.hand .fan .hit').first().click()
    await expect(played).toHaveCount(1)
})

// Each one added or removed restyles the whole page on an iPhone (docs/phone-rendering.md).
test('playing a turn adds and removes no touch, pointer or wheel listener', async ({ page }) => {
    await page.addInitScript(() => {
        const changes: string[] = []
        Object.assign(window, { listenerChanges: changes })
        for (const name of ['addEventListener', 'removeEventListener'] as const) {
            const change = EventTarget.prototype[name]
            EventTarget.prototype[name] = function (
                this: EventTarget,
                ...given: Parameters<typeof change>
            ) {
                if (/^(touch|pointer|wheel)/.test(given[0])) changes.push(`${name} ${given[0]}`)
                return change.apply(this, given)
            }
        }
    })
    await openScenario(page, 'Middle game')
    const changes = () =>
        page.evaluate(() => ('listenerChanges' in window ? window.listenerChanges : undefined))
    const opened = await changes()
    expect(opened).not.toEqual([])
    const first = page.locator('.hand .fan .hit').first()
    const mine = await first.getAttribute('aria-label')
    await first.click()
    await expect(page.locator('.hand .fan .slot.out')).toHaveCount(1)
    await page
        .getByText(/^undo$/i)
        .first()
        .click()
    await page.locator('.panel').getByRole('button', { name: 'Pass' }).click()
    // The harness goes on to the next player's hand.
    await expect(first).not.toHaveAttribute('aria-label', mine ?? '')
    expect(await changes()).toEqual(opened)
})

test('a turn is undone from its list, redone, restarted, and told in the history', async ({
    page
}) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await openScenario(page, 'Middle game')
    const control = (name: string) => page.getByRole('button', { name, exact: true })
    const list = page.locator('.step-list')
    await expect(control('Undo')).toBeHidden()
    await page.locator('[aria-label="Space -1, 1"]').click({ force: true })
    const panel = page.locator('.panel')
    await expect(panel).toContainText('The Lovers')
    await expect(control('Redo')).toBeDisabled()
    await panel.getByRole('button', { name: 'Skip' }).click()
    await expect(control('Restart turn')).toBeVisible()

    await control('Undo').click({ button: 'right' })
    await expect(list).toContainText('Skipped a power')
    await list.getByRole('button', { name: 'Activated The Lovers' }).click()
    await expect(panel).toContainText('Play or activate a card')
    await expect(control('Undo')).toBeDisabled()

    await control('Redo').click()
    await expect(panel).toContainText('The Lovers')
    await control('Redo').click()
    await control('Restart turn').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Restart turn' }).click()
    await expect(control('Redo')).toBeEnabled()
    await expect(control('Undo')).toBeDisabled()

    await control('Redo').click({ button: 'right' })
    await list.getByRole('button', { name: 'Skipped a power' }).click()
    await expect(control('Redo')).toBeDisabled()
    await page.getByText('History', { exact: true }).click()
    await expect(page.locator('.history')).toContainText('activated The Lovers')
    expect(errors).toEqual([])
})

async function pickMinionsForMe(page: Page) {
    await openScenario(page, 'Middle game')
    await page.getByRole('button', { name: 'View options' }).click()
    await page.getByRole('menuitemcheckbox', { name: 'Auto-pick minions' }).click()
    await page.keyboard.press('Escape')
}

test('the numbers are drawn larger and upright, where the settings show', async ({ page }) => {
    await openScenario(page, 'Middle game')
    await page.getByRole('button', { name: 'View options' }).click()
    const row = (name: string) => page.getByRole('menuitemcheckbox', { name, exact: true })
    const size = page.getByRole('menuitem', { name: /^Number size/ })
    const numerals = page.locator('.centre-numeral')
    const chariot = numerals
        .filter({ hasText: /^\s*VII\s*VII\s*$/ })
        .locator('text')
        .last()
    const fontSize = async () => Number(await chariot.getAttribute('font-size'))

    await expect(size).toBeHidden()
    await expect(numerals).toHaveCount(0)
    await row('Large numerals').click()
    await expect(chariot).toBeVisible()
    // The pips' too: the Nine of Coins on the board.
    await expect(numerals.filter({ hasText: /^\s*IX\s*IX\s*$/ })).not.toHaveCount(0)
    // The Page of Cups' with them, unless turned off, which is remembered.
    const named = row('Aces and royalty too')
    const eleven = numerals.filter({ hasText: /^\s*XI\s*XI\s*$/ })
    await expect(eleven).not.toHaveCount(0)
    await named.click()
    await expect(eleven).toHaveCount(0)
    await row('Large numerals').click()
    await expect(named).toBeHidden()
    await row('Large numerals').click()
    await expect(named).not.toBeChecked()
    await expect(eleven).toHaveCount(0)
    const settled = await fontSize()
    await size.click()
    await page.getByRole('slider', { name: 'Number size' }).fill('1.5')
    await expect(size).toContainText('×1.5')
    expect(await fontSize()).toBeCloseTo(settled * 1.5, 1)

    await expect(row('Upright bottom numbers')).toBeHidden()
    await row('Corner numbers').click()
    const turned = page.locator('.index[transform*="rotate(180)"]')
    await expect(turned).not.toHaveCount(0)
    await row('Upright bottom numbers').click()
    await expect(turned).toHaveCount(0)

    await row('Corner numbers').click()
    await row('Large numerals').click()
    await expect(size).toBeHidden()
    await expect(named).toBeHidden()
    await expect(page.getByRole('slider')).toHaveCount(0)
    await row('Minimal faces').click()
    await expect(size).toBeVisible()
    await expect(row('Upright bottom numbers')).toBeVisible()
})

// The middle game with any card in the hand of the colour to play, and the pyramids given.
async function dealt(page: Page, cardId: number, pyramids: object[]) {
    const file = new URL('../src/scenarios/middle-game.json', import.meta.url)
    const position = JSON.parse(readFileSync(file, 'utf8'))
    const { board, factions, discard } = position.state
    for (const territory of board.territories) {
        territory.layers = territory.layers.filter((layer: unknown) => layer !== cardId)
        if (territory.layers.length === 0) territory.layers = [discard.shift()]
    }
    factions[0].hand[0] = cardId
    board.pyramids = pyramids
    await page.getByLabel('Scenario file').setInputFiles({
        name: 'position.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(position))
    })
}

const LOVERS = 6

test('a power that stands its minion up asks which, where it matters', async ({ page }) => {
    await pickMinionsForMe(page)
    await dealt(page, LOVERS, [
        { id: 5, x: 0, y: 0, facing: 'up' },
        { id: 10, x: 1, y: 0, facing: 'west' }
    ])
    const panel = page.locator('.panel')
    const asked = 'choose a minion to stand up'
    await page.locator('.fan .hit[aria-label="The Lovers"]').click()
    await page.locator('[aria-label="Space 0, 2"]').dispatchEvent('click')
    await panel.getByRole('button', { name: /small/i }).click()
    await expect(panel).toContainText(asked)
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(panel).not.toContainText(asked)
    await panel.getByRole('button', { name: /small/i }).click()
    await page.locator('[aria-label="Pyramid 10"]').dispatchEvent('click')
    await expect(panel).not.toContainText(asked)
    await expect(page.locator('[aria-label="Pyramid 0"]')).toBeAttached()
})

test("a power's restrictions show as the rulebook's icons, in the rules and as the reason", async ({
    page
}) => {
    await page.setViewportSize({ width: 390, height: 700 })
    await openScenario(page, 'Middle game')
    const THREE_OF_CUPS = 24
    // Cups need an upright pyramid.
    await dealt(page, THREE_OF_CUPS, [{ id: 5, x: 0, y: 0, facing: 'west' }])
    await page.locator('.fan .hit[aria-label="Three of Cups"]').click()
    const panel = page.locator('.panel')
    await expect(panel).toContainText('nothing it can do here')
    await expect(panel.getByRole('img', { name: 'Only an upright pyramid' })).toBeVisible()
    await page.getByRole('button', { name: 'Rules summary' }).click()
    const guide = page.locator('.guide')
    await expect(guide.locator('.key dd').first()).toHaveText('Only an upright pyramid may use it.')
    // The key's, Cups', the Empress's and Strength's.
    await expect(guide.getByRole('img', { name: 'Only an upright pyramid' })).toHaveCount(4)
})

test('a wild power is used as the suit chosen for it, and only that suit', async ({ page }) => {
    await openScenario(page, 'Middle game')
    const KING_OF_RODS = 77
    await dealt(page, KING_OF_RODS, [
        { id: 10, x: 0, y: 0, facing: 'up' },
        { id: 5, x: 0, y: 0, facing: 'north' }
    ])
    const panel = page.locator('.panel')
    const suit = (name: string) => panel.getByRole('button', { name })
    const pyramid = (id: number) => page.locator(`[aria-label="Pyramid ${id}"]`)
    await page.locator('.fan .hit[aria-label="King of Rods"]').click()
    await expect(panel).toContainText('choose a suit')
    await expect(pyramid(10)).toHaveAttribute('aria-disabled', 'true')

    // As a cup it grows or adds. Undo steps back through the minion, the suit and the card, and
    // another suit may be taken instead.
    await suit('Cup').click()
    await expect(panel.getByRole('img', { name: 'Cup' })).toBeVisible()
    await pyramid(10).dispatchEvent('click')
    await expect(panel).toContainText('grow a pyramid, or add one')
    const undo = page.getByRole('button', { name: 'Undo', exact: true })
    await undo.click()
    await expect(panel).toContainText('choose a minion')
    await undo.click()
    await expect(panel).toContainText('choose a suit')
    await suit('Coin').click()
    await expect(panel.getByRole('img', { name: 'Coin' })).toBeVisible()
    await pyramid(10).dispatchEvent('click')
    await expect(panel).toContainText("Lay the top card (can't be undone)")
    await undo.click()
    await undo.click()

    // A pyramid of the player's own is grown as a cup, not struck.
    await suit('Cup').click()
    await pyramid(10).dispatchEvent('click')
    await pyramid(5).dispatchEvent('click')
    await page.getByText('History', { exact: true }).click()
    await expect(page.locator('.history')).toContainText(/grew .*on The Moon/)
})

test('the Magician draws a card, then is a wild power that may still be skipped', async ({
    page
}) => {
    await openScenario(page, 'Major 01 magician')
    const panel = page.locator('.panel')
    const hand = page.locator('.hand .fan .hit')
    await expect(hand).toHaveCount(2)
    await page.locator('[aria-label="Space 0, 0"]').click({ force: true })
    await expect(panel.getByRole('button', { name: 'Skip' })).toBeVisible()
    await expect(panel).not.toContainText('choose a suit')
    await panel.getByRole('button', { name: 'Draw', exact: true }).click()
    await expect(hand).toHaveCount(3)
    await expect(panel).toContainText('choose a suit')
    await panel.getByRole('button', { name: 'Cup' }).click()
    await page.locator('[aria-label="Pyramid 5"]').dispatchEvent('click')
    await expect(panel).toContainText('grow a pyramid, or add one')
    await expect(panel.getByRole('button', { name: 'Skip' })).toBeVisible()
})

test('royalty is wild on the board, and Death destroys a larger pyramid at once', async ({
    page
}) => {
    const panel = page.locator('.panel')
    await openScenario(page, 'Suit royalty')
    await page.locator('[aria-label="Space 0, 0"]').click({ force: true })
    await expect(panel).toContainText('Queen of Swords')
    await expect(panel).toContainText('choose a suit')

    await openScenario(page, 'Major 13 death')
    await page.locator('[aria-label="Space 0, 0"]').click({ force: true })
    await expect(panel).toContainText('choose a minion')
    await page.locator('[aria-label="Pyramid 5"]').dispatchEvent('click')
    await panel.getByRole('button', { name: 'Destroy it' }).click()
    await page.getByText('History', { exact: true }).click()
    await expect(page.locator('.history')).toContainText(/destroyed Bob's .*on Eight of Swords/)
})

test('a sword shrinks a pyramid past a size its owner has run out of', async ({ page }) => {
    await openScenario(page, 'Suit swords')
    const file = new URL('../src/scenarios/suit-swords.json', import.meta.url)
    const position = JSON.parse(readFileSync(file, 'utf8'))
    // Bob's other mediums, beside the one already on the board.
    for (const id of [21, 22, 23, 24]) {
        position.state.board.pyramids.push({ id, x: -1, y: 1, facing: 'up' })
    }
    await page.getByLabel('Scenario file').setInputFiles({
        name: 'position.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(position))
    })
    await expect(page.locator('[aria-label="Pyramid 24"]')).toHaveCount(1)
    await page.locator('[aria-label="Space 0, 0"]').click({ force: true })
    await expect(page.locator('.panel')).toContainText('choose a minion')
    await page.locator('[aria-label="Pyramid 5"]').dispatchEvent('click')
    await page.locator('.panel').getByRole('button', { name: 'Shrink to small' }).click()
    await page.getByText('History', { exact: true }).click()
    await expect(page.locator('.history')).toContainText(/shrank Bob's .*on Eight of Swords/)
})

for (const autoPick of [false, true]) {
    test(`the Tower offers the card under a pyramid tapped, Auto-pick minions ${autoPick ? 'on' : 'off'}`, async ({
        page
    }) => {
        const panel = page.locator('.panel')
        await openScenario(page, 'Major 16 tower')
        const file = new URL('../src/scenarios/major-16-tower.json', import.meta.url)
        const position = JSON.parse(readFileSync(file, 'utf8'))
        // Alice's small and medium both point at Bob's medium.
        for (const pyramid of position.state.board.pyramids) {
            if (pyramid.id === 5) pyramid.facing = 'west'
        }
        position.state.board.pyramids.push({ id: 1, x: 0, y: 0, facing: 'west' })
        await page.getByLabel('Scenario file').setInputFiles({
            name: 'position.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(position))
        })
        await expect(page.locator('[aria-label="Pyramid 1"]')).toHaveCount(1)
        if (autoPick) {
            await page.getByRole('button', { name: 'View options' }).click()
            await page.getByRole('menuitemcheckbox', { name: 'Auto-pick minions' }).click()
            await page.keyboard.press('Escape')
        }
        await page.locator('[aria-label="Space 0, 0"]').click({ force: true })
        if (!autoPick) {
            await expect(panel).toContainText('choose a minion')
            await page.locator('[aria-label="Pyramid 5"]').dispatchEvent('click')
        }
        await expect(panel).toContainText('shrink a pyramid or destroy a territory')
        await page.locator('[aria-label="Pyramid 20"]').dispatchEvent('click')
        await expect(panel.getByRole('button', { name: 'Shrink to small' })).toBeVisible()
        await panel.getByRole('button', { name: 'Destroy the Seven of Rods' }).click()
        await page.getByText('History', { exact: true }).click()
        await expect(page.locator('.history')).toContainText('destroyed Seven of Rods')
    })
}

test('a pyramid tapped with cups grows at once', async ({ page }) => {
    const panel = page.locator('.panel')
    await openScenario(page, 'Suit cups')
    await page.locator('[aria-label="Space 0, 0"]').click({ force: true })
    await expect(panel).toContainText('choose a minion')
    await page.locator('[aria-label="Pyramid 5"]').dispatchEvent('click')
    await expect(panel).toContainText('grow a pyramid, or add one')
    await page.locator('[aria-label="Pyramid 5"]').dispatchEvent('click')
    await page.getByText('History', { exact: true }).click()
    await expect(page.locator('.history')).toContainText('grew')
})

test('a player with no pyramids may place one, or draw, pass or call the end', async ({ page }) => {
    await openScenario(page, 'Call the end')
    const file = new URL('../src/scenarios/call-the-end.json', import.meta.url)
    const position = JSON.parse(readFileSync(file, 'utf8'))
    position.state.board.pyramids = []
    await page.getByLabel('Scenario file').setInputFiles({
        name: 'position.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(position))
    })
    const panel = page.locator('.panel')
    await expect(panel).toContainText('Place a small pyramid on any territory')
    for (const name of ['Draw', 'Call the end', 'Pass']) {
        await expect(panel.getByRole('button', { name, exact: true })).toBeVisible()
    }
    await panel.getByRole('button', { name: 'Pass', exact: true }).click()
    await page.getByText('History', { exact: true }).click()
    await expect(page.locator('.history')).toContainText('passed')
})

test('a card may be laid from the deck itself, which stays level with the discards', async ({
    page
}) => {
    await openScenario(page, 'Suit coins')
    const panel = page.locator('.panel')
    const pile = page.locator('.pile .back')
    const level = () =>
        page.evaluate(() => {
            const top = (part: string) => document.querySelector(part)?.getBoundingClientRect().top
            return [top('.pile .back'), top('.pile .empty-pile')]
        })
    await page.locator('[role="button"][aria-label="Space 0, 0"]').dispatchEvent('click')
    await expect(panel).toContainText('choose a minion')
    await page.locator('[aria-label="Pyramid 5"]').dispatchEvent('click')
    await expect(panel).toContainText('Lay the top card')
    await expect(pile).toHaveAccessibleName('Lay the top card')
    const [back, discards] = await level()
    expect(back).toBeDefined()
    expect(back).toBeCloseTo(discards ?? 0, 0)

    const cards = Number(await page.locator('.pile .count').first().textContent())
    await pile.click()
    await expect(page.locator('.pile .count').first()).toHaveText(String(cards - 1))
    await expect(panel).not.toContainText('Lay the top card')
})

test.describe('with motion', () => {
    test.use({ reducedMotion: 'no-preference' })

    test('the second of two cards discarded for a wild power flies onto the first, and back', async ({
        page
    }) => {
        await openScenario(page, 'Middle game')
        const flown = () =>
            page.evaluate(
                () =>
                    new Promise<boolean>((resolve) => {
                        const watcher = new MutationObserver(() => {
                            if (!document.querySelector('.flyer')) return
                            watcher.disconnect()
                            resolve(true)
                        })
                        watcher.observe(document.body, { childList: true, subtree: true })
                        setTimeout(() => resolve(false), 2000)
                    })
            )
        await page.getByRole('button', { name: 'Discard 2 for wild' }).click()
        await page.locator('.fan .hit[aria-label="Two of Cups"]').click()
        const staged = flown()
        // Frame by frame, whether a card is in the air, and how many coins show where it lands.
        const frames = page.evaluate(
            () =>
                new Promise<{ flying: boolean; coins: number }[]>((resolve) => {
                    const seen: { flying: boolean; coins: number }[] = []
                    const start = performance.now()
                    const look = () => {
                        const shown = (selector: string) =>
                            [...document.querySelectorAll(selector)].filter((element) => {
                                const { opacity, visibility } = getComputedStyle(element)
                                return opacity !== '0' && visibility !== 'hidden'
                            }).length
                        if (document.querySelector('.joined .flying')) {
                            seen.push({
                                flying: shown('.flyer') > 0,
                                coins: shown('.joined .flying')
                            })
                        }
                        if (performance.now() - start > 2500) resolve(seen)
                        else requestAnimationFrame(look)
                    }
                    requestAnimationFrame(look)
                })
        )
        await page.locator('.fan .hit[aria-label="Judgement"]').click()
        expect(await staged).toBe(true)
        const seen = await frames
        const inAir = seen.filter(({ flying }) => flying)
        expect(inAir.length).toBeGreaterThan(0)
        // The coin of the card in the air is on that card alone; then both show, to collide.
        expect(inAir.every(({ coins }) => coins === 1)).toBe(true)
        expect(seen.some(({ flying, coins }) => !flying && coins === 2)).toBe(true)
        await expect(page.locator('.flyer')).toHaveCount(0)
        await expect(page.locator('.panel')).toContainText('choose a suit')
        const back = flown()
        await page.getByRole('button', { name: 'Undo', exact: true }).click()
        expect(await back).toBe(true)
        await expect(page.locator('.flyer')).toHaveCount(0)
        await expect(page.locator('.fan .hit[aria-label="Judgement"]')).toBeVisible()
    })

    test('discards taken back come without a shuffle', async ({ page }) => {
        await openScenario(page, 'Middle game')
        await page.locator('.fan .hit[aria-label="Judgement"]').click()
        const cards = page.getByRole('group', { name: 'Cards to take back' })
        const flights = page.evaluate(
            () =>
                new Promise<{ all: number; packed: number }>((resolve) => {
                    const most = { all: 0, packed: 0 }
                    const start = performance.now()
                    const look = () => {
                        const count = (which: string) => document.querySelectorAll(which).length
                        most.all = Math.max(most.all, count('.flyer'))
                        most.packed = Math.max(most.packed, count('.flyer.packed'))
                        if (performance.now() - start > 2500) resolve(most)
                        else requestAnimationFrame(look)
                    }
                    look()
                })
        )
        await cards.getByRole('button', { name: 'Take 2 cards' }).click()
        await expect(page.locator('.discard-pile .count')).toHaveText('2')
        const { all, packed } = await flights
        expect(all).toBeGreaterThan(0)
        expect(packed).toBe(0)
    })

    test('a card put back in the hand, or given up for another, comes without a shuffle', async ({
        page
    }) => {
        await openScenario(page, 'Middle game')
        const panel = page.locator('.panel')
        // The most cards in the air at once as `change` shows, and of those, the most shuffled.
        const flown = async (change: () => Promise<void>) => {
            const most = page.evaluate(
                () =>
                    new Promise<{ all: number; packed: number }>((resolve) => {
                        const seen = { all: 0, packed: 0 }
                        const start = performance.now()
                        const look = () => {
                            const count = (which: string) => document.querySelectorAll(which).length
                            seen.all = Math.max(seen.all, count('.flyer'))
                            seen.packed = Math.max(seen.packed, count('.flyer.packed'))
                            if (performance.now() - start > 1500) resolve(seen)
                            else requestAnimationFrame(look)
                        }
                        look()
                    })
            )
            await change()
            return most
        }
        const deck = await page.locator('.pile .count').first().textContent()
        await page.locator('.fan .hit[aria-label="The Emperor"]').click()
        await expect(panel).toContainText('The Emperor')
        await expect(page.locator('.flyer')).toHaveCount(0)
        const swapped = await flown(() =>
            page.locator('.fan .hit[aria-label="Knight of Swords"]').click()
        )
        await expect(panel).toContainText('Knight of Swords')
        expect(swapped.packed).toBe(0)
        const back = await flown(() =>
            page.getByRole('button', { name: 'Undo', exact: true }).click()
        )
        await expect(panel).toContainText('Play or activate a card')
        expect(back.packed).toBe(0)
        await expect(page.locator('.pile .count').first()).toHaveText(deck ?? '')
    })

    test('a first pyramid placed replays from the history', async ({ page }) => {
        await openScenario(page, 'Suit rods')
        const file = new URL('../src/scenarios/suit-rods.json', import.meta.url)
        const position = JSON.parse(readFileSync(file, 'utf8'))
        const { board } = position.state
        // The first player's, by their numbers.
        board.pyramids = board.pyramids.filter(({ id }: { id: number }) => id >= 15)
        await page.getByLabel('Scenario file').setInputFiles({
            name: 'position.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(position))
        })
        await expect(page.locator('[aria-label^="Pyramid "]')).toHaveCount(board.pyramids.length)
        await page.locator('[aria-label="Space 1, 1"]').dispatchEvent('click')
        await page.getByText('History', { exact: true }).click()
        const placed = page.locator('.history').getByRole('button', { name: /placed a small/ })
        await expect(placed).toHaveCount(1)
        await expect(page.locator('.panel')).toContainText('Play or activate a card')
        await placed.click()
        await expect(page.locator('.history .replaying')).toContainText('placed a small pyramid')
        await expect(page.locator('.history .replaying')).toHaveCount(0)
    })

    test('a card laid from an empty deck waits for the discards to be shuffled', async ({
        page
    }) => {
        await openScenario(page, 'Suit coins')
        const file = new URL('../src/scenarios/suit-coins.json', import.meta.url)
        const position = JSON.parse(readFileSync(file, 'utf8'))
        const { deck, discard } = position.state
        discard.push(...deck.items.splice(0))
        deck.remaining = 0
        await page.getByLabel('Scenario file').setInputFiles({
            name: 'position.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(position))
        })
        const counts = page.locator('.piles .count')
        const cards = discard.length
        await expect(counts).toHaveText(['0', String(cards)])
        await expect(page.locator('.under.bare')).toBeVisible()
        const panel = page.locator('.panel')
        await page.locator('[role="button"][aria-label="Space 0, 0"]').dispatchEvent('click')
        await expect(panel).toContainText('choose a minion')
        await page.locator('[aria-label="Pyramid 5"]').dispatchEvent('click')
        await expect(panel).toContainText('Lay the top card')
        await page.locator('.pile .back').click()
        await expect(page.locator('.flyer.packed')).toHaveCount(10)
        await expect(counts).toHaveText(['0', '0'])
        await expect(counts).toHaveText([String(cards - 1), '0'])
        await expect(page.locator('.flyer')).toHaveCount(0)
    })
})

test('the Sun lays a card tapped in the hand, or the top card from its pile', async ({ page }) => {
    await openScenario(page, 'Major 19 sun')
    const panel = page.locator('.panel')
    const offered = page.locator('.fan .slot[data-offered]')
    await page.locator('[role="button"][aria-label="Space 0, 0"]').dispatchEvent('click')
    await expect(panel).toContainText('choose a minion')
    await page.locator('[aria-label="Pyramid 5"]').dispatchEvent('click')
    await expect(panel).toContainText('lay a card from hand, or from the deck')
    await expect(panel.getByRole('button', { name: /^Lay/ })).toHaveCount(0)
    await expect(offered).toHaveCount(2)
    await expect(page.locator('.pile .back')).toHaveAccessibleName('Lay the top card')

    const cards = await page.locator('.pile .count').first().innerText()
    const name = await offered.first().locator('.hit').getAttribute('aria-label')
    await offered.first().locator('.hit').click()
    await page.getByText('History', { exact: true }).click()
    await expect(page.locator('.history')).toContainText(`laid ${name}`)
    await expect(page.locator('.pile .count').first()).toHaveText(cards)
})

test('the Fool turns over two cards, which lie on it until both are used', async ({ page }) => {
    await openScenario(page, 'Middle game')
    const panel = page.locator('.panel')
    const pile = page.locator('.pile .back')
    const inPlay = () =>
        page
            .locator('.slot.out .hit')
            .evaluateAll((cards) => cards.map((card) => card.getAttribute('aria-label')))
    const open = '[role="button"]:not([aria-disabled="true"])'
    await page.locator('.fan .hit[aria-label="The Fool"]').click()
    await pile.click()
    await expect.poll(inPlay).toEqual(['The Fool', 'King of Rods'])
    // A card that can be used must be.
    await expect(panel).toContainText('choose a minion')
    await expect(panel.getByRole('button', { name: 'Skip' })).toHaveCount(0)

    await page.locator(`${open}[aria-label^="Pyramid"]`).first().dispatchEvent('click')
    await panel.getByRole('button', { name: 'Move here' }).click()
    await expect(pile).toHaveAccessibleName('Turn over the top card')
    expect(await inPlay()).toEqual(['The Fool', 'King of Rods'])
    await pile.click()
    await expect.poll(inPlay).toEqual(['The Fool', 'King of Rods', 'Queen of Rods'])
})

test('it does not ask where every minion stands already', async ({ page }) => {
    await pickMinionsForMe(page)
    await dealt(page, LOVERS, [
        { id: 5, x: 0, y: 0, facing: 'up' },
        { id: 10, x: 1, y: 0, facing: 'up' }
    ])
    await page.locator('.fan .hit[aria-label="The Lovers"]').click()
    await page.locator('[aria-label="Space 0, 2"]').dispatchEvent('click')
    await page.locator('.panel').getByRole('button', { name: /small/i }).click()
    await expect(page.locator('[aria-label="Pyramid 0"]')).toBeAttached()
})

test('the Moon asks which territory a minion stands on, then where to send it', async ({
    page
}) => {
    await pickMinionsForMe(page)
    const panel = page.locator('.panel')
    const space = (at: string) => page.locator(`[aria-label="Space ${at}"]`)
    // Activated where it lies, there is only itself to send.
    await space('0, 0').dispatchEvent('click')
    await expect(panel).toContainText('choose where to send this card')

    // Played from the hand, with pyramids on two cards, one of them pointing at a third.
    await dealt(page, 18, [
        { id: 5, x: 0, y: 0, facing: 'up' },
        { id: 10, x: 1, y: 0, facing: 'west' }
    ])
    await page.locator('.fan .hit[aria-label="The Moon"]').click()
    await expect(panel).toContainText('send the territory a minion stands on')
    await space('0, 0').dispatchEvent('click')
    await expect(panel).toContainText('choose where to send')
    // A tap off the spaces it may go to lets go of it.
    await space('1, 0').dispatchEvent('click')
    await expect(panel).toContainText('send the territory a minion stands on')
    await space('1, 0').dispatchEvent('click')
    await expect(panel).toContainText('choose where to send the Nine of Coins')
    await space('0, 2').dispatchEvent('click')
    await expect(panel).not.toContainText('choose where to send')
    await expect(page.locator('[aria-label="Pyramid 10"]')).toBeAttached()
    await page.getByText('History', { exact: true }).click()
    await expect(page.locator('.history')).toContainText('sent Nine of Coins across the board')
})

test('a stack says how many cards it holds, and opens to look through', async ({ page }) => {
    await openScenario(page, 'Middle game')
    const view = page.getByRole('dialog', { name: 'Cards on this space, the top one first' })
    await page.getByRole('button', { name: '2 cards here: look through them' }).click()
    await expect(view).toContainText(/top.*bottom/i)
    const cards = view.locator('button.hit')
    await expect(cards).toHaveCount(2)
    await expect(cards.first()).toHaveAttribute('aria-label', 'The Sun')
    await expect(cards.last()).toHaveAttribute('aria-label', 'Eight of Rods')
    // A tap draws a card large, though WebKit says its click is a mouse's.
    await cards.first().evaluate((card) => {
        const press = (type: string, pointerType: string) =>
            card.dispatchEvent(new PointerEvent(type, { pointerType, bubbles: true }))
        press('pointerdown', 'touch')
        press('click', 'mouse')
    })
    const large = page.locator('.close-look')
    await expect(large).toBeVisible()
    await large.click()
    await expect(large).toHaveCount(0)
    await expect(view).toBeVisible()
    await page.locator('.panel').click()
    await expect(view).toBeHidden()
})

test('a discard is drawn large by a press, not as the mouse passes over it', async ({ page }) => {
    await openScenario(page, 'Middle game')
    await page.getByRole('button', { name: /^Look through the discard pile/ }).click()
    const view = page.locator('.discard-view')
    const large = page.locator('.close-look')
    const cards = view.locator('.view-card')
    const position = { x: 8, y: 40 }
    await cards.first().hover({ position })
    await cards.nth(1).hover({ position })
    // Longer than a press must be held.
    await page.waitForTimeout(500)
    await expect(large).toHaveCount(0)

    await cards.first().click({ position })
    await expect(large).toBeVisible()
    const [close, pile] = [await large.boundingBox(), await view.boundingBox()]
    if (!close || !pile) throw Error('Both are drawn')
    expect(close.x + close.width).toBeLessThanOrEqual(pile.x)
    await page.mouse.move(5, 5)
    await expect(large).toBeVisible()
    await large.click()
    await expect(large).toHaveCount(0)
    await expect(view).toBeVisible()
})

for (const [screen, viewport] of [
    ['phone', { width: 390, height: 640 }],
    ['desktop', { width: 1280, height: 800 }]
] as const) {
    test(`on a ${screen} the table ends at the hand, with nothing to scroll to below`, async ({
        page
    }) => {
        await page.setViewportSize(viewport)
        await openScenario(page, 'Middle game')
        const spare = () =>
            page
                .locator('.game-column')
                .evaluate((column) => column.scrollHeight - column.clientHeight)
        await expect.poll(spare).toBe(0)
        await page.locator('.fan .slot .hit').first().dispatchEvent('click')
        await expect(page.locator('.panel')).not.toContainText('Play or activate a card')
        await expect.poll(spare).toBe(0)
    })
}

test("a wild power's suit may be tapped on its coin, one card's or two discarded", async ({
    page
}) => {
    await openScenario(page, 'Middle game')
    const KING_OF_RODS = 77
    await dealt(page, KING_OF_RODS, [
        { id: 10, x: 0, y: 0, facing: 'up' },
        { id: 5, x: 0, y: 0, facing: 'north' }
    ])
    const panel = page.locator('.panel')
    const chosen = (suit: string) => panel.getByRole('img', { name: suit })
    const undo = page.getByRole('button', { name: 'Undo', exact: true })
    // The suits' quarters of the coin, tapped where they are drawn.
    const tapQuarter = async (across: number, down: number) => {
        const coin = page.locator('.slot.out .coin.open')
        await expect(coin).toBeVisible()
        const box = await coin.boundingBox()
        if (!box) throw new Error('No coin')
        await page.mouse.click(box.x + box.width * across, box.y + box.height * down)
    }
    await page.locator('.fan .hit[aria-label="King of Rods"]').click()
    await tapQuarter(0.5, 0.15)
    await expect(chosen('Cup')).toBeVisible()
    await undo.click()
    await tapQuarter(0.5, 0.85)
    await expect(chosen('Coin')).toBeVisible()
    await undo.click()
    await undo.click()
    await expect(panel).toContainText('Play or activate a card')

    await panel.getByRole('button', { name: 'Discard 2 for wild' }).click()
    await page.locator('.fan .hit[aria-label="Two of Cups"]').click()
    await page.locator('.fan .hit[aria-label="Judgement"]').click()
    await tapQuarter(0.5, 0.15)
    await expect(chosen('Cup')).toBeVisible()
})

test('a face-down card is destroyed only by a button that says it cannot be undone', async ({
    page
}) => {
    await openScenario(page, 'Middle game')
    const file = new URL('../src/scenarios/middle-game.json', import.meta.url)
    const position = JSON.parse(readFileSync(file, 'utf8'))
    const { board, factions, discard } = position.state
    const THE_TOWER = 16
    for (const { layers } of board.territories) {
        if (layers.includes(THE_TOWER)) layers[layers.indexOf(THE_TOWER)] = discard.shift()
    }
    factions[0].hand[0] = THE_TOWER
    const under = board.territories.find(({ x, y }: { x: number; y: number }) => x === 0 && y === 0)
    position.state.hiddenCards = [
        { id: 0, playerId: factions[1].playerId, cardId: under.layers.pop() }
    ]
    under.layers.push({ hiddenId: 0 })
    board.pyramids = [{ id: 5, x: -1, y: 0, facing: 'east' }]
    await page.getByLabel('Scenario file').setInputFiles({
        name: 'position.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(position))
    })
    const panel = page.locator('.panel')
    await page.locator('.fan .hit[aria-label="The Tower"]').click()
    await page.locator('[aria-label="Pyramid 5"]').dispatchEvent('click')
    await expect(panel).toContainText("(can't be undone)")
    await panel.getByRole('button', { name: /^Destroy/ }).click()
    await expect(panel).not.toContainText('The Tower')
})

test('Judgement shows the top discards over their pile, and takes as many as are chosen', async ({
    page
}) => {
    await openScenario(page, 'Middle game')
    const cards = page.getByRole('group', { name: 'Cards to take back' })
    const pile = page.getByRole('button', { name: 'Choose a card from the discard pile' })
    const undo = page.getByRole('button', { name: 'Undo', exact: true })
    await page.locator('.fan .hit[aria-label="Judgement"]').click()
    // Whichever minion uses it, it does the same, so none is asked for.
    await expect(page.locator('.panel')).toContainText('take up to 2 off the discard pile')
    await expect(cards.getByRole('button', { name: 'Take 2 cards' })).toBeVisible()
    await expect(cards).toContainText('Top of the pile')
    // One frame round all those to be taken, from the top card.
    const framed = async () => (await cards.locator('.taken').boundingBox())?.width ?? 0
    const both = await framed()

    await pile.click()
    await expect(cards).toHaveCount(0)
    await pile.click()
    await cards.getByRole('button', { name: 'Seven of Cups' }).click()
    await expect.poll(framed).toBeLessThan(both * 0.6)
    await cards.getByRole('button', { name: 'Take 1 card' }).click()
    await expect(cards).toHaveCount(0)
    await expect(page.locator('.discard-pile .count')).toHaveText('3')

    await undo.click()
    await cards.getByRole('button', { name: 'Three of Swords' }).click()
    await cards.getByRole('button', { name: 'Take 2 cards' }).click()
    await expect(page.locator('.discard-pile .count')).toHaveText('2')
})

test('the draw that spends the turn lifts the card first, and draws it at a second tap', async ({
    page
}) => {
    await openScenario(page, 'Middle game')
    const panel = page.locator('.panel')
    const draw = panel.getByRole('button', { name: 'Draw', exact: true })
    const deck = page.locator('.pile button.back')
    const lifted = page.locator('.lifted-back')
    const hand = page.locator('.hand .fan .hit')
    await expect(panel).toContainText('Play or activate a card, or Draw')
    const undo = page.getByRole('button', { name: 'Undo', exact: true })
    const held = await hand.count()
    const left = page.locator('.pile').first().locator('.count')
    const cards = Number(await left.innerText())

    await draw.click()
    await expect(lifted).toHaveCount(1)
    await expect(draw).toHaveAttribute('aria-pressed', 'true')
    await undo.click()
    await expect(lifted).toHaveCount(0)

    // Playing a card instead puts it back.
    await deck.click()
    await expect(lifted).toHaveCount(1)
    await hand.first().click()
    await expect(lifted).toHaveCount(0)
    await expect(page.locator('.slot.out')).toHaveCount(1)
    await undo.click()
    await expect(hand).toHaveCount(held)
    await expect(left).toHaveText(String(cards))

    await deck.click()
    await deck.click()
    await expect(left).toHaveText(String(cards - 1))
    await expect(lifted).toHaveCount(0)
})

for (const [width, height] of [
    [568, 320],
    [600, 540]
] as const) {
    test.describe(`a narrow screen held sideways, ${width} × ${height}`, () => {
        test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

        test('leaves the small player cards out, the board taking the height', async ({ page }) => {
            await openScenario(page, 'Middle game')
            await expect(page.locator('.small-card')).toHaveCount(0)
        })
    })
}

test.describe('a phone held upright', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    test("opens on the game, a player's small card turning to the players", async ({ page }) => {
        await openScenario(page, 'Middle game')
        const full = page.locator('.players .card').first()
        const left = async () => (await full.boundingBox())?.x ?? NaN
        expect(await left()).toBeLessThan(0)
        await expect(page.locator('.small-card .score')).toHaveText(
            await page.locator('.players .score .value').allTextContents()
        )
        await page.getByRole('button', { name: /^Alice: .*Show the players$/ }).click()
        await expect.poll(left).toBeGreaterThanOrEqual(0)
        const box = await full.boundingBox()
        expect((box?.x ?? 0) + (box?.width ?? Infinity)).toBeLessThanOrEqual(390)
        await expect(page.getByRole('tab', { name: 'Players' })).toHaveAttribute(
            'aria-selected',
            'true'
        )
    })
})

test('with a mouse, the card pressed is the card pointed at', async ({ page }) => {
    await openScenario(page, 'Middle game')
    // Only what a press lands on is told: nothing is played.
    await page.evaluate(() => {
        const landed: string[] = []
        Object.assign(window, { landed })
        for (const kind of ['pointerdown', 'pointerup', 'click']) {
            const tell = (event: Event) => {
                const { target } = event
                const hit = target instanceof Element ? target.closest('.hit') : null
                landed.push(`${kind} ${hit?.getAttribute('aria-label') ?? 'nothing'}`)
                event.stopPropagation()
                event.preventDefault()
            }
            window.addEventListener(kind, tell, true)
        }
    })
    const hits = page.locator('.fit .fan .hit')
    const count = await hits.count()
    expect(count).toBeGreaterThan(3)
    for (let index = 0; index < count; index++) {
        await page.mouse.move(200, 300)
        await page.waitForTimeout(100)
        // The middle of what shows of the card.
        const at = await hits.nth(index).evaluate((hit) => {
            const { left, right, top, height } = hit.getBoundingClientRect()
            const y = top + height * 0.4
            const xs = Array.from({ length: Math.floor(right - left) }, (_, x) => left + x)
            const own = xs.filter((x) => document.elementFromPoint(x, y) === hit)
            const x = own[Math.floor(own.length / 2)] ?? left
            return { x, y, name: hit.getAttribute('aria-label') }
        })
        await page.mouse.move(at.x, at.y - 120)
        await page.mouse.move(at.x, at.y, { steps: 8 })
        await page.waitForTimeout(100)
        await page.mouse.down()
        await page.mouse.up()
        const landed = await page.evaluate(() => {
            const told: unknown = Reflect.get(window, 'landed')
            return Array.isArray(told) ? told.splice(0) : []
        })
        expect(landed).toEqual([
            `pointerdown ${at.name}`,
            `pointerup ${at.name}`,
            `click ${at.name}`
        ])
    }
})

test('on a phone a hand past six rises no higher, and its piles stay on screen', async ({
    page
}) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await openScenario(page, 'Middle game')
    const file = new URL('../src/scenarios/middle-game.json', import.meta.url)
    const reach = async (cards: number) => {
        const position = JSON.parse(readFileSync(file, 'utf8'))
        const { deck, factions } = position.state
        const drawn = deck.items.splice(0, cards - factions[0].hand.length)
        factions[0].hand.push(...drawn)
        factions[0].handCount = cards
        deck.remaining = deck.items.length
        await page.getByLabel('Scenario file').setInputFiles({
            name: 'position.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(position))
        })
        await expect(page.locator('.fit .fan .hit')).toHaveCount(cards)
        return page.locator('.fit').evaluate((fit) => {
            const tops = [...fit.querySelectorAll('.fan .face')].map(
                (face) => face.getBoundingClientRect().top
            )
            const piles = [...fit.querySelectorAll('.pile')].map(
                (pile) => pile.getBoundingClientRect().right
            )
            const { top, right } = fit.getBoundingClientRect()
            return { rise: top - Math.min(...tops), spill: Math.max(...piles) - right }
        })
    }
    const six = await reach(6)
    const ten = await reach(10)
    expect(ten.rise).toBeLessThan(six.rise + 2)
    expect(ten.spill).toBeLessThanOrEqual(0)
})

test('while waiting, the panel tells all the last turn did', async ({ page }) => {
    await openScenario(page, 'Major 08 strength')
    const panel = page.locator('.panel')
    const offered = (what: string) =>
        page.locator(`[aria-label^="${what} "][aria-disabled="false"]`).first()
    await page.locator('[aria-label="Space 0, 0"]').dispatchEvent('click')
    for (let add = 0; add < 2; add++) {
        await expect(panel).toContainText('choose a minion')
        await offered('Pyramid').dispatchEvent('click')
        await expect(panel).toContainText('or add one')
        await offered('Space').dispatchEvent('click')
        await panel.getByRole('button', { name: /small/i }).dispatchEvent('click')
    }
    await expect(panel).toContainText('Play or activate a card')
    await page.getByRole('button', { name: 'Options', exact: true }).click()
    await page.getByText('Protected mode').click()
    await page.getByLabel('Protected view').selectOption({ index: 0 })
    await expect(panel).toContainText(/Alice\s*activated Strength, then added/)
    await expect(panel.getByRole('img', { name: 'a small pyramid' })).toHaveCount(2)
})

test('a card of the hand held is drawn large, and the tap that puts it away plays nothing', async ({
    page
}) => {
    await openScenario(page, 'Middle game')
    const panel = page.locator('.panel')
    const large = page.locator('.close-look')
    const card = page.locator('.fan .slot').nth(1)
    const box = await card.boundingBox()
    if (!box) throw Error('The hand is shown')
    const at = { x: box.x + 12, y: box.y + box.height * 0.6 }
    await page.mouse.move(at.x, at.y)
    await page.mouse.down()
    await expect(large).toBeVisible()
    // A slip of the finger as it is read is no drag, and letting go is no tap.
    await page.mouse.move(at.x + 14, at.y, { steps: 4 })
    await expect(page.locator('.slot.dragged')).toHaveCount(0)
    await page.mouse.up()
    await expect(large).toBeVisible()
    await expect(panel).toContainText('Play or activate a card')
    await page.mouse.click(at.x, at.y)
    await expect(large).toBeHidden()
    await expect(panel).toContainText('Play or activate a card')
    await page.mouse.click(at.x, at.y)
    await expect(panel).not.toContainText('Play or activate a card')
})

test('a drag begun before the hold is up draws no card large', async ({ page }) => {
    await openScenario(page, 'Middle game')
    const box = await page.locator('.fan .slot').nth(1).boundingBox()
    if (!box) throw Error('The hand is shown')
    const at = { x: box.x + 12, y: box.y + box.height * 0.6 }
    await page.mouse.move(at.x, at.y)
    await page.mouse.down()
    // Just past where a drag begins, then held still for longer than a hold takes.
    await page.mouse.move(at.x + 9, at.y)
    await expect(page.locator('.slot.dragged')).toHaveCount(1)
    await page.waitForTimeout(600)
    await expect(page.locator('.close-look')).toHaveCount(0)
    await page.mouse.up()
})

test('a card read large that leaves the hand takes no tap with it', async ({ page }) => {
    await openScenario(page, 'Major 01 magician')
    const panel = page.locator('.panel')
    const large = page.locator('.close-look')
    const hand = page.locator('.hand .fan .hit')
    await page.locator('[aria-label="Space 0, 0"]').click({ force: true })
    await panel.getByRole('button', { name: 'Draw', exact: true }).click()
    await expect(hand).toHaveCount(3)
    const box = await hand.last().boundingBox()
    if (!box) throw Error('The hand is shown')
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.6)
    await page.mouse.down()
    await expect(large).toBeVisible()
    await page.mouse.up()
    // Back to before it was drawn.
    await page.keyboard.press('ArrowLeft')
    await expect(hand).toHaveCount(2)
    await expect(large).toHaveCount(0)
    await page.getByRole('tab', { name: 'History' }).click()
    await expect(page.locator('.history')).toBeVisible()
})
