import type { Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import type { WritId } from '@tabletop/feudum'
import { expect } from './errorWatch.js'
import { enlarged, ZoomRow } from './locators.js'
import type { ScenarioTable } from './scenarioTable.js'

export const writAt = (table: ScenarioTable, writId: string): Locator =>
    table.page.locator(`[data-mat-writ="${writId}"]`)
export const writPress = (table: ScenarioTable, writId: string): Locator =>
    writAt(table, writId).locator('button.face')
export const raisedWrit = (table: ScenarioTable): Locator =>
    table.page.locator('[data-raised-writ]')
export const raisedFace = (table: ScenarioTable): Locator =>
    table.page.locator('[data-raised-face]')
/** By the raised writ's corner, where no half of it lies. */
export async function lowerWrit(table: ScenarioTable): Promise<void> {
    const corner = { position: { x: 8, y: 8 } }
    await (table.phone ? raisedFace(table).tap(corner) : raisedFace(table).click(corner))
    await table.settled()
}
export const half = (table: ScenarioTable, key: string): Locator =>
    table.page.locator(`[data-mat-half="${key}"]`)
export const discardTab = (table: ScenarioTable): Locator => table.page.locator('[data-under-deck]')
export const tabbedWrits = (table: ScenarioTable): Locator => table.page.locator('[data-writ-tabs]')
export const tabOf = (table: ScenarioTable, writId: string): Locator =>
    table.page.locator(`[data-discard-tab="${writId}"]`)
export const deck = (table: ScenarioTable): Locator => table.page.locator('[data-writ-deck]')
export const foldedWrits = (table: ScenarioTable): Locator =>
    table.page.locator('[data-writs-fold="folded"], [data-mat-fold="folded"]')
export const foldBack = (table: ScenarioTable): Locator =>
    table.page.locator('[data-writs-fold="open"]')

export async function writsHeld(table: ScenarioTable): Promise<(string | null)[]> {
    const dots = table.page.locator('[data-writ-dot]')
    return (await dots.count()) > 0
        ? dots.evaluateAll((all) => all.map((one) => one.getAttribute('data-writ-dot')))
        : table.page
              .locator('[data-mat-writ]')
              .evaluateAll((all) => all.map((one) => one.getAttribute('data-mat-writ')))
}

/** The arrow keys step a carousel, over its cards and its writs alike. */
export async function bringToMiddle(table: ScenarioTable, key: string): Promise<void> {
    const keys = await table.page
        .locator('[data-hand-dots] :is([data-dot], [data-writ-dot])')
        .evaluateAll((dots) =>
            dots.map((dot) => dot.getAttribute('data-dot') ?? dot.getAttribute('data-writ-dot'))
        )
    const target = keys.indexOf(key)
    if (target < 0) {
        return
    }
    const focused = table.page.locator('[data-hand-row] [data-focus]')
    for (const _ of keys) {
        const at = await focused.evaluate(
            (slot) => slot.getAttribute('data-hand-card') ?? slot.getAttribute('data-mat-writ')
        )
        if (at === key) {
            break
        }
        await focused.locator('button.face').focus()
        await table.page.keyboard.press(keys.indexOf(at) < target ? 'ArrowRight' : 'ArrowLeft')
    }
    await table.handAtRest()
}

export async function bringWrit(table: ScenarioTable, writId: string): Promise<void> {
    if ((await tabbedWrits(table).count()) === 0 && (await foldedWrits(table).count()) > 0) {
        await table.press(foldedWrits(table))
        await expect(foldedWrits(table)).toHaveCount(0)
    }
    await bringToMiddle(table, writId)
    await expect(writAt(table, writId)).toHaveCount(1)
}

export async function raiseWrit(table: ScenarioTable, writId: string): Promise<void> {
    await bringWrit(table, writId)
    await table.press(writPress(table, writId))
    await expect(raisedWrit(table)).toHaveAttribute('data-raised-writ', writId)
}

export async function holdWrits(table: ScenarioTable, ...writs: readonly WritId[]): Promise<void> {
    await table.page.evaluate(async (held) => {
        const fixture = window.feudumFixture
        fixture.host.edit((state) => {
            for (const player of state.players) {
                player.writs = player.writs?.filter((writId) => !held.includes(writId))
            }
            state.getPlayerState(fixture.seat).writs = [...held]
        })
        await fixture.reload()
    }, writs)
    await table.boardAtRest()
}

/** A tablet's flat writs are read raised. */
export async function readWrit(table: ScenarioTable, writId: string): Promise<void> {
    await bringWrit(table, writId)
    const lens = writAt(table, writId).locator('[data-enlarge]:not([data-seat-panel] *)')
    if ((await lens.count()) === 0) {
        await raiseWrit(table, writId)
        await table.press(raisedWrit(table).locator('[data-enlarge]'))
    } else {
        await table.press(lens)
    }
    await table.grown(enlarged(table.page))
    await table.boardAtRest()
}

export async function putBack(table: ScenarioTable): Promise<void> {
    await table.page.keyboard.press('Escape')
    await expect(enlarged(table.page)).toHaveCount(0)
    await table.boardAtRest()
}

export async function writsSentBy(table: ScenarioTable, press: () => Promise<void>) {
    const sent = () => table.page.evaluate(() => window.feudumFixture.host.actions)
    const before = (await sent()).length
    await press()
    await table.settled()
    return (await sent())
        .slice(before)
        .filter(({ source }) => source === 'user')
        .map((action) => ({
            type: action.type,
            writId: 'writId' in action ? action.writId : undefined,
            alternative: 'alternative' in action ? action.alternative : undefined
        }))
}

export interface WritFrame {
    readonly deck?: BoundingBox
    readonly writs: readonly (BoundingBox & { readonly face: string })[]
    readonly pieces: readonly (BoundingBox & { readonly row: string })[]
    readonly over: readonly string[]
    readonly raised: boolean
}

declare global {
    interface Window {
        writFrames?: WritFrame[]
    }
}

export async function writFramesOf(
    table: ScenarioTable,
    act: () => Promise<void>
): Promise<WritFrame[]> {
    await table.page.evaluate((zoomRow) => {
        const frames: WritFrame[] = []
        window.writFrames = frames
        const boxOf = (element: Element) => {
            const { x, y, width, height } = element.getBoundingClientRect()
            return { x, y, width, height }
        }
        const watch = () => {
            if (window.writFrames !== frames) {
                return
            }
            const shown = (element: Element) =>
                getComputedStyle(element).visibility !== 'hidden' &&
                element.getBoundingClientRect().width > 0
            const copies = [
                ...document.querySelectorAll('[data-flight-row="writs"] [data-flight-side]')
            ].filter(shown)
            const pieces = [
                ...document.querySelectorAll(
                    ':is([data-flight-row="goods"], [data-flight-row="shillings"]) [data-flight-side]'
                )
            ].filter(shown)
            const backs = [...document.querySelectorAll('[data-writ-deck] > *')]
            const buttons = [...document.querySelectorAll(`${zoomRow} button`)].map(boxOf)
            const over = [...copies, ...backs].flatMap((one) => {
                const box = boxOf(one)
                return buttons.some(
                    (button) =>
                        box.x < button.x + button.width &&
                        button.x < box.x + box.width &&
                        box.y < button.y + button.height &&
                        button.y < box.y + box.height
                )
                    ? [`${one.className} ${Math.round(box.x)} ${Math.round(box.y)}`]
                    : []
            })
            const raised = document.querySelector('[data-raised-writ]')
            frames.push({
                ...(backs[0] ? { deck: boxOf(backs[0]) } : {}),
                writs: copies.map((copy) => ({
                    ...boxOf(copy),
                    face: copy.querySelector('[aria-label]')?.getAttribute('aria-label') ?? ''
                })),
                pieces: pieces.map((piece) => ({
                    ...boxOf(piece),
                    row: piece.closest('[data-flight-row]')?.getAttribute('data-flight-row') ?? ''
                })),
                over,
                raised: raised !== null && shown(raised)
            })
            requestAnimationFrame(watch)
        }
        requestAnimationFrame(watch)
    }, ZoomRow)
    await act()
    await table.settled()
    return table.page.evaluate(() => {
        const frames = window.writFrames ?? []
        window.writFrames = undefined
        return frames
    })
}
