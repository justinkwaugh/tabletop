import { TRANSPORTER_NAMES, type Transporter } from '@tabletop/roads-and-boats'
import { aTransporter } from './landWords.js'

type Piece = Pick<Transporter, 'kind'>

export function takeBackWords(
    hand: Piece,
    along: readonly Piece[],
    fleet: readonly Piece[]
): string[] {
    const [one, ...others] = along
    if (one === undefined) return ['Undo its moves']
    const rest = others.length > 0 ? `${along.length} others` : oneOf(one, hand, fleet)
    return [`Undo the ${TRANSPORTER_NAMES[hand.kind]}`, `and ${rest}`]
}

function oneOf({ kind }: Piece, hand: Piece, fleet: readonly Piece[]): string {
    const name = TRANSPORTER_NAMES[kind]
    if (kind === hand.kind) return `another ${name}`
    return fleet.filter((one) => one.kind === kind).length > 1 ? aTransporter(kind) : `the ${name}`
}
