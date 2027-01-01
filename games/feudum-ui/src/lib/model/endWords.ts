import { sum, type WritId } from '@tabletop/feudum'
import { paidPoints, signedPoints } from './dawnScores.js'
import { planEndRun, type EndRecord, type EndStage } from './endRun.svelte.js'
import { EndColumns, tieWords } from './endTable.js'
import type { GameEndTie } from './gameEnd.js'
import { writName } from './writLabels.js'

const charterName = (writId: WritId) => writName(writId).split(':')[0]

const columnName = (stage: EndStage) => EndColumns.find(({ id }) => id === stage)?.name

/** R-6.2, R-6.3 */
export function endWords(
    record: EndRecord,
    tie: GameEndTie | undefined,
    nameOf: (playerId: string) => string
): readonly string[] {
    const stages = planEndRun(record, 0).stops.flatMap(({ stage, sums }) => {
        if (stage === 'tie') {
            return tie ? `${tieWords(tie)}.` : []
        }
        // R-4.4.3 One that pays nothing is told as well.
        if (stage === 'charters') {
            const turned = record.sheet.flatMap(({ playerId, charters }) =>
                charters.length === 0
                    ? []
                    : `${nameOf(playerId)} ${paidPoints(sum(charters.map(({ vp }) => vp)))} (${charters
                          .map(({ writId, vp }) => `${charterName(writId)} ${paidPoints(vp)}`)
                          .join(', ')})`
            )
            return `${columnName(stage)}: ${turned.join('; ')}.`
        }
        const paid = sums.map(({ playerId, vp }) => `${nameOf(playerId)} ${signedPoints(vp)}`)
        return `${columnName(stage)}: ${paid.join(', ')}.`
    })
    const { winners } = record
    const won = winners.length > 1 ? 'Winners' : 'Winner'
    return [...stages, `${won}: ${winners.map(nameOf).join(', ')}.`]
}
