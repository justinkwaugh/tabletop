<script lang="ts">
    import AnyGood from '$lib/components/pieces/AnyGood.svelte'
    import LocationDisc from '$lib/components/pieces/LocationDisc.svelte'
    import SealFace from '$lib/components/pieces/SealFace.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import type { HarvestArt, PanelChoice } from '$lib/model/cardFlows.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'

    /** R-3.11.1, R-3.11.2 */
    let {
        choice,
        art,
        paint,
        small,
        onPress
    }: {
        choice: PanelChoice
        art: HarvestArt
        paint: SeatPaint
        small: boolean
        onPress: (choice: PanelChoice) => void
    } = $props()

    const Sizes = {
        place: 32,
        box: 26,
        seal: 28,
        arrow: 18,
        count: 18,
        gap: 5.5,
        apart: 15,
        inset: 9
    } as const
    const PhoneShare = 0.84
    const PhoneSpaces = { gap: 3.2, apart: 5.5, inset: 4 } as const
    const spaces = $derived(small ? PhoneSpaces : Sizes)
    const px = (size: number) => (small ? size * PhoneShare : size)
</script>

{#snippet arrow(way: 'in' | 'on')}
    <svg
        viewBox="0 0 16 12"
        width={px(Sizes.arrow)}
        height={px(Sizes.arrow) * 0.78}
        aria-hidden="true"
        data-arrow
    >
        <path
            d={way === 'in'
                ? 'M15 6 H2 M6.5 1.5 L2 6 L6.5 10.5'
                : 'M1 6 H14 M9.5 1.5 L14 6 L9.5 10.5'}
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
        ></path>
    </svg>
{/snippet}

{#snippet goods(count: number)}
    {@render arrow('in')}
    <AnyGood size={px(Sizes.box)} />
    <span class="count" data-count>{count}</span>
{/snippet}

<div class="row" data-row={choice.label}>
    <button
        type="button"
        class="way"
        style:--gap="{spaces.gap}px"
        style:--apart="{spaces.apart}px"
        style:--inset="{spaces.inset}px"
        style:--count="{px(Sizes.count)}px"
        aria-label={choice.label}
        data-picture="harvest"
        onclick={() => onPress(choice)}
    >
        <span class="part" data-split="farm">
            <LocationDisc kind="farm" size={px(Sizes.place)} />
            {@render goods(art.farm)}
        </span>
        {#if art.seat !== undefined}
            <span class="part" data-split="seat">
                <SeatToken kind="marker" {paint} size={px(Sizes.place)} />
                {@render goods(art.seat)}
            </span>
        {/if}
        {#if art.bead !== undefined}
            <span class="part" data-split="beads">
                <SealFace faceShown beadValue={art.bead} size={px(Sizes.seal)} />
                {@render arrow('on')}
                <SealFace faceShown={false} size={px(Sizes.seal)} />
            </span>
        {/if}
    </button>
</div>

<style>
    .row:not(:first-child) {
        border-top: 1px solid color-mix(in srgb, var(--feudum-accent) 40%, transparent);
    }

    .way {
        display: flex;
        width: 100%;
        min-height: 50px;
        align-items: center;
        gap: var(--apart);
        padding: 2px var(--inset);
        border: 1.5px solid transparent;
        border-radius: 8px;
        color: var(--feudum-accent-light);
        line-height: 0;
    }

    .way:hover,
    .way:focus-visible {
        border-color: var(--feudum-accent);
    }

    .part {
        display: flex;
        align-items: center;
        gap: var(--gap);
    }

    .count {
        font-size: var(--count);
        font-weight: 700;
        line-height: 1;
    }
</style>
