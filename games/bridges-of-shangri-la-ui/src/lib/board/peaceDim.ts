import { STUDENT_RISE, TOKEN_HEIGHT, TOKEN_RADIUS, tokenFoot } from './geometry.js'
import type { BoardScholars } from './pieces.js'

function outline({ village, discipline, student }: BoardScholars): string {
    const foot = tokenFoot(village, discipline, 'master')
    const top = foot.y - TOKEN_HEIGHT - (student ? STUDENT_RISE : 0)
    const arc = `A${TOKEN_RADIUS} ${TOKEN_RADIUS} 0 0 1`
    const left = foot.x - TOKEN_RADIUS
    const right = foot.x + TOKEN_RADIUS
    return `M${left} ${top}${arc} ${right} ${top}V${foot.y}${arc} ${left} ${foot.y}z`
}

// One outline round a village's tokens, so a tint laid over it is even where they overlap.
export function scholarsOutline(scholars: readonly BoardScholars[], village: number): string {
    return scholars
        .filter((piece) => piece.village === village)
        .map(outline)
        .join('')
}
