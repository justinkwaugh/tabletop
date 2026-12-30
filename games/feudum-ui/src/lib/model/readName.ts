import { spaced } from '@tabletop/feudum'
import { actionCardName } from '$lib/utils/cardShape.js'
import { RulesNotes } from './rulesText.js'
import type { EnlargedFace } from './tableLayers.svelte.js'

/** docs/hidden-information.md: a back is named by its kind alone. */
export function readNameOf(face: EnlargedFace): string {
    switch (face.kind) {
        case 'card':
            return face.faceShown && face.card
                ? actionCardName(face.paint.owner, face.card)
                : 'The card'
        case 'writ':
            return (face.faceShown && face.writId && RulesNotes[face.writId]?.title) || 'The writ'
        case 'tile':
            return face.faceShown && face.landscape
                ? `The ${spaced(face.landscape)} tile`
                : 'The tile'
        case 'bead':
            return face.faceShown ? 'The bead' : 'The seal'
        case 'space':
            return face.place
        case 'stack':
            return `The ${face.region} stack: ${face.epochs
                .map(({ epoch, count }) => `${count} of epoch ${epoch}`)
                .join(', ')}`
    }
}
