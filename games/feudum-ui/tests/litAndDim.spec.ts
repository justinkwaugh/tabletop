import { expect, type Locator } from '@playwright/test'
import { shot as shotOf } from './helpers.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

interface Stroke {
    readonly width: number
    readonly opacity: number
    readonly ink: string
}

const round = (value: number) => Number(value.toFixed(3))

const strokesIn = async (shapes: Locator): Promise<Stroke[]> => {
    const found = await shapes.evaluateAll((all) =>
        all.map((shape) => {
            const { strokeWidth, strokeOpacity, stroke } = getComputedStyle(shape)
            return {
                width: Number.parseFloat(strokeWidth),
                opacity: Number.parseFloat(strokeOpacity),
                ink: stroke
            }
        })
    )
    return found.map(({ width, opacity, ink }) => ({
        width: round(width),
        opacity: round(opacity),
        ink
    }))
}

const painted = (table: ScenarioTable, name: string) =>
    table.page.locator('[data-board-view]').evaluate((view, variable) => {
        const probe = document.createElement('span')
        probe.style.color = `var(${variable})`
        view.append(probe)
        const { color } = getComputedStyle(probe)
        probe.remove()
        return color
    }, name)

/** Each stroke's width and how much of it shows. */
const glowOf = (ring: number, ink: string, { strength = 1, spread = 1 } = {}): Stroke[] =>
    [
        [34, 0.1],
        [24, 0.14],
        [15, 0.22],
        [8, 0.35]
    ].map(([wider, opacity]) => ({
        width: round(ring + wider * spread),
        opacity: round(opacity * strength),
        ink
    }))

const PickedGlow = { strength: 1.4, spread: 1.2 } as const
const glowIn = (pick: Locator) =>
    pick.locator('xpath=preceding-sibling::*[1][@data-pick-under]//*[@data-pick-glow]/*')
const veilsOn = (table: ScenarioTable, piece: string) =>
    table.page.locator(`[data-board-surface] [data-world="${piece}"] [data-dim-veil]`)

const underVeil = (table: ScenarioTable): Promise<string[]> =>
    table.page.locator('[data-board-surface]').evaluate((surface) => {
        const bright = ['lit', 'picked', 'being-decided'].map(
            (role) => `[data-pick-role="${role}"]`
        )
        // A guild board lies over the table's own ground, so only its own veil darkens it.
        const veilsOver = (target: string) =>
            /^(guild|reeve):/.test(target)
                ? '[data-layer="guilds"] [data-dim-veil="ground"]'
                : '[data-layer="routes"] [data-dim-veil="ground"]'
        const worldOf = (target: string) => {
            const [kind, ...rest] = target.split(':')
            if (kind === 'space' || kind === 'feudum') {
                return `disc:${rest[0]}`
            }
            if (kind === 'pilfer') {
                const [space, from, resource] = rest
                return from === 'landscape' ? `landscape:${space}` : `good:${space}:${resource}`
            }
            return kind === 'marker' ? `marker:${rest[0]}:${rest[2]}` : target
        }
        return [...surface.querySelectorAll(`[data-pick]:is(${bright.join(', ')})`)].flatMap(
            (pick) => {
                const target = pick.getAttribute('data-pick') ?? ''
                const piece = surface.querySelector(`[data-world="${worldOf(target)}"]`)
                const onGround = /^(guild|reeve|voyage|military|stack):/.test(target)
                // A way's picture is its pick's own, drawn over the dark: it has no piece to veil.
                if (!piece && !onGround && !target.startsWith('way:')) {
                    return [`${target} has no piece`]
                }
                const [, x, y] = /translate\((\S+) (\S+)\)/.exec(
                    pick.getAttribute('transform') ?? ''
                ) ?? ['', '0', '0']
                const covered =
                    onGround &&
                    [...surface.querySelectorAll(veilsOver(target))].some(
                        (veil) =>
                            veil instanceof SVGGeometryElement &&
                            veil.isPointInFill(new DOMPoint(Number(x), Number(y)))
                    )
                return covered || piece?.querySelector('[data-dim-veil]') ? [target] : []
            }
        )
    })

const effects = (table: ScenarioTable): Promise<string[]> =>
    table.page.locator('[data-board-surface]').evaluate((surface) =>
        [
            ...surface.querySelectorAll(
                '[data-pick], [data-pick] *, [data-pick-under], [data-pick-under] *, [data-reach-route] *, [data-trail] *, [data-dim-veil], :is([data-layer="locations"], [data-layer="contents"], [data-layer="pieces"], [data-layer="tracks"]) *'
            )
        ].flatMap((element) => {
            const { opacity, filter, maskImage, mixBlendMode } = getComputedStyle(element)
            const plain =
                Number(opacity) === 1 &&
                filter === 'none' &&
                (maskImage === 'none' || maskImage === '') &&
                mixBlendMode === 'normal'
            const holder = element.closest('[data-pick], [data-world]')
            const named = holder?.getAttribute('data-pick') ?? holder?.getAttribute('data-world')
            return plain ? [] : [`${element.tagName} in ${named}`]
        })
    )

async function expectEvenDark(table: ScenarioTable, when: string): Promise<void> {
    expect(await underVeil(table), when).toEqual([])
    expect(await effects(table), when).toEqual([])
}

const Bright = ['lit', 'picked', 'being-decided']
    .map((role) => `[data-board-surface] [data-pick-role="${role}"]`)
    .join(', ')

/** R-3.7.4 The last step's space holds three goods. */
async function pilferGoods(table: ScenarioTable): Promise<void> {
    await table.playCard('Move')
    await table.pressPick('space:space.desert.1')
}

/** R-3.7.5 The round's Move again, its one step sent. */
async function repeatMove(table: ScenarioTable): Promise<void> {
    await table.playCard('Repeat')
    await table.replay('Move')
    await table.pressPick('space:space.forest.2')
}

/** R-4.3.2 An Improve to a feudum whose own tile is gone: the stacks ask for one. */
async function improveForATile(table: ScenarioTable): Promise<void> {
    await table.playCard('Improve')
    await table.pressPick('space:space.forest.3')
    await table.press(table.popupRow('Monk feudum'))
}

/** R-4.7 */
async function scoringPush(table: ScenarioTable): Promise<void> {
    await table.playCard('Guild')
    await table.pressPick('guild:merchant')
    await table.openOnGrown('push')
    await table.pressPair('good:food', 'good:food', 'good:sulfur', 'good:sulfur')
    await expect(table.reeveOffer()).toHaveAttribute('data-pick-role', 'lit')
}

type Opens = string | ((table: ScenarioTable) => Promise<void>)

const Picks: readonly (readonly [fixture: string, opens?: Opens])[] = [
    ['setup-pawn'],
    ['cards-merchant-under-marker', 'Influence'],
    ['cards-migrate', 'Migrate'],
    ['cards-improve-town', 'Improve'],
    ['cards-tend-landscape', 'Improve'],
    ['cards-tile-gone-epoch-3', improveForATile],
    ['cards-harvest-farmer', 'Harvest'],
    ['cards-tax-knight', 'Tax'],
    ['move-reach-three', 'Move'],
    ['move-ferry', 'Move'],
    ['move-monster-route', 'Move'],
    ['move-pinned', 'Move'],
    ['move-pilfers', pilferGoods],
    ['voyage-repeat', repeatMove],
    ['conquer-monster', 'Conquer'],
    ['conquer-feudum', 'Conquer'],
    ['conquer-commit-writs'],
    ['conquer-service-ask'],
    ['conquer-asked-defend'],
    ['starve-asks', 'Conquer'],
    ['guild-pick', 'Guild'],
    ['guild-feast', 'Guild'],
    ['reeve-offer', scoringPush],
    ['nourish-choice']
]

for (const [fixture, opens] of Picks) {
    scenario(
        `Contract, Pick conventions: nothing lit lies under the dark, and nothing is drawn see-through (${fixture})`,
        fixture,
        async (table) => {
            if (typeof opens === 'string') {
                await table.playCard(opens)
            } else {
                await opens?.(table)
            }
            await table.settled()
            await expect(table.page.locator(Bright)).not.toHaveCount(0)
            await expectEvenDark(table, 'as it opens')
            const first = table
                .lit()
                .filter({ has: table.page.locator('[role="button"]') })
                .first()
            if ((await first.count()) > 0) {
                await table.pressPick((await first.getAttribute('data-pick')) ?? '')
                await table.settled()
                await expectEvenDark(table, 'after its first press')
            }
        },
        ['desktop']
    )
}

scenario(
    'Contract, Pick conventions: lit, far, picked and dimmed, on a space, a piece and a road',
    'move-reach-three',
    async (table) => {
        await table.playCard('Move')
        await table.settled()
        const gold = await painted(table, '--feudum-accent')
        const white = await painted(table, '--feudum-pick-core')
        const pawn = table.pick('pawn:p1:1')
        await expect(pawn).toHaveAttribute('data-pick-role', 'picked')
        expect(await strokesIn(glowIn(pawn))).toEqual(glowOf(11, gold, PickedGlow))
        expect(await strokesIn(pawn.locator('[data-pick-core] > *'))).toEqual([
            { width: 4.95, opacity: 1, ink: white }
        ])
        await expect(veilsOn(table, 'pawn:p1:1')).toHaveCount(0)

        const near = table.lit().and(table.page.locator('[data-reach="1"]')).first()
        expect(await strokesIn(glowIn(near))).toEqual(glowOf(6, gold))
        await expect(near.locator('[data-pick-core]')).toHaveCount(0)
        const far = table.lit().and(table.page.locator('[data-reach="3"]')).first()
        expect(await strokesIn(glowIn(far))).toEqual(glowOf(4, gold, { strength: 0.5 }))
        await expect(far.locator('[data-pick-refused], rect[stroke-dasharray]')).not.toHaveCount(0)
        const litSpace = (await near.getAttribute('data-pick'))?.replace('space:', '') ?? ''
        await expect(veilsOn(table, `disc:${litSpace}`)).toHaveCount(0)

        const roads = table.page.locator('[data-board-surface] [data-reach-route]')
        for (const [road, strength] of [
            [roads.and(table.page.locator(':not([data-far])')).first(), 1],
            [roads.and(table.page.locator('[data-far]')).first(), 0.5]
        ] as const) {
            const glow = await strokesIn(road.locator('[data-pick-glow] > *'))
            expect(glow.map(({ opacity }) => opacity)).toEqual(
                [0.12, 0.2, 0.3].map((opacity) => round(opacity * strength))
            )
            expect([glow[0].width - glow[1].width, glow[1].width - glow[2].width]).toEqual([9, 8])
        }

        const dark = await painted(table, '--feudum-veil')
        const dimmed = table.page
            .locator('[data-board-surface] [data-pick^="space:"][data-pick-role="dimmed"]')
            .first()
        const dimSpace = (await dimmed.getAttribute('data-pick'))?.replace('space:', '') ?? ''
        const veils = [
            table.page.locator('[data-layer="routes"] [data-dim-veil="ground"]'),
            veilsOn(table, `disc:${dimSpace}`).first(),
            table.page.locator('[data-layer="guilds"] [data-dim-veil="ground"]').first()
        ]
        for (const veil of veils) {
            expect(
                await veil.evaluate((shape) => {
                    const { fill, fillOpacity } = getComputedStyle(shape)
                    return { fill, fillOpacity }
                })
            ).toEqual({ fill: dark, fillOpacity: '1' })
        }
        await shotOf(table.page, `lit-and-dim-move-${table.phone ? 'phone' : 'desk'}`)

        await table.pressPick('space:space.forest.3')
        const trail = table.page.locator('[data-board-surface] [data-trail="1"]')
        expect(await strokesIn(trail.locator('[data-pick-glow] > *'))).toEqual(
            [
                [39.2, 0.168],
                [28.4, 0.28],
                [18.8, 0.42]
            ].map(([width, opacity]) => ({ width, opacity, ink: gold }))
        )
        await expect(trail.locator('[data-pick-core]')).toHaveCount(1)
    }
)

scenario(
    'Contract, Pick conventions: a refused piece rings and glows red, bright, and dims again as it clears',
    'move-pinned',
    async (table) => {
        await table.playCard('Move')
        await table.settled()
        const pinned = table.pick('pawn:p1:1')
        await expect(veilsOn(table, 'pawn:p1:1')).not.toHaveCount(0)
        const red = await painted(table, '--feudum-danger')
        await table.press(pinned.locator('[data-refuse-press]'))
        await expect(pinned.locator('[data-pick-refused]')).toHaveCount(1)
        const [glow, veils] = await Promise.all([
            strokesIn(glowIn(pinned)),
            veilsOn(table, 'pawn:p1:1').count()
        ])
        expect(glow).toEqual(glowOf(8, red))
        expect(veils).toBe(0)
        await expect(pinned.locator('[data-pick-refused]')).toHaveCount(0)
        await expect(veilsOn(table, 'pawn:p1:1')).not.toHaveCount(0)
    }
)

scenario(
    'Contract, Guild and Feast: a grown board’s lit piece glows round its ring with no blur, the board as bright as ever',
    'guild-pick',
    async (table) => {
        await table.playCard('Guild')
        await table.pressPick('guild:merchant')
        await table.openOnGrown('trade')
        const piece = table.grownGuild().locator('button[data-trade-role="lit"]').first()
        const shadows = await piece.evaluate((one) => getComputedStyle(one).boxShadow)
        expect([...shadows.matchAll(/0px 0px 0px (\S+)px/g)].map(([, spread]) => spread)).toEqual([
            '2',
            '3.75',
            '6',
            '8.5'
        ])
        await expect(table.grownGuild().locator('[data-dim-veil]')).toHaveCount(0)
    }
)
