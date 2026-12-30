<script lang="ts">
    import type { SeatNote } from './seatNotes.js'

    // Gold while the table waits for a player, a check once they are done.
    let { note, size = 15 }: { note: SeatNote; size?: number } = $props()
</script>

<svg viewBox="0 0 16 16" width={size} height={size} class={note.state} aria-hidden="true">
    {#if note.state === 'busy'}<circle cx="8" cy="8" r="6"></circle>
    {:else}<path d="M2.5 8.6 6.4 12.4 13.6 3.8"></path>{/if}
</svg>

<style>
    svg {
        flex: none;
    }

    circle {
        fill: var(--hc-gold);
        stroke: var(--hc-ink);
        stroke-width: 2.4;
    }

    path {
        fill: none;
        stroke: currentColor;
        stroke-width: 3;
    }
</style>
