import { expect, it } from 'vitest'
import { render } from 'svelte/server'
import TrainBadge from '../lib/trains/TrainBadge.svelte'

const mark = { label: 'not yet run', description: 'Not yet run: stays until it has run a route' }

it('draws a marked train hollow in its colour, reading out and showing what the mark means', () => {
    const { body } = render(TrainBadge, { props: { name: 'R4', color: '#8a5a2b', mark } })
    expect(body).toMatch(/class="train-badge[^"]*\bmarked\b/)
    expect(body).toContain('--badge-color: #8a5a2b')
    expect(body).not.toContain('background: #8a5a2b')
    expect(body).toContain(`title="${mark.description}"`)
    expect(body).toMatch(/>R4(<!--\[-->)?<span class="sr-only[^"]*">, not yet run<\/span>/)
})

it('fills an unmarked train with its colour', () => {
    const { body } = render(TrainBadge, { props: { name: 'R4', color: '#8a5a2b' } })
    expect(body).not.toMatch(/\bmarked\b/)
    expect(body).toContain('background: #8a5a2b')
})
