import { expect, test, type Page } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { boxOf } from './helpers.js'
import { edgePast, type Edge } from './mapPlace.js'
import { expectPressable, meets } from './pressable.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

/** The marked spaces stand further apart than an upright phone's view is wide. */
const Uprights = [
    { name: '375x812', width: 375, height: 812 },
    { name: '390x844', width: 390, height: 844 }
] as const
/** In px. */
const Margin = 4
/** The error of a size read in floating point, in px. */
const Hair = 0.1

interface SeenMarker {
    readonly space: string
    readonly marker: BoundingBox
    readonly cross: BoundingBox
    readonly ring: BoundingBox
    readonly goods: BoundingBox | undefined
    readonly past: Edge | undefined
}

const viewOf = (table: ScenarioTable) => boxOf(table.page.locator('[data-board-view]'))

/** Read in one go, so each box is of the same moment of a slide. */
async function seenMarkers(table: ScenarioTable): Promise<SeenMarker[]> {
    const view = await viewOf(table)
    const drawn = await table.page.locator('[data-board-surface]').evaluate((surface) => {
        const boxIn = (part: Element | null) => {
            if (part === null) {
                throw new Error('A previewed marker has its ring, its cross and its space')
            }
            const { x, y, width, height } = part.getBoundingClientRect()
            return { x, y, width, height }
        }
        return [...surface.querySelectorAll('[data-marker-preview]')].map((preview) => {
            const space = preview.getAttribute('data-marker-preview') ?? ''
            const goods = surface.querySelector(`[data-goods-plate="${space}"]`)
            return {
                space,
                marker: boxIn(preview.querySelector('[data-preview-ring]')),
                cross: boxIn(preview.querySelector('[data-decline] circle')),
                ring: boxIn(surface.querySelector(`[data-pick="space:${space}"] > rect`)),
                goods: goods ? boxIn(goods) : undefined
            }
        })
    })
    return drawn.map((one) => ({ ...one, past: edgePast(one.ring, view) }))
}

const middleOf = ({ x, y, width, height }: BoundingBox) => ({ x: x + width / 2, y: y + height / 2 })

function fromRound(cross: BoundingBox, mark: BoundingBox): number {
    const [one, other] = [middleOf(cross), middleOf(mark)]
    return Math.hypot(one.x - other.x, one.y - other.y) - cross.width / 2 - mark.width / 2
}

function fromBox(cross: BoundingBox, box: BoundingBox): number {
    const { x, y } = middleOf(cross)
    const across = Math.max(box.x - x, 0, x - box.x - box.width)
    const down = Math.max(box.y - y, 0, y - box.y - box.height)
    return Math.hypot(across, down) - cross.width / 2
}

async function crossFaults(table: ScenarioTable): Promise<string[]> {
    const view = await viewOf(table)
    const seen = await seenMarkers(table)
    return seen
        .filter(({ past }) => past === undefined)
        .flatMap(({ space, cross, goods }) => [
            ...(cross.x < view.x - Hair || cross.x + cross.width > view.x + view.width + Hair
                ? [`${space}'s cross is cut by the view's side`]
                : []),
            ...(goods && fromBox(cross, goods) < 0 ? [`${space}'s cross meets its goods`] : []),
            ...seen.flatMap((other) => [
                ...(fromRound(cross, other.ring) < -Hair
                    ? [`${space}'s cross meets the ring of ${other.space}`]
                    : []),
                ...(fromRound(cross, other.marker) < -Hair
                    ? [`${space}'s cross meets the marker of ${other.space}`]
                    : []),
                ...(other.space !== space && meets(cross, other.cross)
                    ? [`${space}'s cross meets the cross of ${other.space}`]
                    : [])
            ])
        ])
}

for (const { name, width, height } of Uprights) {
    test.describe(`Contract, Pick conventions: a half-seen space’s red cross at ${name}`, () => {
        test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

        async function influence(page: Page): Promise<ScenarioTable> {
            await openFixture(page, 'cards-influence-two')
            const table = new ScenarioTable(page, true)
            await table.playCard('Influence')
            await table.settled()
            await table.boardAtRest()
            return table
        }

        async function cutMarker(table: ScenarioTable): Promise<SeenMarker & { inwards: 1 | -1 }> {
            const view = await viewOf(table)
            const cut = (await seenMarkers(table)).filter(({ marker, cross }) => {
                const { x } = middleOf(marker)
                const half = cross.width / 2
                return x - half < view.x || x + half > view.x + view.width
            })
            expect(cut).toHaveLength(1)
            const [one] = cut
            return { ...one, inwards: middleOf(one.marker).x < view.x + view.width / 2 ? 1 : -1 }
        }

        test('stands whole in the view under its space, over nothing', async ({ page }) => {
            const table = await influence(page)
            const seen = await seenMarkers(table)
            expect(seen.map(({ past }) => past)).toEqual([undefined, undefined])
            expect(await crossFaults(table)).toEqual([])
            const { cross, ring, inwards } = await cutMarker(table)
            const view = await viewOf(table)
            const edge =
                inwards > 0 ? cross.x - view.x : view.x + view.width - cross.x - cross.width
            expect(Math.abs(edge - Margin)).toBeLessThan(0.5)
            expect(cross.y).toBeGreaterThanOrEqual(ring.y + ring.height)
            await expectPressable(
                table,
                page.locator('[data-marker-preview] [data-decline] [role="button"]')
            )
        })

        test('a press on it leaves out its own space alone', async ({ page }) => {
            const table = await influence(page)
            const { space, cross } = await cutMarker(table)
            const kept = (await seenMarkers(table)).filter((one) => one.space !== space)
            const { x, y } = middleOf(cross)
            await page.touchscreen.tap(x, y)
            await table.settled()
            await expect(page.locator('[data-board-surface] [data-marker-preview]')).toHaveCount(1)
            expect(Object.keys(await table.litChips())).toEqual(
                kept.map((one) => `space:${one.space}`)
            )
            await expect(table.popup()).toHaveCount(0)
        })

        test('goes back under its marker as a slide brings it in, with no jump', async ({
            page
        }) => {
            const table = await influence(page)
            const { space, inwards } = await cutMarker(table)
            const seen = async () => {
                const one = (await seenMarkers(table)).find((each) => each.space === space)
                assertExists(one, `${space} has its marker`)
                return { marker: middleOf(one.marker), cross: middleOf(one.cross) }
            }
            const steps = [await seen()]
            await table.touchPan(
                inwards * 100,
                0,
                async () => {
                    expect(await crossFaults(table)).toEqual([])
                    steps.push(await seen())
                },
                25
            )
            const jumps = steps.slice(1).flatMap(({ marker, cross }, index) => {
                const slid = Math.abs(marker.x - steps[index].marker.x)
                const moved = Math.abs(cross.x - steps[index].cross.x)
                return moved > slid + 0.5 ? [`${moved} px in a slide of ${slid}`] : []
            })
            expect(jumps).toEqual([])
            const offs = steps.map(({ marker, cross }) => Math.abs(cross.x - marker.x))
            expect(offs[0]).toBeGreaterThan(10)
            expect(offs[offs.length - 1]).toBeLessThan(0.5)
        })
    })
}
