<script lang="ts">
    import DawnMark from '$lib/components/pieces/DawnMark.svelte'
    import type { SeatNames } from '$lib/model/actionPanel.js'
    import { ScoreColumns, signedPoints, type ScoreColumn } from '$lib/model/dawnScores.js'
    import type { DawnTableView } from '$lib/model/dawnTally.svelte.js'
    import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
    import type { ScoreCell, ScoreTableSize } from '$lib/model/scoreTable.js'
    import { EpochNames } from '$lib/model/tileName.js'
    import ScoreTable from './ScoreTable.svelte'

    /** R-4.12 */
    let {
        view,
        seats,
        hold,
        room
    }: {
        view: DawnTableView
        seats: SeatNames
        hold?: PhoneHold
        room: number
    } = $props()

    const Sizes: Readonly<Record<PhoneHold | 'desk', ScoreTableSize>> = {
        desk: {
            row: 24,
            column: 62,
            total: 54,
            type: 16,
            mark: 24,
            dot: 13,
            block: 6,
            inline: 12,
            margin: 4,
            gaps: { mark: 6, name: 12 }
        },
        upright: {
            row: 23,
            column: 46,
            total: 40,
            type: 14,
            mark: 18,
            dot: 13,
            block: 4,
            inline: 8,
            margin: 4,
            gaps: { mark: 6, name: 12 }
        },
        sideways: {
            row: 15,
            column: 50,
            total: 36,
            type: 12,
            mark: 14,
            dot: 13,
            block: 2,
            inline: 8,
            margin: 2,
            gaps: { mark: 6, name: 12 }
        }
    }

    const Names: Readonly<Record<ScoreColumn, string>> = {
        ranks: 'Ranks',
        landscapes: 'Landscapes',
        regions: 'Regions',
        disloyalty: 'Disloyalty'
    }

    function cellOf(vp: number | undefined): ScoreCell {
        if (vp === undefined) {
            return { shown: '' }
        }
        if (vp === 0) {
            return { shown: '–', look: 'none' }
        }
        return { shown: signedPoints(vp), ...(vp < 0 ? { look: 'lost' } : {}) }
    }

    let columns = $derived(
        ScoreColumns.map((id) => ({ id, name: Names[id], now: view.now === id }))
    )
    let rows = $derived(
        view.rows.map(({ playerId, points, total }) => {
            const [ranks, landscapes, regions, disloyalty] = points
            return {
                playerId,
                cells: {
                    ranks: cellOf(ranks),
                    landscapes: cellOf(landscapes),
                    regions: cellOf(regions),
                    disloyalty: cellOf(disloyalty)
                },
                total: { shown: total < 0 ? signedPoints(total) : `${total}` }
            }
        })
    )
</script>

{#snippet markOf(column: ScoreColumn, mark: number)}
    <DawnMark of={column} size={mark} />
{/snippet}

<ScoreTable
    kind="dawn"
    of={view.epoch}
    label="Dawn {EpochNames[view.epoch]}"
    {columns}
    {rows}
    {seats}
    size={Sizes[hold ?? 'desk']}
    {room}
    mark={markOf}
/>
