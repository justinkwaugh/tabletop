import { expect, test, type Page } from '@playwright/test'
import {
    BuildingType,
    Good,
    HydratedRoadsAndBoatsGameState,
    MachineState,
    type RoadsAndBoatsGameState
} from '@tabletop/roads-and-boats'
import { playedTogether } from '../src/testing/playedTogether.js'
import {
    DESK,
    PHONE,
    expectNoErrors,
    openScenario,
    placeTransporter,
    settle,
    watchErrors
} from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

function doubtTheOrder(state: RoadsAndBoatsGameState, playerIds: readonly string[]) {
    for (const player of state.players) {
        player.acceptsOrder = !playerIds.includes(player.playerId)
    }
}

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`the order of play, on a ${screen}`, () => {
        test.use(use)

        test('whoever still plays the phase before sees that a new order was asked for', async ({
            page
        }) => {
            await openScenario(page, 'Online new order asked for')
            await expect(page.locator('.whose')).toContainText(
                screen === 'phone'
                    ? 'New order for building'
                    : 'QuartermasterOdalys asked for a new order of play for building.'
            )
        })

        test('a player who may ask for a new order can do so instead of waiting', async ({
            page
        }) => {
            await openScenario(page, 'Building', (state) => {
                playedTogether(state)
                doubtTheOrder(state, ['ann', 'ben'])
                state.turnManager.turnOrder = ['ben', 'ann', 'cleo']
                placeTransporter(state, 'ben:10', { place: '1,8/0', cargo: [] })
                placeTransporter(state, 'ann:8', { place: '1,8/0', cargo: [] })
                state.ground['1,8/0'] = [
                    { good: Good.Boards, count: 4 },
                    { good: Good.Stone, count: 4 }
                ]
            })
            await page.evaluate(() => window.roadsSession.lookAt('1,8'))
            const slip = page.getByRole('group').filter({ hasText: 'plays before you' })
            await expect(slip).toContainText(
                'QuartermasterOdalys plays before you and could come here.'
            )
            await expect(slip).toContainText('If you wait, you can no longer ask for a new order.')
            await expect(page.getByRole('button', { name: /^Sawmill, for/ })).toBeDisabled()
            await expect(button(page, 'Wait')).toBeVisible()
            await button(page, 'New order').click()
            await settle(page)
            expect(await page.evaluate(() => window.roadsSession.machineState)).toBe(
                MachineState.SettingOrder
            )
        })

        test('at one screen the order is settled before a manager is announced', async ({
            page
        }) => {
            await openScenario(page, 'Share a manager', (state) => {
                doubtTheOrder(state, ['ann', 'ben', 'cleo'])
                state.turnManager.turnOrder = ['ben', 'ann', 'cleo']
                state.activePlayerIds = ['ben']
            })
            await expect(page.getByText('Choose whether to keep the order of play.')).toBeVisible()
            await expect(page.getByText(/^Players produce in this order\./)).toBeVisible()
            await expect(button(page, 'New order')).toBeVisible()
            await button(page, 'Keep order').click()
            await settle(page)
            expect(await page.evaluate(() => window.roadsSession.me?.playerId)).toBe('ann')
            await expect(button(page, 'Use the manager')).toBeVisible()
        })
    })
}

test('a plane that finds no place to land crashes when its owner is done', async ({ page }) => {
    await openScenario(page, 'Fly a plane', (state) => {
        state.buildings = state.buildings.filter(({ type }) => type !== BuildingType.Airport)
        placeTransporter(state, 'ann:11', { flock: [], cargo: [] })
        const land = new HydratedRoadsAndBoatsGameState(state).land()
        const geese = [{ good: Good.Goose, count: 1 }]
        for (const { id } of land.tiles) {
            for (const place of land.banks(id)) state.ground[place] = geese
        }
    })
    await expect(
        page.getByText('There is nowhere to land. Your plane crashes when you finish moving.')
    ).toBeVisible()
    await page.getByRole('button', { name: /^Done/ }).click()
    await settle(page)
    const planes = () =>
        page.evaluate(
            () =>
                window.roadsSession.gameState.transporters.filter((one) => one.kind === 'plane')
                    .length
        )
    expect(await planes()).toBe(0)
    await page.getByRole('tab', { name: 'History' }).click()
    await expect(page.getByText('and its load, as there was nowhere to land')).toBeVisible()
})

test('an Undo gives back the geese that went along', async ({ page }) => {
    await openScenario(page, 'Fly a plane', (state) => {
        state.ground['2,4/0'] = [{ good: Good.Goose, count: 2 }]
    })
    const geese = () => page.evaluate(() => window.roadsSession.movement.geese)
    await page.evaluate(() => {
        const { cargo, movement, gameState } = window.roadsSession
        cargo.take(gameState.transporter('ann:11'))
        movement.lead(2)
    })
    expect(await geese()).toBe(2)
    await page.evaluate(() => {
        const { movement } = window.roadsSession
        void movement.goTo(movement.destinations[0])
    })
    await settle(page)
    expect(await geese()).toBe(0)
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await settle(page)
    expect(await geese()).toBe(2)
})
