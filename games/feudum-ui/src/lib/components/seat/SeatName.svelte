<script lang="ts">
    import { CrownPath } from '$lib/utils/pieceShapes.js'
    import type { SeatRibbon } from '$lib/model/seatPanel.js'

    let { ribbon, scale = 1 }: { ribbon: SeatRibbon; scale?: number } = $props()
</script>

<span class="numeral" data-turn-numeral={ribbon.turnNumeral}>{ribbon.turnNumeral}</span>
<span class="name min-w-0 truncate">{ribbon.name}</span>
{#if ribbon.startPlayer}
    <svg
        class="shrink-0"
        width={16 * scale}
        height={16 * scale}
        viewBox="0 0 24 24"
        role="img"
        aria-label="start player"
        data-start-player-crown
    >
        <title>start player</title>
        <path d={CrownPath} fill="currentColor"></path>
    </svg>
{/if}

<style>
    .name {
        font-family: var(--feudum-font-title);
        font-size: 1.2em;
    }

    .numeral {
        flex-shrink: 0;
        min-width: 1.4em;
        border-radius: 0.7em;
        border: 1px solid currentColor;
        text-align: center;
        font-size: 0.85em;
        font-weight: 700;
    }
</style>
