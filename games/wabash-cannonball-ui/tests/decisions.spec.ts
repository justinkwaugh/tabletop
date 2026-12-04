import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    actionArea,
    chooseDecision,
    decisionButton,
    failOnPageErrors,
    openChicagoTurn,
    openScenario,
    press,
    session,
    table
} from './table.js'

failOnPageErrors()

// One frame of a Decision's slide, read in the page from the press until the next prompt shows.
type SlideFrame = {
    // Milliseconds since the press.
    at: number
    band: string
    // The box the chosen cube is drawn on, or -1 once the row has gone.
    cubeAt: number
    // Decision buttons that could be pressed.
    enabled: number
    // The text colour of the first Decision not chosen.
    otherText: string
    // Elements in the action area drawn with a CSS filter, an opacity under 1 or a dashed edge.
    faded: string[]
}

declare global {
    interface Window {
        slideFrames: SlideFrame[]
    }
}

function band(page: Page) {
    return actionArea(page).locator('.band')
}

function group(page: Page, decision: string) {
    return actionArea(page).locator(`[data-decision="${decision}"]`)
}

// The box a group's cube is drawn on: the box under the cube's centre, counted from 0.
function cubeAt(target: Locator): Promise<number> {
    return target.evaluate((element) => {
        const cube = element.querySelector('.cube')?.getBoundingClientRect()
        const centre = cube ? cube.x + cube.width / 2 : -1
        return [...element.querySelectorAll('.box')].findIndex((box) => {
            const edges = box.getBoundingClientRect()
            return centre >= edges.left && centre <= edges.right
        })
    })
}

// The colour a token resolves to on the page, as getComputedStyle reports colours.
function resolved(page: Page, token: string): Promise<string> {
    return table(page).evaluate((root, name) => {
        const probe = document.createElement('span')
        probe.style.color = `var(${name})`
        root.append(probe)
        const colour = getComputedStyle(probe).color
        probe.remove()
        return colour
    }, token)
}

// Every box of every track drawn with a solid gold edge, as "Decision index".
async function litBoxes(page: Page): Promise<string[]> {
    const gold = await resolved(page, '--wc-gold')
    return actionArea(page).evaluate((root, edge) => {
        return [...root.querySelectorAll<HTMLElement>('[data-decision]')].flatMap((element) =>
            [...element.querySelectorAll('.box')].flatMap((box, index) => {
                const style = getComputedStyle(box)
                return style.borderTopColor === edge && style.borderTopStyle === 'solid'
                    ? [`${element.dataset.decision} ${index}`]
                    : []
            })
        )
    }, gold)
}

// Elements in the action area drawn with a CSS filter, an opacity under 1 or a dashed edge.
function faded(page: Page): Promise<string[]> {
    return actionArea(page).evaluate((root) =>
        [root, ...root.querySelectorAll('*')].flatMap((element) => {
            const style = getComputedStyle(element)
            return style.filter !== 'none' ||
                style.opacity !== '1' ||
                style.borderTopStyle === 'dashed'
                ? [`${element.tagName}.${element.className}`]
                : []
        })
    )
}

// Records every frame from the next press in the action area until the band leaves Pick an
// Action, or three seconds.
async function recordSlide(page: Page, decision: string) {
    await actionArea(page).evaluate((root, chosen) => {
        const frames: SlideFrame[] = []
        window.slideFrames = frames
        let pressed = -1
        root.addEventListener('click', () => (pressed = performance.now()), {
            capture: true,
            once: true
        })
        const tick = () => {
            if (pressed >= 0) {
                const row = root.querySelector(`[data-decision="${chosen}"]`)
                const cube = row?.querySelector('.cube')?.getBoundingClientRect()
                const centre = cube ? cube.x + cube.width / 2 : -1
                const boxes = row ? [...row.querySelectorAll('.box')] : []
                const other = root.querySelector(
                    `[data-decision]:not([data-decision="${chosen}"]) button`
                )
                frames.push({
                    at: performance.now() - pressed,
                    band: root.querySelector('.band')?.textContent?.trim() ?? '',
                    cubeAt: boxes.findIndex((box) => {
                        const edges = box.getBoundingClientRect()
                        return centre >= edges.left && centre <= edges.right
                    }),
                    enabled: [...root.querySelectorAll('[data-decision] button')].filter(
                        (button) => button instanceof HTMLButtonElement && !button.disabled
                    ).length,
                    otherText: other ? getComputedStyle(other).color : '',
                    faded: [root, ...root.querySelectorAll('*')].flatMap((element) => {
                        const style = getComputedStyle(element)
                        return style.filter !== 'none' ||
                            style.opacity !== '1' ||
                            style.borderTopStyle === 'dashed'
                            ? [`${element.tagName}.${element.className}`]
                            : []
                    })
                })
                const last = frames[frames.length - 1]
                if (last && last.band !== 'Pick an Action') return
                if (last && last.at > 3000) return
            }
            requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
    }, decision)
}

for (const width of [1280, 1440]) {
    test(`at ${width} px the Decisions sit in one row, each a solid button and its track with the cube on its marker’s box`, async ({
        page
    }) => {
        await page.setViewportSize({ width, height: 900 })
        await openChicagoTurn(page)
        await expect(band(page)).toHaveText('Pick an Action')
        const views = await session(page, (s) => s.decisions)
        expect(views.map((view) => `${view.marker + 1} of ${view.end}`)).toEqual([
            '1 of 3',
            '2 of 4',
            '3 of 5'
        ])
        const tops: number[] = []
        for (const view of views) {
            const row = group(page, view.decision)
            const button = row.getByRole('button')
            await expect(button).toHaveAccessibleName(
                `${view.decision}, ${view.marker + 1} of ${view.end}`
            )
            await expect(button).toHaveText(view.decision)
            await expect(button).toBeEnabled()
            expect(
                await button.evaluate((element) => getComputedStyle(element).borderTopStyle)
            ).toBe('solid')
            // One square per box before End, then the End box; the track is decorative.
            const boxes = row.locator('.box')
            await expect(boxes).toHaveCount(view.end + 1)
            await expect(boxes.last()).toHaveText('E')
            await expect(row.locator('.track')).toHaveAttribute('aria-hidden', 'true')
            expect(await cubeAt(row)).toBe(view.marker)
            const face = await row.boundingBox()
            if (!face) throw Error('No group box')
            tops.push(face.y)
        }
        for (const top of tops) expect(Math.abs(top - (tops[0] ?? 0))).toBeLessThan(1)
        expect(await faded(page)).toEqual([])
        // The action box is the band and this one row.
        const area = await actionArea(page).boundingBox()
        const strip = await band(page).boundingBox()
        const row = await group(page, views[0]?.decision ?? '').boundingBox()
        if (!area || !strip || !row) throw Error('No action box')
        expect(area.height).toBeLessThanOrEqual(strip.height + row.height + 24)
        if (width === 1280) {
            const frame = await table(page).locator('.board-frame').boundingBox()
            expect(frame?.height ?? 0).toBeGreaterThanOrEqual(520)
        }
    })
}

test('pointing at a Decision, by hover or by keyboard focus, lights exactly its next box in solid gold', async ({
    page
}) => {
    await openChicagoTurn(page)
    await page.mouse.move(0, 0)
    expect(await litBoxes(page)).toEqual([])

    await decisionButton(page, 'Development').hover()
    expect(await litBoxes(page)).toEqual(['Development 2'])
    await page.mouse.move(0, 0)
    expect(await litBoxes(page)).toEqual([])

    await decisionButton(page, 'Capitalization').focus()
    await page.keyboard.press('Tab')
    await expect(decisionButton(page, 'Development')).toBeFocused()
    expect(await litBoxes(page)).toEqual(['Development 2'])
    await page.keyboard.press('Tab')
    await expect(decisionButton(page, 'Expansion')).toBeFocused()
    expect(await litBoxes(page)).toEqual(['Expansion 3'])
})

test('choosing a Decision slides its cube one box right, every choice disabled, and stages it when the slide ends', async ({
    page
}) => {
    await openChicagoTurn(page)
    const marker = (await session(page, (s) => s.decisions))[1]?.marker ?? -1
    expect(marker).toBe(1)
    await recordSlide(page, 'Development')
    await press(page, decisionButton(page, 'Development'))
    await expect(band(page)).toContainText('Choose a hex to develop')
    const frames = await page.evaluate(() => window.slideFrames)

    const sliding = frames.filter((frame) => frame.band === 'Pick an Action')
    const staged = frames.find((frame) => frame.band !== 'Pick an Action')
    if (!staged || sliding.length === 0) throw Error('No slide was recorded')
    // The cube starts on its box and ends one box right within a second of the press.
    expect(sliding[0]?.cubeAt).toBe(marker)
    const last = sliding[sliding.length - 1]
    expect(last?.cubeAt).toBe(marker + 1)
    expect(last?.at ?? Infinity).toBeLessThan(1000)
    // Staged only when the slide ends: no sooner than its 650 ms.
    expect(staged.at).toBeGreaterThanOrEqual(600)
    expect(staged.at).toBeLessThan(1000)
    // No choice could be pressed, and nothing faded by opacity or a filter, mid-slide.
    expect(sliding.map((frame) => frame.enabled)).toEqual(sliding.map(() => 0))
    expect(sliding.flatMap((frame) => frame.faded)).toEqual([])
    // The other Decisions dim in an alpha colour.
    const ink = await resolved(page, '--wc-ink')
    const mid = sliding[Math.floor(sliding.length / 2)]
    expect(mid?.otherText).not.toBe(ink)
    expect(mid?.otherText).toMatch(/\/ 0\.\d+\)$|^rgba\(/)
})

test('under reduced motion a press stages the Decision within one frame, with no slide', async ({
    page
}) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openChicagoTurn(page)
    const nextFrame = actionArea(page).evaluate(
        (root) =>
            new Promise<string>((resolve) => {
                root.addEventListener(
                    'click',
                    () =>
                        requestAnimationFrame(() =>
                            resolve(
                                `${window.wabashSession.stagedDecision ?? 'none'} · ${root.querySelector('.band .title')?.textContent?.trim()} · ${root.getAnimations({ subtree: true }).length}`
                            )
                        ),
                    { capture: true, once: true }
                )
            })
    )
    await decisionButton(page, 'Development').click()
    expect(await nextFrame).toBe('Development · Choose a hex to develop · 0')
})

test('Undo after the slide brings the row back with the cube on its own box', async ({ page }) => {
    await openChicagoTurn(page)
    const views = await session(page, (s) => s.decisions)
    await chooseDecision(page, 'Development')
    await expect(band(page)).toContainText('Choose a hex to develop')
    await press(page, table(page).getByRole('button', { name: 'Undo', exact: true }))
    await expect(band(page)).toHaveText('Pick an Action')
    for (const view of views) {
        expect(await cubeAt(group(page, view.decision))).toBe(view.marker)
        await expect(group(page, view.decision).getByRole('button')).toBeEnabled()
    }
})

test('a Decision at End is a greyed, disabled group with its cube in the End box, named at End', async ({
    page
}) => {
    await openScenario(page, 'Decision at end')
    await expect(band(page)).toHaveText('Pick an Action')
    const views = await session(page, (s) => s.decisions)
    const atEnd = views.find((view) => !view.available)
    if (!atEnd) throw Error('No Decision at End')
    expect(atEnd.decision).toBe('Capitalization')
    const row = group(page, atEnd.decision)
    const button = row.getByRole('button')
    await expect(button).toBeDisabled()
    await expect(button).toHaveAccessibleName('Capitalization, at End')
    expect(await cubeAt(row)).toBe(atEnd.end)
    expect(await button.evaluate((element) => getComputedStyle(element).color)).toBe(
        await resolved(page, '--wc-disabled')
    )
    for (const view of views.filter((candidate) => candidate.available)) {
        await expect(group(page, view.decision).getByRole('button')).toBeEnabled()
    }
    expect(await faded(page)).toEqual([])
})
