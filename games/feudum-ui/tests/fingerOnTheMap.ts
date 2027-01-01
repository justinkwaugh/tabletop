import { assertExists } from '@tabletop/common'
import { expect } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { stopTheClock } from './pageClock.js'
import type { ScenarioTable } from './scenarioTable.js'

async function midSlide({ page }: ScenarioTable, press: () => Promise<void>, further: number) {
    const map = page.locator('[data-board-surface]')
    const from = await boxOf(map)
    const gone = async () => {
        const { x, y } = await boxOf(map)
        return Math.hypot(x - from.x, y - from.y)
    }
    await stopTheClock(page)
    await press()
    for (let frames = 0; frames < 60 && (await gone()) <= further; frames += 1) {
        await page.clock.runFor(16)
    }
}

async function fingerDown(table: ScenarioTable, press: () => Promise<void>) {
    const { page } = table
    const touch = await page.context().newCDPSession(page)
    await midSlide(table, press, 5)
    const at = await page.evaluate(() => {
        const view = document.querySelector('[data-board-view]')?.getBoundingClientRect()
        // The drawing itself takes a press on what is lit alone: the rest goes to what holds it.
        const ground = document
            .querySelector('[data-board-surface]')
            ?.closest('[data-board-content]')
        if (!view || !ground) {
            return undefined
        }
        // The popup rides with the map, so the finger keeps as far from it as the view lets it.
        const popup = document.querySelector('[data-board-popup]')?.getBoundingClientRect() ?? view
        const off = (at: { x: number; y: number }) =>
            Math.hypot(at.x - popup.x - popup.width / 2, at.y - popup.y - popup.height / 2)
        const parts = [0.1, 0.5, 0.9]
        const [farthest] = parts
            .flatMap((across) =>
                parts.map((down) => ({
                    x: view.x + across * view.width,
                    y: view.y + down * view.height
                }))
            )
            .filter((at) => ground.contains(document.elementFromPoint(at.x, at.y)))
            .toSorted((a, b) => off(b) - off(a))
        return farthest
    })
    assertExists(at, 'The map shows beside the popup')
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] })
    await page.clock.resume()
    return touch
}

type At = { readonly x: number; readonly y: number }

export interface HeldSlide {
    readonly hasGone: () => Promise<boolean>
    /** Returns its number; the first finger's is 0. */
    readonly another: (at: At) => Promise<number>
    readonly lift: (finger: number) => Promise<void>
    readonly cancel: () => Promise<void>
}

export async function litMidSlide(table: ScenarioTable, press: () => Promise<void>): Promise<At> {
    const { page } = table
    await midSlide(table, press, 0)
    await page.clock.runFor(32)
    const at = await page.evaluate(() => {
        const view = document.querySelector('[data-board-view]')?.getBoundingClientRect()
        const lit = '[data-pick^="space:"][data-pick-role="lit"] [role="button"]'
        return [...document.querySelectorAll(`[data-board-surface] ${lit}`)]
            .map((ring) => {
                const { x, y, width, height } = ring.getBoundingClientRect()
                const at = { x: x + width / 2, y: y + height / 2 }
                const shows = view && at.x > view.x && at.x < view.right && at.y < view.bottom
                return { at, seen: shows && ring.contains(document.elementFromPoint(at.x, at.y)) }
            })
            .find(({ seen }) => seen)?.at
    })
    assertExists(at, 'Another lit space shows beside the popup')
    return at
}

/** The page's clock holds the slide still under it, and runs on from there. */
export async function touchLitSpace(
    table: ScenarioTable,
    press: () => Promise<void>
): Promise<HeldSlide> {
    const { page } = table
    const at = await litMidSlide(table, press)
    const down = await page.evaluateHandle(() => ({
        touched: new Promise<Element>((done) => {
            const on = ({ target }: Event) => target instanceof Element && done(target)
            window.addEventListener('touchstart', on, { capture: true, once: true })
        })
    }))
    const touch = await page.context().newCDPSession(page)
    const fingers = new Map<number, At>()
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel') =>
        touch.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: [...fingers].map(([id, { x, y }]) => ({ id, x, y }))
        })
    const another = async (at: At) => {
        const finger = fingers.size
        fingers.set(finger, at)
        await send('touchStart')
        return finger
    }
    await another(at)
    const lit = await down.evaluate(
        async ({ touched }) => (await touched).closest('[data-pick^="space:"]') !== null
    )
    expect(lit, 'the finger is on the lit space').toBe(true)
    await page.clock.resume()
    return {
        hasGone: () => down.evaluate(async ({ touched }) => !(await touched).isConnected),
        another,
        lift: async (finger) => {
            fingers.delete(finger)
            // A finger that is no longer named has lifted.
            await send(fingers.size > 0 ? 'touchMove' : 'touchEnd')
        },
        cancel: async () => {
            fingers.clear()
            await send('touchCancel')
        }
    }
}

/** Taken for another gesture's, so it presses nothing. */
export async function touchAndLeave({ page }: ScenarioTable): Promise<void> {
    const view = await boxOf(page.locator('[data-board-view]'))
    const touch = await page.context().newCDPSession(page)
    const at = { x: view.x + view.width / 2, y: view.y + 0.9 * view.height }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await touch.detach()
}

/**
 * Returns what takes it for another gesture's, so it presses nothing, and tells how many frames the
 * map then waits before it goes on.
 */
export async function stopTheSlide(
    table: ScenarioTable,
    press: () => Promise<void>
): Promise<() => Promise<number>> {
    const { page } = table
    const touch = await fingerDown(table, press)
    return async () => {
        const goesOn = await page.evaluateHandle(() => {
            const map = document.querySelector('[data-board-surface]')
            const box = () => map?.getBoundingClientRect() ?? new DOMRect()
            const { x, y } = box()
            const waited = new Promise<number>((done) => {
                const look = (frames: number) => {
                    const now = box()
                    if (Math.hypot(now.x - x, now.y - y) >= 0.05 || frames === 60) {
                        done(frames)
                    } else {
                        requestAnimationFrame(() => look(frames + 1))
                    }
                }
                window.addEventListener('touchcancel', () => look(0), { capture: true, once: true })
            })
            return { waited }
        })
        await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
        await touch.detach()
        return goesOn.evaluate(({ waited }) => waited)
    }
}
