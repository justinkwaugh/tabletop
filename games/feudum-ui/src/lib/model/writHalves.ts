import { Mandates, type GuildId, type MandateAlternativeId, type WritId } from '@tabletop/feudum'

/** In card units: left, top, width, height. */
export type CardBox = readonly [number, number, number, number]

/**
 * R-7 As the supplied faces draw them. The weapons (1 and 3) are played only in their holder's
 * attack, so they have none here (R-4.4-H1).
 */
const PrintedParts: Readonly<Record<string, readonly CardBox[]>> = {
    'writ.mandate.2': [
        [0.2, 0.16, 0.22, 0.42],
        [0.53, 0.16, 0.24, 0.42]
    ],
    'writ.mandate.4': [
        [0.18, 0.18, 0.24, 0.42],
        [0.55, 0.18, 0.22, 0.42]
    ],
    'writ.mandate.5': [
        [0.3, 0.12, 0.19, 0.44],
        [0.495, 0.12, 0.19, 0.44]
    ],
    'writ.mandate.6': [
        [0.12, 0.18, 0.22, 0.42],
        [0.37, 0.18, 0.2, 0.42],
        [0.6, 0.18, 0.28, 0.42]
    ],
    'writ.mandate.7': [
        [0.32, 0.12, 0.17, 0.42],
        [0.51, 0.12, 0.17, 0.42]
    ],
    'writ.mandate.8': [
        [0.14, 0.26, 0.22, 0.36],
        [0.4, 0.26, 0.2, 0.36],
        [0.62, 0.26, 0.24, 0.36]
    ]
}

export function printedPart(
    writId: WritId,
    choice: { readonly alternative?: MandateAlternativeId; readonly rewardGuild?: GuildId }
): CardBox | undefined {
    const mandate = Mandates.find(({ id }) => id === writId)
    const parts = PrintedParts[writId]
    if (!mandate || !parts) {
        return undefined
    }
    const index =
        mandate.kind === 'turn-in'
            ? mandate.alternatives.findIndex(({ id }) => id === choice.alternative)
            : mandate.guildRewards.findIndex(({ guild }) => guild === choice.rewardGuild)
    return parts[index]
}

export function sideOf([left, , width]: CardBox): 'left' | 'right' {
    return left + width / 2 < 0.5 ? 'left' : 'right'
}
