// @vitest-environment node
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
import OutsideDecline from './table/OutsideDecline.svelte'

const drawn = (hold?: PhoneHold) =>
    render(OutsideDecline, {
        props: { decline: { label: 'Take none', press: () => undefined }, hold }
    }).body

describe('a red cross outside its popup (contract: Pick conventions)', () => {
    it('is the cross beside a chip, a button named for what it turns down', () => {
        const body = drawn()
        expect(body).toMatch(/<button[^>]*aria-label="Take none"[^>]*data-popup-decline/)
        expect(body).toContain('var(--feudum-decline)')
    })

    it('stands right of the popup on a desk, 26 px, and over it on an upright phone, 39 px', () => {
        const sizeOf = (body: string) =>
            Math.round(Number(body.match(/<svg[^>]* width="([\d.]+)"/)?.[1]))
        expect(sizeOf(drawn())).toBe(26)
        expect(sizeOf(drawn('upright'))).toBe(39)
        expect(drawn()).not.toMatch(/class="outside[^"]* over/)
        expect(drawn('sideways')).not.toMatch(/class="outside[^"]* over/)
        expect(drawn('upright')).toMatch(/class="outside[^"]* over/)
    })
})
