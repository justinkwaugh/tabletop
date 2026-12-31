import { describe, expect, it } from 'vitest'
import { createRawSnippet } from 'svelte'
import { render } from 'svelte/server'
import CardFrame from './CardFrame.svelte'

const children = createRawSnippet(() => ({ render: () => '<i>art</i>' }))
const shape = { width: 1, height: 1.6, corner: 0.08 }

function frame(props: { onclick?: () => void; selectable?: boolean; tooltip?: boolean }): string {
    return render(CardFrame, { props: { label: 'K♠', shape, children, ...props } }).body
}

describe('CardFrame', () => {
    it('is a named picture when there is nothing to choose', () => {
        const body = frame({})
        expect(body).toMatch(/<div[^>]*role="img"/)
        expect(body).toContain('aria-label="K♠"')
        expect(body).toContain('title="K♠"')
        expect(body).toContain('<i>art</i>')
    })

    it('is a button in a hand, reachable even when it cannot be chosen', () => {
        const body = frame({ onclick: () => {} })
        expect(body).toMatch(/<button[^>]*aria-disabled="true"/)
        expect(body).not.toMatch(/ disabled/)
        expect(frame({ onclick: () => {}, selectable: true })).toContain('aria-disabled="false"')
    })

    it('can go without a tooltip, as a card back does', () => {
        expect(frame({ tooltip: false })).not.toContain('title=')
    })
})
