import { expect, test, type Page } from '@playwright/test'
import { startInEarlierPanes } from './earlierPanes.js'

test.beforeEach(({ page }) => startInEarlierPanes(page))

/** Turns the title's published artwork on or off from the table's Display settings. */
async function setPublishedArtwork(page: Page, on: boolean) {
    await page.getByRole('button', { name: 'Display', exact: true }).click()
    const lookAndFeel = page.getByRole('tab', { name: 'Look & feel', exact: true })
    if (await lookAndFeel.isVisible()) await lookAndFeel.click()
    const toggle = page.getByRole('switch', { name: 'Published artwork', exact: true })
    if ((await toggle.getAttribute('aria-checked')) !== String(on)) await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', String(on))
    await closeDisplay(page)
}

async function closeDisplay(page: Page) {
    const modalClose = page.getByRole('button', { name: 'Close display', exact: true })
    if (await modalClose.isVisible()) await modalClose.click()
    else await page.getByRole('button', { name: 'Display', exact: true }).click()
    await expect(page.getByRole('switch', { name: 'Published artwork', exact: true })).toHaveCount(
        0
    )
}

for (const width of [1280, 390]) {
    test(`published board preserves tile selections, history and Undo at ${width}px`, async ({
        page
    }) => {
        const errors: string[] = []
        page.on('pageerror', (error) => errors.push(error.message))
        await page.setViewportSize({ width, height: 960 })
        await page.goto('/table')
        const scene = page.locator('.map-scene')
        const hex = page.locator('[data-map-location="K17"]')
        await page.getByRole('button', { name: 'Display', exact: true }).waitFor()
        const initialPageWidth = await page.evaluate(() => document.documentElement.scrollWidth)
        await setPublishedArtwork(page, true)
        await expect(scene).toHaveAttribute('width', '2048')
        await expect(scene).toHaveAttribute('height', '1322')
        await expect(scene).toHaveAttribute('data-presentation', 'published')
        await expect
            .poll(async () => {
                const board = await scene.boundingBox()
                const area = await page.locator('.map-area').boundingBox()
                return (
                    !!board &&
                    !!area &&
                    board.width <= area.width + 1 &&
                    board.height <= area.height + 1
                )
            })
            .toBe(true)
        await expect(scene.locator('[data-map-layer="board-artwork"]')).toHaveCount(1)
        await expect(scene.locator('[data-map-layer="outlines"] polygon')).toHaveCount(0)
        await expect(scene.locator('[data-placed="false"] .tile-artwork')).toHaveCount(0)
        await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled()
        await hex.click()
        await page.locator('[data-map-tile-choice="18xx:8"]').click()
        await expect(hex.locator('.tile-artwork')).toHaveCount(1)
        await expect(hex.locator('[data-tile-grain]')).toHaveCount(1)
        // Rearranged offboards: England's H6 and H8 move to their printed cells.
        await expect(scene.locator('[data-map-location="H6"]')).toHaveAttribute(
            'transform',
            /translate\(675 /
        )
        await expect(scene.locator('[data-map-location="H8"]')).toHaveAttribute(
            'transform',
            /translate\(600 /
        )
        await setPublishedArtwork(page, false)
        await expect(scene).toHaveAttribute('data-presentation', 'generic')
        await expect(
            page.getByRole('button', { name: 'Accept track lay', exact: true })
        ).toBeVisible()
        await setPublishedArtwork(page, true)
        await page.getByRole('button', { name: 'Accept track lay', exact: true }).click()
        await expect(hex).toHaveAttribute('data-placed', 'true')
        await expect(hex.locator('.tile-artwork')).toHaveCount(1)
        await page.getByRole('button', { name: 'step backwards', exact: true }).click()
        await expect(hex).toHaveAttribute('data-placed', 'false')
        await expect(hex.locator('.tile-artwork')).toHaveCount(0)
        await expect(scene).toHaveAttribute('data-presentation', 'published')
        await page.getByRole('button', { name: 'go to current', exact: true }).click()
        await expect(hex.locator('.tile-artwork')).toHaveCount(1)
        await page.getByRole('button', { name: 'Undo', exact: true }).click()
        await expect(hex.locator('.tile-artwork')).toHaveCount(0)
        await expect
            .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
            .toBe(initialPageWidth)
        await page.getByLabel('Game', { exact: true }).selectOption('1889')
        await page.getByRole('button', { name: 'Display', exact: true }).click()
        await expect(
            page.getByRole('switch', { name: 'Published artwork', exact: true })
        ).toHaveCount(0)
        await closeDisplay(page)
        await expect(scene).toHaveAttribute('data-presentation', 'generic')
        expect(errors).toEqual([])
    })
}

test('published artwork swaps token art and private cards', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto('/table')
    const publishedTokens = page.locator('image[href*="published/tokens/"]')
    await page.getByRole('button', { name: 'Display', exact: true }).waitFor()
    await expect(publishedTokens).toHaveCount(0)
    await setPublishedArtwork(page, true)
    await expect.poll(() => publishedTokens.count()).toBeGreaterThan(0)
    await setPublishedArtwork(page, false)
    await expect(publishedTokens).toHaveCount(0)

    await page.getByLabel('Position', { exact: true }).selectOption('opening')
    const cardImages = page.locator('[data-card-image] img')
    const offers = page.getByRole('region', { name: 'Auction offers' })
    await setPublishedArtwork(page, true)
    const peirLot = offers.locator('button.name', { hasText: 'PEIR' }).first()
    await peirLot.click()
    await expect(cardImages).toHaveCount(1)
    await expect(cardImages.first()).toHaveAttribute('src', /published\/peirs\/v2\//)
    await page.keyboard.press('Escape')
    await expect(cardImages).toHaveCount(0)
    const privateOffer = offers.getByRole('button', { name: /^Offer (?!PEIR )/ }).first()
    const privateName = (await privateOffer.getAttribute('aria-label'))?.replace(/^Offer /, '')
    if (!privateName) throw new Error('The opening offers a private company')
    await privateOffer.click()
    const bidding = page.getByRole('article', { name: 'Current auction' })
    await expect(bidding.locator('[data-card-image] img')).toHaveAttribute(
        'src',
        /published\/privates\//
    )
    await bidding.getByRole('button', { name: `Show ${privateName} card`, exact: true }).click()
    await expect(page.getByRole('dialog', { name: privateName })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: privateName })).toHaveCount(0)
    await page.getByRole('button', { name: 'Bid', exact: true }).click()
    await page.getByRole('button', { name: 'step backwards', exact: true }).click()
    const summary = page.getByRole('region', { name: 'Position summary' })
    await expect(summary).toContainText(`offered ${privateName}`)
    await page.getByRole('button', { name: 'go to current', exact: true }).click()
    await setPublishedArtwork(page, false)
    await expect(cardImages).toHaveCount(0)
    await expect(bidding.locator('.private-card h3')).toHaveText(privateName)
    expect(errors).toEqual([])
})

async function holdPublishedImages(page: Page, url: RegExp) {
    let release = () => {}
    const held = new Promise<void>((resolve) => {
        release = resolve
    })
    await page.route(url, async (route) => {
        if (route.request().resourceType() === 'image') await held
        await route.continue()
    })
    return release
}

async function offerPeirShare(page: Page) {
    await page.goto('/table')
    await page.getByLabel('Position', { exact: true }).selectOption('opening')
    await setPublishedArtwork(page, true)
    const offers = page.getByRole('region', { name: 'Auction offers' })
    const peirOffer = offers.getByRole('button', { name: /^Offer PEIR / }).first()
    const peirName = (await peirOffer.getAttribute('aria-label'))?.replace(/^Offer /, '')
    if (!peirName) throw new Error('The opening offers a PEIR share')
    await peirOffer.click()
    return { peirName, bidding: page.getByRole('article', { name: 'Current auction' }) }
}

test('published auction card names its lot until the image arrives', async ({ page }) => {
    const releaseCards = await holdPublishedImages(page, /published\/(peirs|privates)\//)
    const { peirName, bidding } = await offerPeirShare(page)
    await expect(bidding.locator('.private-card h3')).toBeVisible()
    await expect(bidding.locator('.private-card h3')).toHaveText(peirName)
    await expect(bidding.locator('[data-card-image] img')).toBeHidden()

    releaseCards()
    await expect(bidding.locator('[data-card-image] img')).toBeVisible()
    await expect(bidding.locator('.private-card h3')).toHaveCount(0)
})

test('published auction card keeps naming its lot when the image fails', async ({ page }) => {
    await page.route(/published\/(peirs|privates)\//, (route) =>
        route.request().resourceType() === 'image' ? route.abort() : route.continue()
    )
    const { peirName, bidding } = await offerPeirShare(page)
    await expect(bidding.locator('.private-card h3')).toBeVisible()
    await expect(bidding.locator('.private-card h3')).toHaveText(peirName)
    await expect(bidding.locator('[data-card-image] img')).toBeHidden()
})

test('published train cards name their train until the image arrives', async ({ page }) => {
    const releaseCards = await holdPublishedImages(page, /published\/trains\//)
    await page.goto('/table')
    await page.getByLabel('Position', { exact: true }).selectOption('trains')
    await setPublishedArtwork(page, true)
    const train = page.locator('[data-depot-train]').first()
    const trainName = (await train.getAttribute('aria-label'))?.split(' for ')[0]
    if (!trainName) throw new Error('The depot offers a train')
    await expect(train.getByText(trainName, { exact: true })).toBeVisible()
    await expect(train.locator('img')).toBeHidden()

    releaseCards()
    await expect(train.locator('img')).toBeVisible()
    await expect(train.getByText(trainName, { exact: true })).toHaveCount(0)
})
