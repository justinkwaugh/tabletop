export function scoreShade(fill: string): string {
    return `color-mix(in srgb, ${fill} 30%, var(--feudum-score-shade))`
}
