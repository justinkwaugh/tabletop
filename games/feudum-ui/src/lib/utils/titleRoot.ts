import { assertExists } from '@tabletop/common'

/** The site marks the title's root `data-game-ui`, so a lookup never leaves the table. */
export function titleRootOf(node: Element): Element {
    const root = node.closest('[data-game-ui]')
    assertExists(root, 'The table is drawn inside the title’s root')
    return root
}
