import type { Page } from '@playwright/test'
import { expect } from './errorWatch.js'

interface UndoFrame {
    readonly flying: boolean
    readonly undo: boolean
}

export async function watchUndo(page: Page): Promise<void> {
    await page.evaluate(() => {
        const seen: UndoFrame[] = []
        Object.assign(window, { feudumUndoStands: seen })
        const sample = () => {
            seen.push({
                flying: [...document.querySelectorAll('[data-flight-face="writ"]')].some(
                    (one) => getComputedStyle(one).visibility === 'visible'
                ),
                undo: [...document.querySelectorAll('button')].some(
                    (button) =>
                        button.textContent?.trim() === 'Undo' &&
                        getComputedStyle(button).pointerEvents !== 'none'
                )
            })
            requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
    })
}

/** R-X.2 It takes no press from the first frame with a writ in the air on. */
export async function expectUndoEndedByTheDraw(page: Page): Promise<void> {
    const frames = await page.evaluate((): UndoFrame[] =>
        JSON.parse(JSON.stringify(Reflect.get(window, 'feudumUndoStands')))
    )
    const draws = frames.findIndex(({ flying }) => flying)
    expect(draws).toBeGreaterThan(0)
    expect(frames.slice(draws).filter(({ undo }) => undo)).toEqual([])
}
