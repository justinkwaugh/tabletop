<script lang="ts">
    import WineBarrel from '$lib/components/pieces/WineBarrel.svelte'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import type { SulfurSplit } from '$lib/model/sulfurSplit.js'
    import { SackPath } from '$lib/utils/pieceShapes.js'

    /** R-4.10.2 */
    let {
        splits,
        paint,
        phone,
        press
    }: {
        splits: readonly SulfurSplit[]
        paint: SeatPaint
        phone: boolean
        press: (split: SulfurSplit) => void
    } = $props()

    let size = $derived(phone ? 26 : 30)
</script>

<div
    class="asks"
    class:phone
    role="group"
    aria-label="Choose where your sulfur goes"
    data-sulfur-splits
>
    <p class="heading" aria-hidden="true">Choose where your sulfur goes</p>
    <div class="splits">
        {#each splits as split (split.toBarrel)}
            <button
                type="button"
                class="split"
                aria-label={split.label}
                title={split.label}
                data-sulfur-to-barrel={split.toBarrel}
                onclick={() => press(split)}
            >
                {#if split.toSupply > 0}
                    <span class="part">
                        <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
                            <path
                                d={SackPath}
                                fill="var(--feudum-wood-piece)"
                                stroke="var(--feudum-wood-dark)"
                                stroke-width="1.2"
                            ></path>
                        </svg>
                        <b aria-hidden="true">{split.toSupply}</b>
                    </span>
                {/if}
                {#if split.toBarrel > 0}
                    <span class="part">
                        <WineBarrel {paint} {size} />
                        <b aria-hidden="true">{split.toBarrel}</b>
                    </span>
                {/if}
            </button>
        {/each}
    </div>
</div>

<style>
    .asks {
        display: grid;
        gap: 5px;
        justify-items: center;
    }

    .heading {
        color: var(--feudum-accent-light);
        font-size: 15px;
        line-height: 1.2;
        white-space: nowrap;
    }

    .splits {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 5px;
    }

    .phone .splits {
        max-width: 250px;
    }

    .split {
        display: flex;
        min-width: 64px;
        height: 46px;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding-inline: 8px;
        border-radius: 8px;
        background: color-mix(in srgb, var(--feudum-parchment) 12%, transparent);
        cursor: pointer;
    }

    .split:hover {
        background: color-mix(in srgb, var(--feudum-parchment) 28%, transparent);
    }

    .split:focus-visible {
        outline: 2px solid var(--feudum-text);
        outline-offset: 2px;
    }

    .part {
        display: flex;
        align-items: center;
        gap: 2px;
    }

    .part b {
        color: var(--feudum-accent-light);
        font: 800 18px / 1 var(--feudum-font-number);
        font-variant-numeric: tabular-nums;
    }
</style>
