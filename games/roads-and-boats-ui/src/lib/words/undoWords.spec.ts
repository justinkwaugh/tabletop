import { describe, expect, it } from 'vitest'
import { TransporterKind } from '@tabletop/roads-and-boats'
import { takeBackWords } from './undoWords.js'

const [donkey, otherDonkey, raft, wagon, otherWagon] = [
    TransporterKind.Donkey,
    TransporterKind.Donkey,
    TransporterKind.Raft,
    TransporterKind.Wagon,
    TransporterKind.Wagon
].map((kind) => ({ kind }))
const fleet = [donkey, otherDonkey, raft, wagon, otherWagon]

describe('what the button to take back a transporter’s moves says', () => {
    it.each([
        ['nothing else goes back', [], ['Undo its moves']],
        ['the only one of its kind does', [raft], ['Undo the donkey', 'and the raft']],
        ['one of two does', [wagon], ['Undo the donkey', 'and a wagon']],
        ['one of the same kind does', [otherDonkey], ['Undo the donkey', 'and another donkey']],
        ['several do', [raft, wagon], ['Undo the donkey', 'and 2 others']]
    ])('when %s', (_, along, words) => {
        expect(takeBackWords(donkey, along, fleet)).toEqual(words)
    })
})
