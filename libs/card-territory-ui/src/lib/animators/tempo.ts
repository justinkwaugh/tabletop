// How fast the table animates: every duration is written at the original speed and scaled by
// TEMPO, so the whole table speeds up or slows down together.
export const TEMPO = 0.85

// A duration in milliseconds at the table's tempo, for Svelte transitions.
export function ms(milliseconds: number): number {
    return Math.round(milliseconds * TEMPO)
}
