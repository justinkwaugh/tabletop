import type { Page } from '@playwright/test'

/**
 * R-X.1, docs/hidden-information.md: but for the ids counted out anew each time a table is mounted.
 */
export function wholeTable(page: Page): Promise<string[]> {
    return page.locator('div[data-game-ui]').evaluate((table) =>
        [...table.querySelectorAll('*')].map((element) => {
            const { x, y, width, height } = element.getBoundingClientRect()
            const attributes = [...element.attributes]
                .map(({ name, value }) => `${name}="${value.replace(/\bc\d+(?!\w)/g, 'c')}"`)
                .toSorted()
                .join(' ')
            const text = [...element.childNodes]
                .flatMap((node) => (node instanceof Text ? [node.data.trim()] : []))
                .join('')
            const box = [x, y, width, height].map((side) => side.toFixed(1)).join(' ')
            return `<${element.tagName} ${attributes}> ${text} [${box}]`
        })
    )
}
