// @vitest-environment node
import { createRawSnippet } from 'svelte'
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import { GuildIds, type GuildId } from '@tabletop/feudum'
import UprightArea from './UprightArea.svelte'

const children = createRawSnippet(() => ({ render: () => '<span></span>' }))

/**
 * R-1.2.3 The print lies on its side, its top toward the board's nearer edge: west or east by
 * guild.
 */
const Upright: Record<GuildId, string> = {
    alchemist: 'rotate(90deg)',
    merchant: 'rotate(90deg)',
    farmer: 'rotate(90deg)',
    knight: 'rotate(-90deg)',
    noble: 'rotate(-90deg)',
    monk: 'rotate(-90deg)'
}

function transformOf(markup: string, attribute: string): string | undefined {
    const turned = markup.match(new RegExp(`<div[^>]*${attribute}[^>]*>`))?.[0]
    return turned?.match(/transform:\s*([^;"]+)/)?.[1]
}

describe('R-1.3 an upright guild area stands its print upright (contract: Upright guild areas)', () => {
    it.each(GuildIds)('off the board, the %s print is turned upright', (guild) => {
        const markup = render(UprightArea, { props: { guild, long: 310, children } }).body
        expect(transformOf(markup, 'data-upright-turned')).toBe(
            `translate(-50%, -50%) ${Upright[guild]}`
        )
    })
})
