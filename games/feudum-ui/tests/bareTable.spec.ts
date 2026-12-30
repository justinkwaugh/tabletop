import { expect } from '@playwright/test'
import { scenario, type ScenarioTable } from './scenarioTable.js'

/** In board units. */
const brightGround = (table: ScenarioTable): Promise<string[]> =>
    table.page.locator('[data-board-surface]').evaluate((surface) => {
        if (!(surface instanceof SVGSVGElement)) {
            throw new Error('the table is drawn in an SVG')
        }
        const veil = surface.querySelector('[data-layer="routes"] [data-dim-veil="ground"]')
        const { x, y, width, height } = surface.viewBox.baseVal
        const steps = (from: number, length: number) =>
            Array.from({ length: 41 }, (_, step) => from + 1 + ((length - 2) * step) / 40)
        return steps(x, width).flatMap((across) =>
            steps(y, height).flatMap((down) =>
                veil instanceof SVGGeometryElement && veil.isPointInFill(new DOMPoint(across, down))
                    ? []
                    : [`${Math.round(across)} ${Math.round(down)}`]
            )
        )
    })

scenario(
    'Contract, Dimming: under a map pick the bare table is as dark as the map',
    'move-reach-three',
    async (table) => {
        await table.playCard('Move')
        await table.boardAtRest()
        expect(await brightGround(table)).toEqual([])
    }
)

scenario(
    'Contract, Dimming: where the guild boards slid off it the bare table is as dark as the map',
    'guild-pick',
    async (table) => {
        await table.playCard('Guild')
        await table.boardAtRest()
        expect(await brightGround(table), 'the six boards in').toEqual([])
        await table.pressPick('guild:merchant')
        await table.boardAtRest()
        expect(await brightGround(table), 'one board grown').toEqual([])
    }
)
