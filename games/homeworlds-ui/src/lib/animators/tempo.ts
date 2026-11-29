// How fast Homeworlds animates: every duration is written at the original speed and scaled by
// TEMPO, so the whole table speeds up or slows down together. At 0.815 a ship's flight between two
// neighbouring systems (Megrez to Dubhe in the Middle game scenario) takes 0.4 s.
export const TEMPO = 0.815

// A duration in milliseconds at the table's tempo, for Svelte transitions.
export function ms(milliseconds: number): number {
    return Math.round(milliseconds * TEMPO)
}
