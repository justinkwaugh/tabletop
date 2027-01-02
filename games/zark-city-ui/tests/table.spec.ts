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
}

test('a pyramid moved onto the last card of a power block wins', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
    })
    await openScenario(page, 'Near a win')
    await page.locator('[aria-label="Pyramid 1"]').click({ force: true })
    await expect(page.locator('.panel')).toContainText('Move, Grow, or Spawn a')
    await page.locator('[aria-label="Space 1, 1"]').click({ force: true })
    await expect(page.locator('.panel')).toContainText('Alice won')
    await expect(page.locator('.panel')).toContainText('power block')
    expect(errors).toEqual([])
})

test('an attack takes only the cards it needs', async ({ page }) => {
    await openScenario(page, 'Near a win')
    const tap = (name: string) =>
        page.locator(`.fan button.hit[aria-label="${name}"]`).dispatchEvent('click')
    const panel = page.locator('.panel')
    await tap('Ace of Hearts')
    await expect(panel).toContainText('Fly a card you occupy, or attack a small')
    // The king alone is enough, and the ace goes back; tapped again, it is not taken.
    await tap('King of Stars')
    await expect(panel).toHaveText('Attack a pyramid (strength 3)')
    await tap('Ace of Hearts')
    await expect(panel).toHaveText('Attack a pyramid (strength 3)')
    await page.locator('[aria-label="Pyramid 12"]').click({ force: true })
    await expect(panel).toContainText('Demolish')
    await expect(panel).toContainText('+1 card for overpowering')
})

test('the cards to discard go by a tap on the pile, once enough are chosen', async ({ page }) => {
    // Five cards in hand and three drawn: two over the six that may be kept.
    await openScenario(page, 'Court cards')
    const panel = page.locator('.panel')
    const pile = page.locator('.open-pile')
    const cards = page.locator('.fan button.hit')
    // The first press lifts them off the deck, the second draws them.
    const draw = panel.getByRole('button', { name: 'Draw 3' })
    await draw.click()
    await draw.click()
    await expect(panel).toContainText('Discard 2 cards')
    await cards.nth(0).dispatchEvent('click')
    await expect(page.locator('.offering')).toHaveCount(0)
    await cards.nth(1).dispatchEvent('click')
    await expect(page.locator('.offering')).toHaveCount(1)
    await expect(pile).toHaveAccessibleName('Discard them')
    await pile.click()
    await expect(panel).not.toContainText('Discard')
    await expect(pile).toHaveAccessibleName('Look through the discard pile, 2 cards')
})

test('a power block an opponent is a card short of is marked, if asked for', async ({ page }) => {
    await openScenario(page, 'Near a win')
    const frame = page.locator('svg.board .fx path')
    const draw = page.locator('.panel').getByRole('button', { name: 'Draw 3' })
    await draw.click()
    await draw.click()
    // Bob's turn, Alice alone on two sevens of three.
    await expect(page.locator('.panel')).toContainText('to begin your turn')
    await expect(frame).toHaveCount(0)
    await page.getByRole('button', { name: 'View options' }).click()
    await page.locator('.view-menu .list button', { hasText: 'Mark near wins' }).click()
    await expect(frame).not.toHaveCount(0)
})

test('only what can be drawn is offered, and a pass once there is nothing', async ({ page }) => {
    await openScenario(page, 'Last card')
    const panel = page.locator('.panel')
    const draw = panel.getByRole('button', { name: 'Draw 1' })
    await draw.click()
    await expect(page.locator('.lifted-back')).toHaveCount(1)
    await draw.click()
    // Bob's turn has no card to start with, and his pass shows nothing, so he may take it back.
    const pass = panel.getByRole('button', { name: 'Pass' })
    await pass.click()
    await expect(panel).toContainText('Pass')
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(pass).toBeVisible()
})

test('a number card is offered only where it can be built', async ({ page }) => {
    await openScenario(page, 'Hemmed in')
    const card = (name: string) => page.locator(`.fan button.hit[aria-label="${name}"]`)
    await expect(card('King of Hearts')).toHaveCount(1)
    await card('Nine of Hearts').dispatchEvent('click')
    await expect(page.locator('.panel')).not.toContainText('build')
    await card('King of Hearts').dispatchEvent('click')
    await expect(page.locator('.panel')).toContainText('Attack')
})

test('only the pyramids standing upright are fetched', async ({ page }) => {
    const fetched: string[] = []
    page.on('request', (request) => {
        const look = /\/(?:flat|tilted)-[^/?]+\.webp/.exec(request.url())
        if (look && request.resourceType() === 'image') fetched.push(look[0])
    })
    await openScenario(page, 'Near a win')
    await expect.poll(() => new Set(fetched).size).toBe(12)
    expect(fetched.filter((name) => !name.includes('-up'))).toEqual([])
})

test('the cards turn dark and light from the view menu, and stay as left', async ({ page }) => {
    await openScenario(page, 'Court cards')
    const menu = page.getByRole('button', { name: 'View options' })
    const dark = page.locator('.view-menu .list button', { hasText: 'Dark cards' })
    const stock = (fill: string) => page.locator(`rect[fill="${fill}"]`)
    await expect(stock('#fffdf7')).not.toHaveCount(0)
    await expect(stock('#1d2029')).toHaveCount(0)
    await menu.click()
    await expect(page.locator('.view-menu .list')).not.toContainText('Minimal faces')
    await dark.click()
    await expect(stock('#fffdf7')).toHaveCount(0)
    await expect(stock('#1d2029')).not.toHaveCount(0)
    await openScenario(page, 'Court cards')
    await expect(stock('#1d2029')).not.toHaveCount(0)
    await menu.click()
    await dark.click()
    await expect(stock('#1d2029')).toHaveCount(0)
})

test('the corner numbers are drawn larger and upright, if asked for', async ({ page }) => {
    await openScenario(page, 'Near a win')
    const figure = page.locator('.fan .index path:last-child').first()
    const turned = page.locator('.index[transform*="rotate(180)"]')
    const scale = async () =>
        Number(/scale\(([\d.]+)\)/.exec((await figure.getAttribute('transform')) ?? '')?.[1])
    const settled = await scale()
    await expect(turned).not.toHaveCount(0)
    await page.getByRole('button', { name: 'View options' }).click()
    await page.getByRole('menuitemcheckbox', { name: 'Upright bottom numbers' }).click()
    await expect(turned).toHaveCount(0)
    await page.getByRole('menuitem', { name: /^Number size/ }).click()
    await page.getByRole('slider', { name: 'Number size' }).fill('1.5')
    await expect.poll(scale).toBeCloseTo(settled * 1.5, 2)
    await expect(page.getByRole('menuitemcheckbox', { name: 'Large numerals' })).toBeHidden()
})

test('the last turn is marked in its player’s color, in the colorblind palette too', async ({
    page
}) => {
    await openScenario(page, 'Attack every size')
    await expect(page.locator('.panel')).toContainText('Choose a card')
    await page.locator('.fan button.hit[aria-label="King of Stars"]').dispatchEvent('click')
    await expect(page.locator('.panel')).toContainText('Attack a')
    await page.locator('[aria-label="Pyramid 9"]').dispatchEvent('click')
    await page.getByRole('button', { name: 'Demolish' }).click()
    await expect(page.locator('.panel')).toContainText('1 card down to six')
    const discard = page.locator('.panel').getByRole('button', { name: 'Discard' })
    // A press goes unheard while the attack still plays.
    await expect(async () => {
        const queen = page.locator('.fan button.hit[aria-label="Queen of Hearts"]')
        if (await discard.isDisabled()) await queen.dispatchEvent('click')
        await expect(discard).toBeEnabled({ timeout: 1000 })
    }).toPass()
    await discard.click()
    const marks = page.locator('.recent .recent-line')
    await expect(marks.first()).toBeAttached()
    const strokes = () =>
        marks.evaluateAll((lines) => lines.map((line) => getComputedStyle(line).stroke))
    const usual = await strokes()
    expect(usual).not.toContain('none')
    await page.locator('#harness-options').click()
    await page.locator('label', { hasText: 'Colorblind palette' }).first().click()
    await expect.poll(strokes).not.toEqual(usual)
    expect(await strokes()).not.toContain('none')
})

test.describe('with motion', () => {
    test.use({ reducedMotion: 'no-preference' })

    test('three cards lift off the pile as a fan, and each flies to the hand from its place', async ({
        page
    }) => {
        await openScenario(page, 'Near a win')
        const deck = page.locator('.pile button.back')
        const lifted = page.locator('.lifted-back')
        const left = page.locator('.pile').first().locator('.count')
        await expect(left).toHaveText('54')
        const middles = (selector: string) =>
            page.locator(selector).evaluateAll((cards) =>
                cards.map((card) => {
                    const { left, width } = card.getBoundingClientRect()
                    return left + width / 2
                })
            )
        const settled = () =>
            page.waitForFunction(() =>
                [...document.querySelectorAll('.lifted-back, .pile .count')].every(
                    (card) => card.getAnimations().length === 0
                )
            )

        await deck.click()
        await expect(lifted).toHaveCount(3)
        await page.getByRole('button', { name: 'Undo', exact: true }).click()
        await expect(lifted).toHaveCount(0)

        // Without the pointer over the pile, which raises it and its count further.
        await settled()
        const chip = await left.boundingBox()
        await deck.dispatchEvent('click')
        await expect(lifted).toHaveCount(3)
        await settled()
        expect(await left.boundingBox()).toEqual(chip)
        // The pile's top card, last, is fanned left and leaves first.
        const hung = (await middles('.lifted-back')).toReversed()
        expect(hung).toEqual(hung.toSorted((a, b) => a - b))
        const flew = page.waitForFunction(() => {
            const flying = [...document.querySelectorAll('.flyer.face-down')]
            return (
                flying.length === 3 &&
                flying.map((card) => {
                    const { left, width } = card.getBoundingClientRect()
                    return left + width / 2
                })
            )
        })
        await deck.click()
        const start = await (await flew).jsonValue()
        if (!start) throw Error('Three cards fly')
        for (const [index, x] of start.entries()) expect(Math.abs(x - hung[index])).toBeLessThan(6)
        await expect(left).toHaveText('51')
        await expect(page.locator('.flyer')).toHaveCount(0)
    })

    test('the discards are shuffled into a new deck, and the rest of the draw dealt from it', async ({
        page
    }) => {
        await openScenario(page, 'Reshuffle')
        const draw = page.locator('.panel').getByRole('button', { name: 'Draw 3' })
        const counts = page.locator('.piles .count')
        const pack = page.locator('.flyer.packed')
        await expect(counts).toHaveText(['1', '56'])
        await draw.click()
        // The deck has only one to lift.
        await expect(page.locator('.lifted-back')).toHaveCount(1)
        await draw.click()
        await expect(pack).toHaveCount(10)
        await expect(counts).toHaveText(['0', '0'])
        await expect(page.locator('.under.bare')).toBeVisible()
        await expect(counts).toHaveText(['54', '0'])
        await expect(pack).toHaveCount(0)
        await expect(page.locator('.under.bare')).toHaveCount(0)
        await expect(page.locator('.panel')).toContainText('Draw a card to begin your turn')
    })

    test('a shuffle that leaves the deck as large as it was is shown', async ({ page }) => {
        await openScenario(page, 'Reshuffle')
        const counts = page.locator('.piles .count')
        await expect(counts).toHaveText(['1', '56'])
        const file = new URL('../src/scenarios/reshuffle.json', import.meta.url)
        const position = JSON.parse(readFileSync(file, 'utf8'))
        position.state.discard.splice(3)
        await page.getByLabel('Scenario file').setInputFiles({
            name: 'position.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(position))
        })
        const pack = page.locator('.flyer.packed')
        await expect(counts).toHaveText(['1', '3'])
        const draw = page.locator('.panel').getByRole('button', { name: 'Draw 3' })
        await draw.click()
        await draw.click()
        await expect(pack).toHaveCount(3)
        await expect(counts).toHaveText(['1', '0'])
        await expect(pack).toHaveCount(0)
    })

    test('a card is lifted before it is bid', async ({ page }) => {
        await openScenario(page, 'Opening bids')
        const panel = page.locator('.panel')
        const lifted = page.locator('.fan .lifted button.hit')
        const tap = (name: string) =>
            page.locator(`.fan button.hit[aria-label="${name}"]`).dispatchEvent('click')
        await tap('Two of Stars')
        await expect(lifted).toHaveAccessibleName('Two of Stars')
        await expect(panel).toHaveText('Bid Two of Stars')
        await tap('Ten of Clubs')
        await expect(lifted).toHaveCount(1)
        await expect(lifted).toHaveAccessibleName('Ten of Clubs')
        await page.getByRole('button', { name: 'Undo' }).first().click()
        await expect(lifted).toHaveCount(0)
        await expect(panel).toContainText('Blind bid')
        await tap('Ten of Clubs')
        await panel.getByRole('button', { name: 'Bid', exact: true }).click()
        await expect(page.locator('.fan button.hit[aria-label="Four of Spades"]')).toHaveCount(1)
        await expect(lifted).toHaveCount(0)
    })

    test('a bid sent is held out over the hand until it is laid', async ({ page }) => {
        await openScenario(page, 'Opening bids')
        await page.getByRole('button', { name: 'Options' }).click()
        await page.getByText('Protected mode').click()
        const view = page.getByLabel('Protected view')
        const see = async (seat: number) => {
            await view.selectOption({ index: seat })
            await expect(page.locator('.panel')).toContainText(/Blind bid|You bid/)
        }
        const out = page.locator('.fan .slot.out button.hit')
        const bid = async () => {
            // A press goes unheard while the view changes.
            await expect(async () => {
                await page.locator('.fan .choosable button.hit').first().dispatchEvent('click')
                await page
                    .locator('.panel')
                    .getByRole('button', { name: 'Bid', exact: true })
                    .click({ timeout: 1000 })
            }).toPass()
        }
        await see(0)
        await expect(out).toHaveCount(0)
        await bid()
        await expect(out).toHaveCount(1)
        const name = await out.getAttribute('aria-label')
        await expect(page.locator('.panel')).toContainText(`You bid ${name}`)
        // Another player sees nothing of it, nor does a spectator.
        await see(1)
        await expect(out).toHaveCount(0)
        await view.selectOption('spectator')
        await expect(page.getByLabel(/, \d+ cards in hand$/)).toBeVisible()
        await expect(out).toHaveCount(0)
        await see(0)
        await expect(out).toHaveAccessibleName(name ?? '')
        await page.getByRole('button', { name: 'Undo' }).first().click()
        await expect(out).toHaveCount(0)
        await bid()
        await expect(out).toHaveCount(1)
        for (const seat of [1, 2]) {
            await see(seat)
            await bid()
        }
        // Shown, the first player's is laid at once; each other's stays out until it is laid, and is
        // marked while that is to be done.
        const chosen = page.locator('.fan .slot.out .chosen .card-ring')
        const turnTo = async () => {
            for (const seat of [0, 1, 2]) {
                await view.selectOption({ index: seat })
                await expect(page.locator('.panel')).not.toContainText('You bid')
                await expect(page.locator('.flyer')).toHaveCount(0)
                if ((await chosen.count()) > 0) return seat
            }
            return undefined
        }
        for (const left of [1, 0]) {
            expect(await turnTo()).toBeDefined()
            await expect(page.locator('.panel')).toContainText('lay your starting card')
            const opening = page.locator('[aria-label^="Space "][aria-disabled="false"]')
            await opening.first().dispatchEvent('click')
            await expect(out).toHaveCount(0)
            if (left === 0) expect(await turnTo()).toBeUndefined()
        }
    })

    test('a starting card laid replays from the history', async ({ page }) => {
        await openScenario(page, 'Opening bids')
        // The first press lifts the card, the second bids it, and the next player's hand follows. A
        // press goes unheard while the last bid still plays.
        for (const name of ['Two of Stars', 'Four of Spades', 'Ten of Stars']) {
            const card = page.locator(`.fan button.hit[aria-label="${name}"]`)
            await expect(card).toHaveCount(1)
            await expect(async () => {
                if ((await card.count()) > 0) await card.dispatchEvent('click')
                await expect(card).toHaveCount(0, { timeout: 1000 })
            }).toPass()
        }
        await expect(page.locator('.panel')).toContainText('lay your starting card')
        const opening = page.locator('[aria-label^="Space "][aria-disabled="false"]')
        await opening.first().dispatchEvent('click')
        await page.getByText('History', { exact: true }).click()
        const laid = page.locator('.history').getByRole('button', { name: /started on/ })
        await expect(laid).toHaveCount(1)
        await expect(page.locator('.flyer')).toHaveCount(0)
        await laid.click()
        await expect(page.locator('.history .replaying')).toContainText('started on')
        await expect(page.locator('.history .replaying')).toHaveCount(0)
        await expect(laid).toHaveCount(1)
    })

    test('History takes a reshuffle back at once, and plays it again if asked', async ({
        page
    }) => {
        await openScenario(page, 'Reshuffle')
        const draw = page.locator('.panel').getByRole('button', { name: 'Draw 3' })
        await draw.click()
        await draw.click()
        const counts = page.locator('.piles .count')
        await expect(counts).toHaveText(['54', '0'])
        const back = page.getByRole('button', { name: 'step backwards' })
        // Its presses go unheard while the cards still fly.
        await expect(page.locator('.flyer')).toHaveCount(0)
        await back.click()
        await expect(counts).toHaveText(['1', '56'])
        await expect(page.locator('.flyer')).toHaveCount(0)
        await page.getByRole('button', { name: 'step forwards' }).click({ modifiers: ['Shift'] })
        await expect(page.locator('.flyer.packed')).toHaveCount(10)
        await expect(counts).toHaveText(['54', '0'])
        await expect(page.locator('.flyer')).toHaveCount(0)
        await back.click()
        await expect(counts).toHaveText(['1', '56'])
        await expect(page.locator('.flyer')).toHaveCount(0)
        await expect(page.locator('.discard-pile .top').last()).toBeVisible()
    })

    test('a spectator sees the card spent land on the discards before they are shuffled', async ({
        page
    }) => {
        await openScenario(page, 'Attack every size')
        await expect(page.locator('.panel')).toContainText('Choose a card')
        const file = new URL('../src/scenarios/attack-every-size.json', import.meta.url)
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
        const flyers = page.locator('.flyer')
        await expect(counts).toHaveText(['0', String(discard.length)])
        // Worth three, against a small pyramid: two cards come back.
        await page.locator('.fan button.hit[aria-label="King of Stars"]').dispatchEvent('click')
        await page.locator('[aria-label="Pyramid 9"]').dispatchEvent('click')
        await page.getByRole('button', { name: 'Demolish' }).click()
        const after = [String(discard.length - 1), '0']
        await expect(counts).toHaveText(after)
        await expect(flyers).toHaveCount(0)

        await page.locator('#harness-options').click()
        await page.locator('label', { hasText: 'Protected mode' }).first().click()
        await page.getByLabel('Protected view').selectOption('spectator')
        // Backs, which cannot be tapped.
        await expect(page.locator('.fan .slot')).not.toHaveCount(0)
        await expect(page.locator('.fan button.hit')).toHaveCount(0)
        await page.getByRole('button', { name: 'step backwards' }).click()
        await expect(counts).toHaveText(['0', String(discard.length)])
        await expect(flyers).toHaveCount(0)
        await page.getByRole('button', { name: 'step forwards' }).click({ modifiers: ['Shift'] })
        // The one card seen by its face, out of a hand of backs.
        await expect(page.locator('.flyer:not(.packed) > svg')).toHaveCount(1)
        await expect(page.locator('.flyer.packed')).toHaveCount(10)
        await expect(counts).toHaveText(after)
        await expect(flyers).toHaveCount(0)
    })

    test('Undo pressed as a move plays ends it there and takes it back, and it alone', async ({
        page
    }) => {
        await openScenario(page, 'Attack every size')
        const pyramids = page.locator('[aria-label^="Pyramid "]')
        await expect(pyramids).toHaveCount(4)
        await page.locator('.fan button.hit[aria-label="King of Stars"]').dispatchEvent('click')
        await page.locator('[aria-label="Pyramid 15"]').dispatchEvent('click')
        await page.getByRole('button', { name: 'Demolish' }).click()
        await expect(page.locator('.fx path').first()).toBeAttached()
        const undo = page.getByRole('button', { name: 'Undo' })
        await undo.dispatchEvent('click')
        await undo.dispatchEvent('click')
        // Long before the crane would have swung its ball and gone.
        await expect(pyramids).toHaveCount(4, { timeout: 600 })
        await expect(page.locator('.fx path')).toHaveCount(0, { timeout: 600 })
        await expect(page.locator('.panel')).toContainText('Choose a card or a pyramid')
    })
})
