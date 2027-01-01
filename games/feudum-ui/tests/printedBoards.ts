import { existsSync } from 'node:fs'

/** A desk draws no guild area at rest, so the folder, not the page, says so. */
export function boardsPrinted(): boolean {
    return existsSync(new URL('../src/lib/art/supplied/board.guild.merchant.webp', import.meta.url))
}

export const NoPrint = 'no printed board in the folder'
