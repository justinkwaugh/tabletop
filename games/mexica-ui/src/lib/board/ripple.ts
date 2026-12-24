// A ripple drawn as whole waves from `from` to `to` along the line `y`, each as near `wave` long
// as fits, so it ends as far inside the bank as it starts at any length of canal.
export function ripplePath(from: number, to: number, y = 0, wave = 8, height = 2): string {
    const count = Math.max(1, Math.round((to - from) / wave))
    const half = (to - from) / count / 2
    const waves = Array.from(
        { length: count },
        () => `q${half / 2} ${-height} ${half} 0 t${half} 0`
    )
    return `M${from} ${y} ${waves.join(' ')}`
}
