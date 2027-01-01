<script lang="ts">
    import BrokenSword from '$lib/components/pieces/BrokenSword.svelte'
    import CrossedSwords from '$lib/components/pieces/CrossedSwords.svelte'
    import { ShieldPath } from '$lib/utils/pieceShapes.js'

    /** R-4.8.2 */
    let {
        attack,
        defence,
        won,
        size
    }: { attack: number; defence: number; won: boolean; size: number } = $props()

    let mark = $derived(size * 0.95)
</script>

<span class="totals" style:--s="{size}px" data-fight-won={won}>
    <svg width={mark} height={mark} viewBox="0 0 24 24" aria-hidden="true">
        {#if won}<CrossedSwords />{:else}<BrokenSword />{/if}
    </svg>
    <b class:wins={won}>{attack}</b>
    <span class="wall"></span>
    <b class:wins={!won}>{defence}</b>
    <svg width={size * 0.85} height={size * 0.85} viewBox="0 0 24 24" aria-hidden="true">
        <path
            d={ShieldPath}
            class="shield"
            stroke="var(--feudum-ink)"
            stroke-width="1.4"
            stroke-linejoin="round"
        ></path>
    </svg>
</span>

<style>
    .totals {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        border-radius: 6px;
        padding: 2px 6px;
        background: var(--feudum-tally);
    }

    b {
        color: color-mix(in srgb, var(--feudum-text) 75%, var(--feudum-tally));
        font: 800 calc(var(--s) * 0.54) / 1 var(--feudum-font-number);
    }

    b.wins {
        color: var(--feudum-accent-light);
        font-size: calc(var(--s) * 0.72);
    }

    .shield {
        fill: color-mix(in srgb, var(--feudum-parchment) 74%, var(--feudum-ink));
    }

    .wall {
        width: 1px;
        height: calc(var(--s) * 0.7);
        background: var(--feudum-frame);
    }
</style>
