import { expect, test } from '@playwright/test'
import { countDraws, createGame, expectIdle, submitNewGame } from './helpers'

test('the board loads nothing from other sites', async ({ page }) => {
    const foreignRequests: string[] = []
    page.on('request', (request) => {
        const { protocol, hostname } = new URL(request.url())
        if (protocol.startsWith('http') && hostname !== 'localhost') {
            foreignRequests.push(request.url())
        }
    })

    await countDraws(page)
    await createGame(page)
    await expectIdle(page)

    expect(foreignRequests).toEqual([])
})

test('a browser without WebGL is told why the board is missing', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
            apply(getContext, canvas, args) {
                if (String(args[0]).startsWith('webgl')) return null
                return Reflect.apply(getContext, canvas, args)
            }
        })
    })

    await submitNewGame(page)

    await expect(page.getByText('This game needs WebGL')).toBeVisible()
    expect(errors).toEqual([])
})
