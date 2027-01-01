import { describe, expect, it } from 'vitest'
import { lineBreaks } from './lineBreaks.js'

describe('where a prompt may be broken', () => {
    it.each([
        ['choose a minion'],
        ['nothing it can do here'],
        ['choose where to send it'],
        ['grow a pyramid,|or add one'],
        ['Play or activate a card,|or'],
        ['take up to 3|off the discard pile'],
        ['add a small red pyramid;|choose which way it points'],
        ['shrink a pyramid,|or a territory|into a hand card|or a discard'],
        ['lay a card|from hand|on the wasteland,|or'],
        ['replace an enemy pyramid|your minion targets'],
        ['Attack a small|or medium|(strength 2),|or add face cards']
    ])('%s', (marked) => {
        expect(lineBreaks(marked.replaceAll('|', ' '))).toEqual(marked.split('|'))
    })
})
