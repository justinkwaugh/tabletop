import type { ExtraCard } from '@tabletop/card-territory-ui'
import { DOPPELGANGER, PORTAL } from '@tabletop/zarcana'
import doppelgangerUrl from '$lib/images/doppelganger.webp'
import portalUrl from '$lib/images/portal.webp'

// The two cards Zarcana adds to the tarot, whose art is made up from the deck's own: the
// Portal's arch of the Magician's roses under the Fool's sun, the Eight of Cups' traveller going
// through it, and the Doppelganger's Page of Cups over his own dark reflection.
const EXTRA_CARDS: Partial<Record<number, ExtraCard & { artUrl: string }>> = {
    [PORTAL]: {
        artUrl: portalUrl,
        mark: '0',
        printed: { ground: '#f4e865', box: [182, 30, 207, 54] },
        // A stone archway, the moon showing through it.
        emblem: [
            { d: 'M12 88 V48 A38 38 0 0 1 88 48 V88 H68 V48 A18 18 0 0 0 32 48 V88 Z' },
            {
                d: 'M45.5 31 L41 10.8 M54.5 31 L59 10.8 M35.5 37.5 L20.5 23.5 M64.5 37.5 L79.5 23.5 M11 49 H33 M67 49 H89 M11 68 H33 M67 68 H89',
                stroke: 3,
                cut: true
            },
            { d: 'M8 86 H36 V94 H8 Z M64 86 H92 V94 H64 Z' },
            { d: 'M52.5 46 A11.5 11.5 0 1 0 59.5 65.5 A10.5 10.5 0 0 1 52.5 46 Z' }
        ],
        square: { across: 0.5, focus: 0.47 },
        dodge: {
            art: [
                [0.527, 0.59, 0.15, 3],
                [0.398, 0.369, 0.1, 3]
            ],
            minimal: [[50, 40, 30, 3]]
        }
    },
    [DOPPELGANGER]: {
        artUrl: doppelgangerUrl,
        mark: '?',
        printed: { ground: '#dad2d1', box: [192, 22, 209, 53] },
        // A figure over the water, cut off along its ripples, and only its outline under it.
        emblem: [
            { d: 'M39.5 13 A10.5 10.5 0 1 0 60.5 13 A10.5 10.5 0 1 0 39.5 13 Z' },
            {
                d: 'M24 44 Q30.5 49 37 44 T50 44 T63 44 T76 44 C76 32 68 26.5 50 26.5 C32 26.5 24 32 24 44 Z'
            },
            { d: 'M11 50 Q17.5 45 24 50 T37 50 T50 50 T63 50 T76 50 T89 50', stroke: 4 },
            {
                d: 'M25.8 57.8 C26.6 67.5 34 71.7 50 71.7 C66 71.7 73.4 67.5 74.2 57.8',
                stroke: 3.6
            },
            { d: 'M41.3 87 A8.7 8.7 0 1 0 58.7 87 A8.7 8.7 0 1 0 41.3 87 Z', stroke: 3.6 }
        ],
        square: { across: 0.5, focus: 0.415 },
        dodge: {
            art: [
                [0.55, 0.22, 0.17, 3],
                [0.19, 0.3, 0.14, 2]
            ],
            minimal: [
                [50, 24, 22, 3],
                [50, 80, 17, 2]
            ]
        }
    }
}

export function extraCard(cardId: number): ExtraCard | undefined {
    return EXTRA_CARDS[cardId]
}

export function extraArtUrl(cardId: number): string | undefined {
    return EXTRA_CARDS[cardId]?.artUrl
}
