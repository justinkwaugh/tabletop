import { assertExists } from '@tabletop/common'

export function historyPhaseBackground(
    phases: readonly string[],
    phaseColors: Readonly<Record<string, string>>
): string {
    const colors = phases
        .map((phase) => {
            const color = phaseColors[phase]
            assertExists(color, `Unknown history phase color: ${phase}`)
            return `color-mix(in srgb, ${color} var(--rail-phase-tint, 55%), var(--rail-surface, #f7f5f0))`
        })
        .filter((color, index, all) => index === 0 || color !== all[index - 1])
    return `linear-gradient(45deg, ${colors
        .map(
            (color, index) =>
                `${color} ${(index * 100) / colors.length}% ${((index + 1) * 100) / colors.length}%`
        )
        .join(', ')})`
}
