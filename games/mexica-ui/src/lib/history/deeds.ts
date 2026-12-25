import type { Level } from '@tabletop/mexica'
import type { Step } from './historyEntries.js'

export type PieceKind = Level | 'single' | 'double' | 'bridge' | 'token'

// What a turn did, as its history row shows it: a word, then the pieces it was done with, each
// kind once with how many.
export type Deed =
    | { kind: 'pieces'; verb: string; pieces: { piece: PieceKind; count: number }[] }
    | { kind: 'move'; verb: string; cost: number }
    | {
          kind: 'found'
          verb: string
          tokenId: number
          points: number
          visitors: { playerId: string; points: number }[]
      }

// Steps in order, the ones after one another under the same word together: a bridge and two
// temples are "Built" once.
export function deedsOf(steps: readonly Step[]): Deed[] {
    const deeds: Deed[] = []
    const add = (verb: string, piece: PieceKind) => {
        const last = deeds.at(-1)
        if (last?.kind !== 'pieces' || last.verb !== verb) {
            deeds.push({ kind: 'pieces', verb, pieces: [{ piece, count: 1 }] })
            return
        }
        const same = last.pieces.find((shown) => shown.piece === piece)
        if (same === undefined) last.pieces.push({ piece, count: 1 })
        else same.count += 1
    }
    for (const step of steps) {
        switch (step.kind) {
            case 'canal':
                add('Dug', step.cells.length === 1 ? 'single' : 'double')
                break
            case 'bridge':
                add('Built', 'bridge')
                break
            case 'temple':
                add('Built', step.level)
                break
            case 'moveBridge':
                add('Moved', 'bridge')
                break
            case 'token':
                add('Took', 'token')
                break
            case 'move':
                deeds.push({
                    kind: 'move',
                    verb: step.teleport ? 'Teleported' : 'Moved',
                    cost: step.cost
                })
                break
            case 'found':
                deeds.push({
                    kind: 'found',
                    verb: 'Founded',
                    tokenId: step.tokenId,
                    points: step.points,
                    visitors: step.visitors
                })
                break
        }
    }
    return deeds
}
