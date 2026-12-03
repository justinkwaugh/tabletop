import { expect, test, type Page } from '@playwright/test'
import { Color, Role, UserStatus, type User } from '@tabletop/common'
import { mockLibrary } from './fixtures/library'

// Headless Chromium hides scrollbars unless told not to, so nothing would need replacing.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

const rows = '<div style="height:30px">row</div>'.repeat(40)
const wide = '<div style="width:900px;height:60px">wide</div>'

async function signIn(page: Page, roles: Role[], overlayScrollbars?: boolean) {
    let user: User = {
        id: 'player',
        username: 'Player',
        status: UserStatus.Active,
        roles: [Role.User, ...roles],
        externalIds: [],
        preferences: {
            preventWebNotificationPrompt: true,
            preferredColorsEnabled: false,
            preferredColors: [Color.Red],
            overlayScrollbars
        }
    }
    await page.route('**/api/v1/user/self', (route) =>
        route.fulfill({ json: { payload: { user } } })
    )
    await page.route('**/api/v1/user/updatePreferences', (route) => {
        user = { ...user, preferences: route.request().postDataJSON().preferences }
        return route.fulfill({ json: { payload: { user } } })
    })
}

async function openPreferences(page: Page) {
    await page.goto('/')
    await page.getByRole('button', { name: 'Open account menu' }).click()
    await page.getByText('Preferences', { exact: true }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
}

async function openWith(page: Page, html: string) {
    await page.goto('/')
    await expect(page.locator('html')).toHaveClass(/overlay-scrollbars/)
    await page.evaluate((content) => {
        const host = document.createElement('div')
        host.id = 'fixture'
        host.style.cssText = 'position:fixed;inset:0;background:white;z-index:500'
        host.innerHTML = content
        document.body.append(host)
    }, html)
}

const box = 'position:absolute;left:100px;top:100px;width:300px;height:200px;'
const vertical = (page: Page) => page.locator('.thumb.vertical')
const horizontal = (page: Page) => page.locator('.thumb.horizontal')

async function scrollTop(page: Page) {
    return page.locator('#pane').evaluate((pane) => pane.scrollTop)
}

async function dragVertically(page: Page, distance: number) {
    const thumb = await vertical(page).boundingBox()
    if (!thumb) throw new Error('The thumb is not drawn')
    const x = thumb.x + thumb.width / 2
    const y = thumb.y + thumb.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y + distance, { steps: 4 })
    await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
    await mockLibrary(page)
    await signIn(page, [Role.BetaTester], true)
})

test('panes give up no space and the page keeps its own scrollbar', async ({ page }) => {
    await openWith(
        page,
        `<div id="pane" style="${box}overflow:auto;scrollbar-width:thin">${rows}</div>`
    )
    expect(await page.locator('#pane').evaluate((pane) => pane.clientWidth)).toBe(300)
    expect(
        await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarWidth)
    ).toBe('auto')
})

test('a vertical bar shows on scroll and at its edge, not on entering', async ({ page }) => {
    await openWith(page, `<div id="pane" style="${box}overflow:auto">${rows}</div>`)
    await page.mouse.move(150, 150)
    await page.waitForTimeout(150)
    await expect(vertical(page)).not.toHaveClass(/visible/)
    await page.mouse.wheel(0, 200)
    await expect(vertical(page)).toHaveClass(/visible/)
    await expect(vertical(page)).not.toHaveClass(/visible/, { timeout: 2000 })
    await page.mouse.move(394, 280)
    await expect(vertical(page)).toHaveClass(/visible/)
    await expect(horizontal(page)).not.toHaveClass(/visible/)
})

test('a horizontal bar shows on entering, fades, and returns at its edge', async ({ page }) => {
    await openWith(page, `<div id="pane" style="${box}overflow:auto">${wide}</div>`)
    await page.mouse.move(150, 150)
    await expect(horizontal(page)).toHaveClass(/visible/)
    await expect(horizontal(page)).not.toHaveClass(/visible/, { timeout: 2000 })
    await page.mouse.move(160, 160)
    await page.waitForTimeout(150)
    await expect(horizontal(page)).not.toHaveClass(/visible/)
    await page.mouse.move(390, 294)
    await expect(horizontal(page)).toHaveClass(/visible/)
})

test('dragging a thumb scrolls and reaches nothing underneath', async ({ page }) => {
    await openWith(
        page,
        `<input id="field" style="position:absolute;left:100px;top:20px">
         <div id="pane" style="${box}overflow:auto">${rows}</div>`
    )
    await page.evaluate(() => {
        const heard: string[] = []
        Object.assign(window, { heard })
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'click'])
            document.addEventListener(type, () => heard.push(type), true)
    })
    await page.locator('#field').focus()
    await page.mouse.move(394, 250)
    await expect(vertical(page)).toHaveClass(/visible/)
    await dragVertically(page, 60)
    expect(await scrollTop(page)).toBeGreaterThan(200)
    expect(await page.evaluate(() => Reflect.get(window, 'heard'))).toEqual([])
    await expect(page.locator('#field')).toBeFocused()
    expect(await page.evaluate(() => String(getSelection()))).toBe('')

    await page.mouse.click(150, 150)
    expect(await page.evaluate(() => Reflect.get(window, 'heard'))).toContain('click')
})

test('a chat that starts at its end shows its thumb there', async ({ page }) => {
    await openWith(
        page,
        `<div id="pane" style="${box}overflow:auto;display:flex;flex-direction:column-reverse"><div>${rows}</div></div>`
    )
    await page.mouse.move(394, 150)
    await expect(vertical(page)).toHaveClass(/visible/)
    const thumb = await vertical(page).boundingBox()
    expect(thumb && Math.round(thumb.y + thumb.height)).toBe(300)
    await dragVertically(page, -60)
    expect(await scrollTop(page)).toBeLessThan(-200)
})

test('a thumb can be dragged in a modal dialog', async ({ page }) => {
    await openWith(
        page,
        `<dialog id="dialog"><div id="pane" style="width:300px;height:200px;overflow:auto">${rows}</div></dialog>`
    )
    await page.locator('#dialog').evaluate((dialog: HTMLDialogElement) => dialog.showModal())
    await page.locator('#pane').hover()
    await page.mouse.wheel(0, 100)
    await expect(vertical(page)).toHaveClass(/visible/)
    const before = await scrollTop(page)
    await dragVertically(page, 60)
    expect(await scrollTop(page)).toBeGreaterThan(before + 200)
})

test('dragging in a popover leaves it open', async ({ page }) => {
    await openWith(
        page,
        `<div id="popover" popover="auto"><div id="pane" style="width:300px;height:200px;overflow:auto">${rows}</div></div>`
    )
    await page.locator('#popover').evaluate((popover: HTMLElement) => popover.showPopover())
    await page.locator('#pane').hover()
    await page.mouse.wheel(0, 100)
    await expect(vertical(page)).toHaveClass(/visible/)
    const before = await scrollTop(page)
    await dragVertically(page, 60)
    expect(await scrollTop(page)).toBeGreaterThan(before + 200)
    await expect(page.locator('#popover')).toBeVisible()
})

test('a thumb hides while something covers it and stays in the visible part', async ({ page }) => {
    await openWith(
        page,
        `<div style="${box}height:120px;overflow:hidden"><div id="pane" style="height:200px;overflow:auto">${rows}</div></div>
         <div id="cover" style="position:absolute;left:100px;top:100px;width:300px;height:120px;background:gray;display:none"></div>`
    )
    await page.mouse.move(150, 150)
    await page.mouse.wheel(0, 5000)
    await expect(vertical(page)).toHaveClass(/visible/)
    const thumb = await vertical(page).boundingBox()
    expect(thumb && thumb.y + thumb.height).toBeLessThanOrEqual(220)
    await page.locator('#cover').evaluate((cover) => (cover.style.display = 'block'))
    await expect(vertical(page)).not.toHaveClass(/visible/, { timeout: 400 })
})

test('a pane scrolled by the page itself shows no bar', async ({ page }) => {
    await openWith(page, `<div id="pane" style="${box}overflow:auto">${rows}</div>`)
    await page.mouse.move(600, 500)
    await page.locator('#pane').evaluate((pane) => (pane.scrollTop = 300))
    await page.waitForTimeout(150)
    await expect(vertical(page)).not.toHaveClass(/visible/)
})

test('high contrast keeps the scrollbars of the browser', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' })
    await page.goto('/')
    await expect(page.locator('.game-shelf')).toBeVisible()
    await expect(page.locator('html')).not.toHaveClass(/overlay-scrollbars/)
})

test('high contrast turned on later gives the scrollbars back', async ({ page }) => {
    await openWith(page, `<div id="pane" style="${box}overflow:auto">${rows}</div>`)
    await page.emulateMedia({ forcedColors: 'active' })
    await expect(page.locator('html')).not.toHaveClass(/overlay-scrollbars/)
    await page.emulateMedia({ forcedColors: 'none' })
    await expect(page.locator('html')).toHaveClass(/overlay-scrollbars/)
})

test('the document finds no open popover while a thumb is drawn', async ({ page }) => {
    await openWith(page, `<div id="pane" style="${box}overflow:auto">${rows}</div>`)
    await page.mouse.move(394, 200)
    await expect(vertical(page)).toHaveClass(/visible/)
    expect(await page.evaluate(() => document.querySelector(':modal, :popover-open'))).toBeNull()
})

test('a button over the end of a thumb is clicked, and the thumb hides', async ({ page }) => {
    await openWith(
        page,
        `<div id="pane" style="${box}overflow:auto">${rows}</div>
         <button id="over" style="position:absolute;left:340px;top:126px;width:80px;height:24px;display:none">x</button>`
    )
    await page.locator('#over').evaluate((button) => {
        button.addEventListener('click', () => (button.textContent = 'clicked'))
    })
    await page.mouse.move(394, 110)
    await expect(vertical(page)).toHaveClass(/visible/)
    await page.locator('#over').evaluate((button) => {
        button.style.display = 'block'
        const { left, top } = button.getBoundingClientRect()
        button.style.top = `${126 + (126 - top)}px`
        button.style.left = `${340 + (340 - left)}px`
    })
    await page.mouse.click(394, 130)
    await expect(page.locator('#over')).toHaveText('clicked')
    await expect(vertical(page)).not.toHaveClass(/visible/)
})

const showers: [string, (layer: HTMLElement) => void][] = [
    [
        'fixed overlay',
        (layer) => {
            layer.hidden = false
        }
    ],
    [
        'modal dialog',
        (layer) => {
            if (layer instanceof HTMLDialogElement) layer.showModal()
        }
    ]
]
for (const [kind, open] of showers) {
    test(`a ${kind} inside a pane takes its own clicks`, async ({ page }) => {
        await openWith(
            page,
            `<div id="pane" style="${box}overflow:auto">${rows}
               <${kind === 'modal dialog' ? 'dialog' : 'div hidden'} id="layer"
                 style="position:fixed;inset:0;margin:0;padding:0;border:0;width:100vw;height:100vh;max-width:none;max-height:none">
                 <button id="inner" style="position:absolute;inset:0">x</button>
               </${kind === 'modal dialog' ? 'dialog' : 'div'}>
             </div>`
        )
        await page.locator('#inner').evaluate((button) => {
            button.addEventListener('click', () => (button.textContent = 'clicked'))
        })
        await page.mouse.move(394, 110)
        await expect(vertical(page)).toHaveClass(/visible/)
        await page.locator('#layer').evaluate(open)
        await page.mouse.click(394, 110)
        await expect(page.locator('#inner')).toHaveText('clicked')
        await page.mouse.move(394, 115)
        await expect(vertical(page)).not.toHaveClass(/visible/)
    })
}

test('a popover rendered in a pane does not show the bar of that pane', async ({ page }) => {
    await openWith(
        page,
        `<div id="pane" style="${box}overflow:auto">${rows}
           <div id="popover" popover="manual" style="position:fixed;inset:350px auto auto 450px;margin:0;width:100px;height:100px"></div></div>`
    )
    await page.locator('#popover').evaluate((popover: HTMLElement) => popover.showPopover())
    await page.mouse.move(500, 400)
    await page.waitForTimeout(150)
    await expect(vertical(page)).not.toHaveClass(/visible/)
})

test('leaving the window lets a bar fade, and coming back enters again', async ({ page }) => {
    await openWith(page, `<div id="pane" style="${box}overflow:auto">${wide}</div>`)
    const leave = () =>
        page.evaluate(() =>
            document.documentElement.dispatchEvent(new PointerEvent('pointerleave'))
        )
    await page.mouse.move(150, 294)
    await expect(horizontal(page)).toHaveClass(/held/)
    await leave()
    await expect(horizontal(page)).not.toHaveClass(/visible/, { timeout: 2000 })
    await page.mouse.move(150, 150)
    await expect(horizontal(page)).toHaveClass(/visible/)
})

test('moving out of an inner pane does not enter the outer one again', async ({ page }) => {
    await openWith(
        page,
        `<div id="pane" style="${box}overflow:auto"><div style="width:900px;height:150px">
           <div style="width:150px;height:60px;overflow:auto">${wide}</div></div></div>`
    )
    await page.mouse.move(350, 220)
    await expect(horizontal(page)).toHaveClass(/visible/)
    await page.mouse.move(150, 120)
    await page.waitForTimeout(150)
    await expect(horizontal(page)).not.toHaveClass(/visible/, { timeout: 2000 })
    await page.mouse.move(350, 220)
    await page.waitForTimeout(150)
    await expect(horizontal(page)).not.toHaveClass(/visible/)
})

test('a double click on a thumb stays there and a key press still clicks', async ({ page }) => {
    await openWith(
        page,
        `<button id="button" style="position:absolute;left:100px;top:20px">x</button>
         <div id="pane" style="${box}overflow:auto">${rows}</div>`
    )
    await page.evaluate(() => {
        const heard: string[] = []
        Object.assign(window, { heard })
        for (const type of ['dblclick', 'click'])
            document.addEventListener(type, () => heard.push(type), true)
    })
    await page.mouse.move(394, 110)
    await expect(vertical(page)).toHaveClass(/visible/)
    await page.mouse.dblclick(394, 110)
    expect(await page.evaluate(() => Reflect.get(window, 'heard'))).toEqual([])
    await page.locator('#button').focus()
    await page.keyboard.press('Enter')
    expect(await page.evaluate(() => Reflect.get(window, 'heard'))).toEqual(['click'])
})

test('a pane removed mid-drag ends the drag', async ({ page }) => {
    await openWith(
        page,
        `<div id="pane" style="${box}overflow:auto">${rows}</div>
         <div id="other" style="${box}left:500px;overflow:auto">${wide}</div>`
    )
    await page.mouse.move(394, 110)
    await expect(vertical(page)).toHaveClass(/visible/)
    await page.mouse.down()
    await page.mouse.move(394, 130)
    await page.locator('#pane').evaluate((pane) => pane.remove())
    await page.mouse.move(394, 140)
    await page.mouse.up()
    await page.mouse.move(600, 150)
    await expect(horizontal(page)).toHaveClass(/visible/)
})

test('a pane in a foreignObject has a working bar', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await openWith(
        page,
        `<svg width="600" height="400" style="position:absolute;inset:0"><foreignObject x="100" y="100" width="300" height="200">
           <div id="pane" style="height:200px;overflow:auto">${rows}</div></foreignObject></svg>`
    )
    await page.mouse.move(394, 110)
    await expect(vertical(page)).toHaveClass(/visible/)
    expect(errors).toEqual([])
})

test('a pressed pane shows its bar when keys scroll it from afar', async ({ page }) => {
    await openWith(page, `<div id="pane" style="${box}overflow:auto">${rows}</div>`)
    await page.mouse.click(150, 150)
    await page.mouse.move(600, 500)
    await page.keyboard.press('PageDown')
    await expect(vertical(page)).toHaveClass(/visible/)
})

test('a thumb takes presses only where it is drawn', async ({ page }) => {
    await openWith(
        page,
        `<div id="pane" style="position:absolute;left:100px;top:100px;width:200px;height:34px;overflow:auto">
           <button id="tab" style="width:400px;height:34px">x</button></div>`
    )
    await page.locator('#tab').evaluate((tab) => {
        tab.addEventListener('click', () => (tab.textContent += '!'))
    })
    await page.mouse.move(150, 110)
    await expect(horizontal(page)).toHaveClass(/visible/)
    for (const y of [121, 125, 121]) await page.mouse.click(150, y)
    await expect(page.locator('#tab')).toHaveText('x!!!')
    await page.mouse.move(150, 130)
    await expect(horizontal(page)).toHaveClass(/held/)
    await page.mouse.click(150, 125)
    await expect(page.locator('#tab')).toHaveText('x!!!!')
})

test('content redrawn under the pointer does not enter the pane again', async ({ page }) => {
    await openWith(page, `<div id="pane" style="${box}overflow:auto">${wide}</div>`)
    await page.mouse.move(150, 120)
    await expect(horizontal(page)).toHaveClass(/visible/)
    await expect(horizontal(page)).not.toHaveClass(/visible/, { timeout: 2000 })
    await page.locator('#pane').evaluate((pane, content) => (pane.innerHTML = content), wide)
    await page.mouse.move(152, 121)
    await page.waitForTimeout(150)
    await expect(horizontal(page)).not.toHaveClass(/visible/)
})

test('a dropdown keeps the scrollbar of its list', async ({ page }) => {
    await openWith(page, `<select id="choice"><option>one</option></select>`)
    expect(
        await page.locator('#choice').evaluate((select) => getComputedStyle(select).scrollbarWidth)
    ).toBe('auto')
})

test('a thumb at the end leaves the resize grip free', async ({ page }) => {
    await openWith(
        page,
        `<textarea id="pane" style="${box}box-sizing:border-box;resize:both">${'line\n'.repeat(60)}</textarea>`
    )
    await page.mouse.move(200, 200)
    await page.mouse.wheel(0, 5000)
    await expect(vertical(page)).toHaveClass(/visible/)
    await page.mouse.move(396, 296)
    await page.mouse.down()
    await page.mouse.move(436, 336, { steps: 4 })
    await page.mouse.up()
    expect(await page.locator('#pane').evaluate((pane) => pane.clientHeight)).toBeGreaterThan(220)
})

test('a pane already scrolled sideways shows only the bar that moves', async ({ page }) => {
    await openWith(
        page,
        `<div id="pane" style="${box}overflow:auto"><div style="width:900px">${rows}</div></div>`
    )
    await page.emulateMedia({ forcedColors: 'active' })
    await expect(page.locator('html')).not.toHaveClass(/overlay-scrollbars/)
    await page.locator('#pane').evaluate((pane) => (pane.scrollLeft = 200))
    await page.emulateMedia({ forcedColors: 'none' })
    await expect(page.locator('html')).toHaveClass(/overlay-scrollbars/)
    await page.mouse.move(150, 150)
    await expect(horizontal(page)).toHaveClass(/visible/)
    await expect(horizontal(page)).not.toHaveClass(/visible/, { timeout: 2000 })
    await page.mouse.wheel(0, 100)
    await expect(vertical(page)).toHaveClass(/visible/)
    await expect(horizontal(page)).not.toHaveClass(/visible/)
})

test('a wrapper without a box does not clip a thumb away', async ({ page }) => {
    await openWith(
        page,
        `<div style="display:contents;overflow:hidden"><div id="pane" style="${box}overflow:auto">${rows}</div></div>`
    )
    await page.mouse.move(394, 200)
    await expect(vertical(page)).toHaveClass(/visible/)
})

test.describe('with a touch screen', () => {
    test.use({ hasTouch: true })

    test('a pane dragged by touch shows its bar', async ({ page, browserName }) => {
        test.skip(browserName !== 'chromium', 'Touches are sent over CDP')
        await openWith(page, `<div id="pane" style="${box}overflow:auto">${rows}</div>`)
        await page.mouse.move(600, 500)
        const client = await page.context().newCDPSession(page)
        const touch = (type: 'touchStart' | 'touchMove', y: number) =>
            client.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x: 200, y }] })
        await touch('touchStart', 250)
        for (let y = 245; y > 150; y -= 5) await touch('touchMove', y)
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await expect(vertical(page)).toHaveClass(/visible/)
        expect(await scrollTop(page)).toBeGreaterThan(50)
    })
})

for (const [who, roles, preference] of [
    ['a beta tester who has not turned it on', [Role.BetaTester], undefined],
    ['a player who is no longer a beta tester', [], true]
] as const) {
    test(`nothing changes for ${who}`, async ({ page }) => {
        await signIn(page, [...roles], preference)
        await page.goto('/')
        await expect(page.locator('.game-shelf')).toBeVisible()
        await expect(page.locator('html')).not.toHaveClass(/overlay-scrollbars/)
        await expect(page.locator('.thumb')).toHaveCount(0)
    })
}

test('a beta tester turns it on and off in preferences', async ({ page }) => {
    await signIn(page, [Role.BetaTester])
    await openPreferences(page)
    const toggle = page.getByText('Overlay scrollbars (beta test)')
    await toggle.click()
    await expect(page.locator('html')).toHaveClass(/overlay-scrollbars/)
    await page.waitForResponse('**/updatePreferences')
    await page.reload()
    await expect(page.locator('html')).toHaveClass(/overlay-scrollbars/)
    await openPreferences(page)
    await toggle.click()
    await expect(page.locator('html')).not.toHaveClass(/overlay-scrollbars/)
    await expect(page.locator('.thumb')).toHaveCount(0)
})

test('other players are not offered it', async ({ page }) => {
    await signIn(page, [])
    await openPreferences(page)
    await expect(page.getByText('BG Stats').first()).toBeVisible()
    await expect(page.getByText('Overlay scrollbars')).toHaveCount(0)
})
