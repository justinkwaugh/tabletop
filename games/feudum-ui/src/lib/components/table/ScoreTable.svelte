<script lang="ts" generics="Column extends string">
    import ScoreDisc from '$lib/components/pieces/ScoreDisc.svelte'
    import WineBarrel from '$lib/components/pieces/WineBarrel.svelte'
    import type { SeatNames } from '$lib/model/actionPanel.js'
    import {
        rowsIn,
        ScoreTableBorder,
        type ScoreCell,
        type ScoreColumnView,
        type ScoreTableRow,
        type ScoreTableSize
    } from '$lib/model/scoreTable.js'
    import type { Snippet } from 'svelte'

    let {
        kind,
        of = '',
        label,
        columns,
        rows,
        seats,
        size,
        room,
        barrels,
        barrelsNow = false,
        barrelsPress = false,
        press,
        mark: markOf
    }: {
        kind: 'dawn' | 'end'
        of?: string | number
        label: string
        columns: readonly ScoreColumnView<Column>[]
        rows: readonly ScoreTableRow<Column>[]
        seats: SeatNames
        size: ScoreTableSize
        room: number
        /** R-6.3 */
        barrels?: string
        barrelsNow?: boolean
        barrelsPress?: boolean
        press?: (column: Column | 'tie') => void
        mark: Snippet<[Column, number]>
    } = $props()

    let heights = $derived(rowsIn(size, { height: room, rows: rows.length }))
    let mark = $derived(Math.min(size.mark, heights.head - 1))
</script>

{#snippet named(column: Column | 'tie', name: string, now: boolean, pressable: boolean)}
    {#if press && pressable}
        <button
            type="button"
            class="press"
            aria-pressed={now}
            onclick={() => press(column)}
            {...{ [`data-${kind}-press`]: column }}
        >
            <span class="sr-only">{name}</span>
        </button>
    {:else}
        <span class="sr-only">{name}</span>
    {/if}
{/snippet}

{#snippet figure({ shown, said }: ScoreCell)}
    <span
        class="shown"
        aria-hidden={said === undefined ? undefined : 'true'}
        {...{ [`data-${kind}-shown`]: '' }}>{shown}</span
    >{#if said !== undefined}<span class="sr-only">{said}</span>{/if}
{/snippet}

<table
    class="score-table"
    aria-label={label}
    style:--row="{heights.row}px"
    style:--head="{heights.head}px"
    style:--rows={rows.length}
    style:--column="{size.column}px"
    style:--total="{size.total}px"
    style:--tail="{size.tail ?? 0}px"
    style:--place="{size.place?.width ?? 0}px"
    style:--type="{size.type}px"
    style:--total-type="{size.totalType ?? size.type}px"
    style:--dot="{Math.min(size.dot, heights.row - 4)}px"
    style:--mark-gap="{size.gaps.mark}px"
    style:--name-gap="{size.gaps.name}px"
    style:--seat-least={size.seat && `${size.seat.least}px`}
    style:--seat-most={size.seat && `${size.seat.most}px`}
    style:--name={size.seat && 'none'}
    style:margin="{size.margin}px auto"
    style:align-self={size.atHead ? 'flex-start' : undefined}
    style:padding="{size.block}px {size.inline}px"
    style:border-width="{ScoreTableBorder}px"
    {...{ [`data-${kind}-table`]: of }}
>
    <thead>
        <tr>
            <td></td>
            {#each columns as { id, name, now = false, pressable = false } (id)}
                <th scope="col" class="points" class:now>
                    {@render markOf(id, mark)}{@render named(id, name, now, pressable)}
                </th>
            {/each}
            <th scope="col" class="total"><span class="sr-only">Total</span></th>
            {#if barrels}
                <th scope="col" class="tail" class:now={barrelsNow}>
                    {@render named('tie', barrels, barrelsNow, barrelsPress)}
                </th>
            {/if}
        </tr>
    </thead>
    <tbody>
        {#each rows as { playerId, cells, total, level, standing, barrel, fullest, own } (playerId)}
            {@const paint = seats.paintOf(playerId)}
            <tr
                class:won={standing?.won}
                class:own
                {...{
                    [`data-${kind}-row`]: seats.nameOf(playerId),
                    [`data-${kind}-seat`]: playerId
                }}
            >
                <th scope="row" class="seat">
                    <span class="named">
                        {#if standing}
                            <span class="place" {...{ [`data-${kind}-place`]: '' }}>
                                {#if standing.won}
                                    <ScoreDisc {paint} laurelled size={size.place?.laurel ?? 0} />
                                    <span class="sr-only">Winner</span>
                                {:else}
                                    <span class="sr-only">{'Place '}</span>{standing.place}
                                {/if}
                            </span>
                        {/if}
                        {#if !standing?.won}
                            <i style:background-color={paint.fill}></i>
                        {/if}
                        <span class="name">{seats.nameOf(playerId)}</span>
                    </span>
                </th>
                {#each columns as { id, now } (id)}
                    {@const cell = cells[id]}
                    <td
                        class="points"
                        class:now
                        class:lost={cell.look === 'lost'}
                        class:none={cell.look === 'none'}
                        {...{ [`data-${kind}-${id}`]: '' }}
                    >
                        {@render figure(cell)}
                    </td>
                {/each}
                <td class="total" class:level {...{ [`data-${kind}-total`]: '' }}>
                    {@render figure(total)}
                </td>
                {#if barrels}
                    <td class="tail" class:now={barrelsNow}>
                        {#if barrel !== undefined}
                            <span class="barrel" class:fullest {...{ [`data-${kind}-barrel`]: '' }}>
                                <WineBarrel {paint} bare size={mark * 0.85} />
                                {@render figure({ shown: `${barrel}` })}
                            </span>
                        {/if}
                    </td>
                {/if}
            </tr>
        {/each}
    </tbody>
</table>

<style>
    .score-table {
        max-width: 100%;
        border: solid var(--feudum-frame);
        border-radius: 12px;
        border-spacing: 0;
        border-collapse: separate;
        background: var(--feudum-surface-raised);
        color: var(--feudum-text);
        font-size: var(--type);
        font-variant-numeric: tabular-nums;
        font-weight: 700;
        line-height: 1;
    }

    tr {
        height: var(--row);
    }

    thead tr {
        height: var(--head);
    }

    th,
    td {
        padding: 0;
        vertical-align: middle;
        text-align: center;
    }

    .points {
        width: var(--column);
        min-width: var(--column);
    }

    .points > :global(svg) {
        display: block;
        margin-inline: auto;
    }

    thead th {
        position: relative;
    }

    .press {
        position: absolute;
        z-index: 1;
        top: 0;
        height: calc(var(--head) + var(--rows) * var(--row));
        border-radius: 6px;
        cursor: pointer;
        inset-inline: 0;
    }

    .press:focus-visible {
        outline: 2px solid var(--feudum-text);
        outline-offset: -2px;
    }

    .now {
        background: color-mix(in srgb, var(--feudum-accent) 24%, transparent);
    }

    .lost {
        color: var(--feudum-danger);
    }

    .none .shown {
        opacity: 0.5;
    }

    .none.now {
        background: color-mix(in srgb, var(--feudum-accent) 12%, transparent);
    }

    .total {
        width: var(--total);
        min-width: var(--total);
        color: var(--feudum-accent-light);
        font-size: var(--total-type);
        font-weight: 800;
    }

    /* R-6.3 Inside its row, so two rows' rings never meet. */
    .level .shown {
        display: block;
        margin-inline: 2px;
        border-radius: 7px;
        box-shadow: inset 0 0 0 clamp(1px, calc(var(--row) / 15), 1.5px) var(--feudum-laurel);
        line-height: min(1.35em, calc(var(--row) - 1px));
    }

    .tail {
        width: var(--tail);
        min-width: var(--tail);
        color: var(--feudum-text-muted);
    }

    .barrel {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 2px;
    }

    .fullest {
        color: var(--feudum-accent-light);
    }

    .seat {
        padding-right: var(--name-gap);
        font-weight: 600;
        text-align: start;
    }

    .named {
        display: flex;
        min-width: var(--seat-least, 0);
        max-width: var(--seat-most, none);
        align-items: center;
        gap: var(--mark-gap);
    }

    .place {
        display: grid;
        width: var(--place);
        height: 0;
        flex: none;
        color: var(--feudum-text-muted);
        place-content: center;
        place-items: center;
    }

    .name {
        overflow: hidden;
        max-width: var(--name, 12em);
        text-overflow: ellipsis;
        white-space: nowrap;
        line-height: 1.2;
    }

    i {
        flex: none;
        width: var(--dot);
        height: var(--dot);
        border: 1.5px solid color-mix(in srgb, var(--feudum-text) 70%, transparent);
        border-radius: 50%;
    }

    /* A row has no corners of its own to round, so its ends' cells are tinted and lined for it. */
    .won > * {
        background: color-mix(in srgb, var(--feudum-laurel) 20%, transparent);
    }

    .own > * {
        --line: color-mix(in srgb, var(--feudum-text) 45%, var(--feudum-surface-raised));

        box-shadow:
            inset 0 1.5px var(--line),
            inset 0 -1.5px var(--line);
    }

    .own > :first-child {
        box-shadow:
            inset 0 1.5px var(--line),
            inset 0 -1.5px var(--line),
            inset 1.5px 0 var(--line);
    }

    .own > :last-child {
        box-shadow:
            inset 0 1.5px var(--line),
            inset 0 -1.5px var(--line),
            inset -1.5px 0 var(--line);
    }

    :is(.won, .own) > :first-child {
        border-radius: 6px 0 0 6px;
    }

    :is(.won, .own) > :last-child {
        border-radius: 0 6px 6px 0;
    }
</style>
