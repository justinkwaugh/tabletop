<script lang="ts">
    import LocationDisc from '$lib/components/pieces/LocationDisc.svelte'
    import SealFace from '$lib/components/pieces/SealFace.svelte'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'
    import SunMark from '$lib/components/pieces/SunMark.svelte'
    import VesselToken from '$lib/components/pieces/VesselToken.svelte'
    import type { SeatNames } from '$lib/model/actionPanel.js'
    import {
        EndColumns,
        endTableSize,
        type EndColumn,
        type EndTableView,
        type PressedColumn
    } from '$lib/model/endTable.js'
    import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
    import ScoreTable from './ScoreTable.svelte'

    /** R-6.2, R-6.3 */
    let {
        view,
        seats,
        viewer,
        hold,
        room,
        width,
        pressable,
        press
    }: {
        view: EndTableView
        seats: SeatNames
        viewer?: string
        hold?: PhoneHold
        room: number
        width: number
        pressable?: ReadonlySet<PressedColumn>
        press?: (column: PressedColumn) => void
    } = $props()

    let size = $derived(
        endTableSize({
            ...(hold ? { hold } : {}),
            width,
            rows: view.rows.length,
            tied: view.tie !== undefined
        })
    )
    let columns = $derived(
        EndColumns.map((column) => ({
            ...column,
            now: column.id === view.now,
            pressable: column.id !== 'before-dawn' && pressable?.has(column.id)
        }))
    )
    const onPress = (column: EndColumn | 'tie') => {
        if (column !== 'before-dawn') {
            press?.(column)
        }
    }
    let rows = $derived(view.rows.map((row) => ({ ...row, own: row.playerId === viewer })))
</script>

{#snippet markOf(column: EndColumn, mark: number)}
    {@const waits = view.toCome.includes(column)}
    <span class="mark" class:waits aria-hidden="true" data-to-come={waits ? '' : undefined}>
        {#if column === 'before-dawn'}
            <SunMark numeral="IV" size={mark * 1.15} />
        {:else if column === 'dawn'}
            <SunMark numeral="V" size={mark * 1.15} />
        {:else if column === 'voyage'}
            <VesselToken vessel="ship" size={mark * 1.1} />
        {:else if column === 'empire'}
            <LocationDisc kind="town" size={mark * 1.2} />
        {:else if column === 'shillings'}
            <ShillingToken value={1} size={mark} />
        {:else}
            <SealFace faceShown={false} size={mark} />
        {/if}
    </span>
{/snippet}

<ScoreTable
    kind="end"
    label="Final scores"
    {columns}
    {rows}
    {seats}
    {size}
    {room}
    {...view.tie
        ? {
              barrels: view.tie,
              barrelsNow: view.now === 'tie',
              barrelsPress: pressable?.has('tie') ?? false
          }
        : {}}
    {...press && pressable && pressable.size > 0 ? { press: onPress } : {}}
    mark={markOf}
/>

<style>
    .mark {
        display: grid;
        position: relative;
        height: 0;
        place-content: center;
        place-items: center;
        line-height: 0;
    }

    .waits::after {
        position: absolute;
        inset: calc(var(--head) / -2) 0;
        background: color-mix(in srgb, var(--feudum-surface-raised) 60%, transparent);
        content: '';
    }
</style>
