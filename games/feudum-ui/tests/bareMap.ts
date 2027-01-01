import { expect } from '@playwright/test'
import type { ScenarioTable } from './scenarioTable.js'

/** In full screen the whole of the dialog under its toolbar. */
export const TheView =
    'dialog:modal .scaling-surface > :first-child, [data-board-view]:not(:has(dialog:modal))'

export const bareMap = (table: ScenarioTable) =>
    table.page.evaluate((theView) => {
        const view = document.querySelector(theView)?.getBoundingClientRect()
        const strip = document.querySelector('.expanded-hand')?.getBoundingClientRect()
        const presses = [
            ...document.querySelectorAll(
                '[data-board-surface] [role="button"], [data-guild-board], [data-chip]'
            )
        ].map((one) => one.getBoundingClientRect())
        let best = { x: 0, y: 0, room: 0 }
        if (!view) {
            return best
        }
        const drawn = document.querySelector('[data-board-surface]')?.getBoundingClientRect()
        const feet = [strip?.top, drawn?.bottom, view.bottom].map((foot) => foot ?? view.bottom)
        const foot = Math.min(...feet) - 12
        for (let y = view.top + 12; y < foot; y += 6) {
            for (let x = Math.max(view.left, 0) + 12; x < view.right - 12; x += 6) {
                const on = document.elementFromPoint(x, y)
                if (!on?.closest('[data-board-view]') || on.closest('button')) {
                    continue
                }
                if (getComputedStyle(on).cursor === 'pointer') {
                    continue
                }
                const room = Math.min(
                    ...presses.map(({ left, right, top, bottom }) =>
                        Math.hypot(
                            Math.max(left - x, x - right, 0),
                            Math.max(top - y, y - bottom, 0)
                        )
                    )
                )
                if (room > best.room) {
                    best = { x, y, room }
                }
            }
        }
        return best
    }, TheView)

export async function tapTwice(table: ScenarioTable): Promise<void> {
    const { x, y, room } = await bareMap(table)
    expect(room).toBeGreaterThan(8)
    await table.page.touchscreen.tap(x, y)
    await table.page.touchscreen.tap(x, y)
}
