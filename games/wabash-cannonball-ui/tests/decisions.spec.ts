import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    actionArea,
    chooseDecision,
    decisionButton,
    failOnPageErrors,
    header,
    openChicagoTurn,
    openScenario,
    press,
    session,
    table,
    tracks
} from './table.js'

failOnPageErrors()

// The Actions panel of the tracks strip above the map.
function actions(page: Page) {
    return tracks(page).getByRole('group', { name: 'Actions', exact: true })
}

// A Decision's tile in the Actions, a key while the player picks or not, by its name.
function tile(page: Page, decision: string) {
    return actions(page).locator('.tile.decision', {
        has: page.locator('.name', { hasText: decision })
    })
}

function undo(page: Page) {
    return table(page).getByRole('button', { name: 'Undo', exact: true })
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

// Each segment of a tile's meter: its fill and whether it is drawn with a ring.
function segments(target: Locator): Promise<{ fill: string; ringed: boolean }[]> {
    return target.locator('.seg').evaluateAll((segs) =>
        segs.map((seg) => {
            const style = getComputedStyle(seg)
            return { fill: style.backgroundColor, ringed: style.boxShadow !== 'none' }
        })
    )
}

// Every ringed segment of the Actions, as "Decision index", counted from 0.
async function ringed(page: Page): Promise<string[]> {
    const found: string[] = []
    for (const view of await session(page, (s) => s.decisions)) {
        const segs = await segments(tile(page, view.decision))
        segs.forEach((seg, index) => {
            if (seg.ringed) found.push(`${view.decision} ${index}`)
        })
    }
    return found
}

// Pick an Action: the tag on the turn line, no action box, and a key per Decision not at End
// reading its count over one segment per time before End, the last End, the taken ones filled.
async function expectPicking(page: Page) {
    await expect(header(page)).toContainText('Pick an Action')
    await expect(table(page).locator('.action-area')).toHaveCount(0)
    const [tan, empty, endEmpty] = await Promise.all(
        ['--wc-tan', '--wc-track-empty', '--wc-track-end'].map((token) => resolved(page, token))
    )
    for (const view of await session(page, (s) => s.decisions)) {
        if (!view.available) continue
        const key = decisionButton(page, view.decision)
        await expect(key).toHaveAccessibleName(`${view.decision}, ${view.marker} of ${view.end}`)
        await expect(key).toBeEnabled()
        await expect(key).toHaveAttribute('aria-pressed', 'false')
        await expect(key.locator('.value')).toHaveText(`${view.marker}/${view.end}`)
        await expect(key.locator('.meter')).toHaveAttribute('aria-hidden', 'true')
        const segs = await segments(key)
        expect(segs.map((seg) => seg.fill)).toEqual(
            Array.from({ length: view.end }, (_, index) =>
                index < view.marker ? tan : index === view.end - 1 ? endEmpty : empty
            )
        )
    }
}

for (const width of [1280, 1440]) {
    test(`at ${width} px Pick an Action is a tag on the turn line and a key per Decision in the Actions, reading its count over its meter, with no action box`, async ({
        page
    }) => {
        await page.setViewportSize({ width, height: 900 })
        await openChicagoTurn(page)
        const views = await session(page, (s) => s.decisions)
        expect(views.map((view) => `${view.decision} ${view.marker}/${view.end}`)).toEqual([
            'Capitalization 0/3',
            'Development 1/4',
            'Expansion 2/5'
        ])
        await expect(header(page).locator('.cue')).toHaveText('Pick an Action')
        await expectPicking(page)
        // The three keys in one row, in the Decisions' order.
        const tops: number[] = []
        for (const view of views) {
            const box = await decisionButton(page, view.decision).boundingBox()
            if (!box) throw Error('No key box')
            tops.push(box.y)
        }
        for (const top of tops) expect(Math.abs(top - (tops[0] ?? 0))).toBeLessThan(1)
        await expect(actions(page).getByRole('button')).toHaveText([
            /^Capitalization/,
            /^Development/,
            /^Expansion/
        ])
        if (width === 1280) {
            const frame = await table(page).locator('.board-frame').boundingBox()
            expect(frame?.height ?? 0).toBeGreaterThanOrEqual(440)
        }
    })
}

test('pointing at a Decision, by hover or by keyboard focus, rings exactly the segment a press would fill', async ({
    page
}) => {
    await openChicagoTurn(page)
    await page.mouse.move(0, 0)
    expect(await ringed(page)).toEqual([])

    await decisionButton(page, 'Development').hover()
    expect(await ringed(page)).toEqual(['Development 1'])
    await page.mouse.move(0, 0)
    expect(await ringed(page)).toEqual([])

    await decisionButton(page, 'Capitalization').focus()
    await page.keyboard.press('Tab')
    await expect(decisionButton(page, 'Development')).toBeFocused()
    expect(await ringed(page)).toEqual(['Development 1'])
    await page.keyboard.press('Tab')
    await expect(decisionButton(page, 'Expansion')).toBeFocused()
    expect(await ringed(page)).toEqual(['Expansion 2'])
})

test('a press stages the Decision within one frame, its tile dark, its next segment filled and counted, with nothing moving', async ({
    page
}) => {
    await openChicagoTurn(page)
    const nextFrame = actions(page).evaluate(
        (root) =>
            new Promise<string>((resolve) => {
                root.addEventListener(
                    'click',
                    () =>
                        requestAnimationFrame(() =>
                            resolve(
                                `${window.wabashSession.stagedDecision ?? 'none'} · ${document.querySelector('[data-game-ui="wabash-cannonball"] .action-area .title')?.textContent?.trim()} · ${document.getAnimations().length}`
                            )
                        ),
                    { capture: true, once: true }
                )
            })
    )
    await decisionButton(page, 'Expansion').click()
    expect(await nextFrame).toBe('Expansion · Choose a railroad to build · 0')
    await expect(header(page).locator('.cue')).toHaveCount(0)

    await page.mouse.move(0, 0)
    const staged = decisionButton(page, 'Expansion')
    await expect(staged).toHaveAttribute('aria-pressed', 'true')
    await expect(staged.locator('.value')).toHaveText('3/5')
    expect(await staged.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
        await resolved(page, '--wc-ink')
    )
    const tan = await resolved(page, '--wc-tan')
    expect((await segments(staged)).map((seg) => seg.fill === tan)).toEqual([
        true,
        true,
        true,
        false,
        false
    ])
    // The others stay keys, as they were.
    await expect(decisionButton(page, 'Development')).toBeEnabled()
    await expect(decisionButton(page, 'Development').locator('.value')).toHaveText('1/4')
    await expect(decisionButton(page, 'Capitalization').locator('.value')).toHaveText('0/3')
})

test('a press on another Decision switches the stage in one press, and one Undo returns to Pick an Action', async ({
    page
}) => {
    await openChicagoTurn(page)
    await chooseDecision(page, 'Expansion')
    await expect(actionArea(page)).toContainText('Choose a railroad to build')

    await chooseDecision(page, 'Development')
    await expect(actionArea(page)).toContainText('Choose a hex to develop')
    await expect(actionArea(page)).not.toContainText('Choose a railroad to build')
    await expect(decisionButton(page, 'Development')).toHaveAttribute('aria-pressed', 'true')
    await expect(decisionButton(page, 'Development').locator('.value')).toHaveText('2/4')
    await expect(decisionButton(page, 'Expansion')).toHaveAttribute('aria-pressed', 'false')
    await expect(decisionButton(page, 'Expansion').locator('.value')).toHaveText('2/5')

    await chooseDecision(page, 'Capitalization')
    await expect(actionArea(page)).toContainText('Choose a share to offer')

    await press(page, undo(page))
    expect(await session(page, (s) => s.stagedDecision ?? 'none')).toBe('none')
    await expectPicking(page)
})

test('Undo after choosing a railroad returns to Choose a railroad to build with Expansion still chosen, and the railroad can be swapped', async ({
    page
}) => {
    await openChicagoTurn(page)
    await chooseDecision(page, 'Expansion')
    const choices = actionArea(page).locator('button.railroad')
    await expect(choices).toHaveCount(2)
    const [first, second] = await session(page, (s) =>
        s.expandChoices.map((choice) => choice.railroadId)
    )
    if (!first || !second) throw Error('The Chicago turn offers two railroads to build')

    await press(page, choices.first())
    await expect
        .poll(() => session(page, (s) => s.gameState.expansion?.railroadId ?? 'none'))
        .toBe(first)
    await expect(actionArea(page)).toContainText('End expansion')

    await press(page, undo(page))
    await expect(actionArea(page)).toContainText('Choose a railroad to build')
    expect(await session(page, (s) => s.stagedDecision)).toBe('Expansion')
    await expect(decisionButton(page, 'Expansion')).toHaveAttribute('aria-pressed', 'true')
    await expect(decisionButton(page, 'Expansion').locator('.value')).toHaveText('3/5')

    await press(page, choices.nth(1))
    await expect
        .poll(() => session(page, (s) => s.gameState.expansion?.railroadId ?? 'none'))
        .toBe(second)

    await press(page, undo(page))
    await expect(actionArea(page)).toContainText('Choose a railroad to build')
    await press(page, undo(page))
    await expectPicking(page)
})

test('a Decision at End is a flat greyed tile reading End, its End segment red; pointing at Expansion rings its fourth segment and a press reads 4/5', async ({
    page
}) => {
    await openScenario(page, 'Decision at end')
    await expect(header(page)).toContainText('Pick an Action')
    const views = await session(page, (s) => s.decisions)
    expect(views.map((view) => `${view.decision} ${view.available ? view.marker : 'End'}`)).toEqual(
        ['Capitalization End', 'Development 1', 'Expansion 3']
    )
    await expectPicking(page)

    const atEnd = decisionButton(page, 'Capitalization')
    await expect(atEnd).toBeDisabled()
    await expect(atEnd).toHaveAccessibleName('Capitalization, at End')
    await expect(atEnd.locator('.value')).toHaveText('End')
    expect(await atEnd.evaluate((element) => getComputedStyle(element).color)).toBe(
        await resolved(page, '--wc-disabled')
    )
    expect(await atEnd.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
        await resolved(page, '--wc-panel')
    )
    const [tan, stamp] = await Promise.all([
        resolved(page, '--wc-tan'),
        resolved(page, '--wc-stamp')
    ])
    expect((await segments(atEnd)).map((seg) => seg.fill)).toEqual([tan, tan, stamp])

    await decisionButton(page, 'Expansion').hover()
    expect(await ringed(page)).toEqual(['Expansion 3'])
    await atEnd.hover({ force: true })
    expect(await ringed(page)).toEqual([])

    await chooseDecision(page, 'Expansion')
    await expect(decisionButton(page, 'Expansion').locator('.value')).toHaveText('4/5')
    expect(
        (await segments(decisionButton(page, 'Expansion'))).map((seg) => seg.fill === tan)
    ).toEqual([true, true, true, true, false])
})
