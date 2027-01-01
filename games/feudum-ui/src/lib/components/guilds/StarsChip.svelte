<script lang="ts">
    import type { HTMLAttributes } from 'svelte/elements'
    import type { ReadSeat } from '$lib/model/guildRead.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import SeatStars from './SeatStars.svelte'

    /** R-4.5.1 */
    let {
        seats,
        paintOf,
        drop,
        shift = 0,
        width = $bindable(0),
        ...rest
    }: {
        seats: readonly ReadSeat[]
        paintOf: (playerId: string) => SeatPaint
        drop: number
        shift?: number
        width?: number
    } & Omit<HTMLAttributes<HTMLSpanElement>, 'class' | 'style'> = $props()
</script>

{#if seats.length > 0}
    <span
        {...rest}
        class="chip"
        bind:offsetWidth={width}
        style:margin-top="{drop}px"
        style:margin-left="{shift}px"
    >
        {#each seats as seat (seat.playerId)}
            <span
                class="seat"
                class:faded={seat.faded}
                role="img"
                aria-label={seat.label}
                title={seat.label}
                data-read-seat={seat.playerId}
                data-faded={seat.faded ? '' : undefined}
            >
                <SeatStars paint={paintOf(seat.playerId)} stars={seat.stars} faded={seat.faded} />
            </span>
        {/each}
    </span>
{/if}

<style>
    .chip {
        position: absolute;
        top: 100%;
        left: 50%;
        display: flex;
        gap: 8px;
        align-items: center;
        padding: 2px 10px;
        transform: translateX(-50%);
        border: 1px solid var(--feudum-frame);
        border-radius: 999px;
        background: var(--feudum-surface-raised);
        color: var(--feudum-text);
        font-size: 13px;
        font-weight: 700;
        white-space: nowrap;
    }

    .seat {
        display: inline-flex;
        gap: 3px;
        align-items: center;
    }

    .faded {
        color: color-mix(in srgb, var(--feudum-text) 45%, var(--feudum-surface-raised));
    }
</style>
