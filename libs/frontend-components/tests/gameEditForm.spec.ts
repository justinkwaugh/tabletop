import { expect, test, type Page } from '@playwright/test'

const FIXTURE = '/src/lib/components/tests/gameEditForm.fixture.ts'

async function mountForm(page: Page, minPlayers?: number) {
    await page.goto('/session-test.html')
    await page.evaluate(
        async ([path, minPlayers]) => {
            const fixture = await import(new URL(path, location.href).href)
            fixture.mountGameEditForm(minPlayers)
        },
        [FIXTURE, minPlayers] as const
    )
}

test.beforeEach(async ({ page }) => mountForm(page))

const map = (page: Page) => page.locator('select#map')
const choices = (page: Page) => map(page).locator('option:not([disabled])').allTextContents()

async function toggleCounts(page: Page, ...counts: number[]) {
    for (const count of counts)
        await page.getByRole('button', { name: String(count), exact: true }).click()
}

async function create(page: Page) {
    await page.getByPlaceholder('choose a name for your game').fill('Friday')
    await page.getByRole('button', { name: 'Create Game' }).click()
    await expect(page.getByText('An unexpected error occurred')).toBeVisible()
}

async function createdConfig(page: Page) {
    await create(page)
    return page.evaluate(async (path) => {
        const fixture = await import(new URL(path, location.href).href)
        return fixture.savedConfig()
    }, FIXTURE)
}

async function createdGame(page: Page) {
    await create(page)
    return page.evaluate(async (path) => {
        const fixture = await import(new URL(path, location.href).href)
        return fixture.savedGame()
    }, FIXTURE)
}

test('asks for no pace or game type when you play alone', async ({ page }) => {
    await mountForm(page, 1)
    const pace = page.locator('select#pace')
    const gameType = page.getByRole('radiogroup', { name: 'Game type' })
    await expect(pace).toBeVisible()
    await toggleCounts(page, 1)
    await expect(page.getByText('you can start it sooner, even on your own.')).toBeVisible()
    await expect(pace).toBeVisible()
    await toggleCounts(page, 3)
    await expect(page.getByText('Just you, so it starts as soon as you create it.')).toBeVisible()
    await expect(pace).toHaveCount(0)
    await expect(gameType).toHaveCount(0)
    const game = await createdGame(page)
    expect(game).toMatchObject({ isPublic: false, hotseat: false, players: [{}] })
    expect(game).not.toHaveProperty('paceMinutes')
    expect(game).not.toHaveProperty('unlisted')
    await toggleCounts(page, 2)
    await expect(pace).toBeVisible()
    await expect(gameType).toBeVisible()
})

test('says how few can start a game listed for several counts', async ({ page }) => {
    await mountForm(page, 1)
    await toggleCounts(page, 4)
    await expect(page.getByText('once at least 2 players have joined.')).toBeVisible()
})

test('offers the choices that suit every selected player count', async ({ page }) => {
    expect((await choices(page)).map((name) => name.trim())).toEqual(['Random', 'Egypt', 'Rivers'])
    await expect(map(page)).toHaveValue('random')
    await toggleCounts(page, 4)
    expect((await choices(page)).map((name) => name.trim())).toEqual(['Random', 'Rivers'])
    await toggleCounts(page, 2)
    expect((await choices(page)).map((name) => name.trim())).toEqual(['Random'])
})

test('goes back to the default when the chosen map stops fitting, says why, and remembers it', async ({
    page
}) => {
    const reason = page.getByText('Egypt is only for 3 players.')
    await map(page).selectOption('egypt')
    await toggleCounts(page, 4)
    await expect(map(page)).toHaveValue('random')
    await expect(reason).toBeVisible()
    await toggleCounts(page, 4)
    await expect(map(page)).toHaveValue('egypt')
    await expect(reason).toHaveCount(0)
    await toggleCounts(page, 4)
    expect(await createdConfig(page)).toMatchObject({ map: 'random', neutral: true })
})

test('offers an option where some selected count uses it, and stores its default elsewhere', async ({
    page
}) => {
    const neutral = page.getByRole('checkbox', { name: 'Neutral pieces' })
    const note = page.getByText('Only with 2 players.')
    await expect(neutral).toHaveCount(0)
    await toggleCounts(page, 2)
    await expect(note).toBeVisible()
    await toggleCounts(page, 3)
    await expect(note).toHaveCount(0)
    await page.locator('label', { has: neutral }).click()
    await expect(neutral).not.toBeChecked()
    await toggleCounts(page, 3, 2)
    expect(await createdConfig(page)).toMatchObject({ map: 'random', neutral: true })
})

test('holds on what the chosen map requires and turns on what it suggests', async ({ page }) => {
    const planes = page.getByRole('checkbox', { name: 'planes' })
    const trade = page.getByRole('checkbox', { name: 'trade' })
    const reason = page.getByText('Required by Egypt.')
    await map(page).selectOption('egypt')
    await expect(planes).toBeChecked()
    await expect(planes).toBeDisabled()
    await expect(reason).toBeVisible()
    await expect(trade).toBeChecked()
    await toggleCounts(page, 4)
    await expect(planes).not.toBeChecked()
    await expect(planes).toBeEnabled()
    await expect(trade).not.toBeChecked()
    await expect(reason).toHaveCount(0)
    await toggleCounts(page, 4)
    await page.locator('label', { has: trade }).click()
    await expect(trade).not.toBeChecked()
    expect(await createdConfig(page)).toEqual({
        map: 'egypt',
        neutral: true,
        planes: true,
        trade: false
    })
})

test('shows the picture of the chosen map, and says when it is only an example', async ({
    page
}) => {
    const example = page.getByText('An example for 4 players. Each game gets a new one.')
    await expect(page.getByRole('img', { name: 'Random' })).toBeVisible()
    await expect(example).toBeVisible()
    await map(page).selectOption('egypt')
    await expect(page.getByRole('img', { name: 'Egypt' })).toBeVisible()
    await expect(example).toHaveCount(0)
    await map(page).selectOption('rivers')
    await expect(page.locator('figure')).toHaveCount(0)
})
