export function nameOf(playerId: string): string {
    return `Name of ${playerId}`
}

export const paintOf = (playerId: string) => ({
    fill: `seat-${playerId}`,
    ink: 'var(--feudum-text)',
    edge: 'var(--feudum-map-ink)',
    owner: `${playerId}'s`
})

export const anasPaintOf = (playerId: string) => ({ ...paintOf(playerId), owner: "Ana's" })

export const colourPaintOf = (colour: string) => ({
    fill: `colour-${colour}`,
    ink: 'var(--feudum-text)',
    edge: 'var(--feudum-map-ink)',
    owner: colour
})
