import { expect, it } from 'vitest'
import { getSpansForText, textSplit } from './chatText.js'

it('keeps the blank lines within a message', () => {
    expect(textSplit('\none\n\ntwo\n')).toEqual(['one', ' ', 'two'])
})
it('sets a line’s emoji apart from its text', () => {
    expect(getSpansForText('go 🚂 now')).toEqual([
        ['go ', false],
        ['🚂', true],
        [' now', false]
    ])
    expect(getSpansForText('plain')).toEqual([['plain', false]])
})
