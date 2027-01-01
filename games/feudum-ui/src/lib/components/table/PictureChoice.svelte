<script lang="ts">
    import FeastBarrel from '$lib/components/guilds/FeastBarrel.svelte'
    import CostTab from '$lib/components/panel/CostTab.svelte'
    import CreamPlate from '$lib/components/pieces/CreamPlate.svelte'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import LocationDisc from '$lib/components/pieces/LocationDisc.svelte'
    import SealFace from '$lib/components/pieces/SealFace.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'
    import TileFace from '$lib/components/pieces/TileFace.svelte'
    import VesselToken from '$lib/components/pieces/VesselToken.svelte'
    import type { PanelChoice } from '$lib/model/cardFlows.js'
    import { DealtGoodSize, LinePictures, type PictureSizes } from '$lib/model/pictureSize.js'
    import { RefusedPress } from '$lib/model/refusedPress.svelte.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'

    let {
        choice,
        onPress,
        paint,
        sizes = LinePictures,
        vessel = 40,
        unseen = false,
        close = false,
        snug = false
    }: {
        choice: PanelChoice
        onPress: (choice: PanelChoice) => void
        paint: SeatPaint
        sizes?: PictureSizes
        /** In px. */
        vessel?: number
        /** R-3.11.3 */
        unseen?: boolean
        close?: boolean
        snug?: boolean
    } = $props()

    const Part = 26
    const Barrel = 44

    const refusals = new RefusedPress<string>()
    let refused = $derived(refusals.target === choice.label)
    let refusable = $derived(choice.refusal !== undefined)

    function pressed() {
        if (choice.refusal !== undefined) {
            refusals.refuse(choice.label)
            return
        }
        onPress(choice)
    }
</script>

<div class="choice" data-row={choice.label}>
    <button
        type="button"
        class="picture"
        class:picked={choice.picked}
        class:close
        class:unseen
        style:min-width={close ? '0' : undefined}
        style:min-height={close ? '0' : undefined}
        class:refusable
        class:refused
        aria-label={choice.refusal ? `${choice.label}: ${choice.refusal}` : choice.label}
        aria-pressed={choice.picked}
        aria-disabled={refusable ? 'true' : undefined}
        data-picture={choice.art?.kind}
        data-refused={refusable ? '' : undefined}
        disabled={!choice.press && !refusable}
        onclick={pressed}
    >
        {#if choice.art?.kind === 'disc'}
            <span
                class="disc"
                style:width="{choice.art.back ? sizes.pair.width : sizes.disc}px"
                style:height="{choice.art.back ? sizes.pair.height : sizes.disc}px"
                data-disc-back={choice.art.back ?? 'plain'}
            >
                {#if choice.art.back}
                    <span class="back"
                        ><LocationDisc kind={choice.art.back} size={sizes.pair.back} /></span
                    >
                {/if}
                <span class="front">
                    <LocationDisc
                        kind={choice.art.location}
                        guild={choice.art.guild}
                        size={choice.art.back ? sizes.pair.front : sizes.disc}
                    />
                </span>
            </span>
        {:else if choice.art?.kind === 'good'}
            <CreamPlate dealt={DealtGoodSize}>
                <GoodToken good={choice.art.good} size={DealtGoodSize} />
            </CreamPlate>
        {:else if choice.art?.kind === 'barrel'}
            <FeastBarrel plated {paint} size={Barrel} />
        {:else if choice.art?.kind === 'reward'}
            <span
                class="split"
                class:snug
                data-reward-food={choice.art.food}
                data-reward-shillings={choice.art.shillings}
            >
                {#if choice.art.food > 0}
                    <span class="part" data-reward-part="food">
                        <GoodToken good="food" size={Part} />
                        <span class="count">{choice.art.food}</span>
                    </span>
                {/if}
                {#if choice.art.shillings > 0}
                    <span class="part" data-reward-part="shilling">
                        <ShillingToken value={1} size={Part} />
                        <span class="count">{choice.art.shillings}</span>
                    </span>
                {/if}
            </span>
        {:else if choice.art?.kind === 'vessel'}
            {#if choice.art.cost}
                <span class="tab"><CostTab costs={choice.art.cost} {paint} /></span>
            {/if}
            <VesselToken vessel={choice.art.vessel} size={vessel} />
        {:else if choice.art?.kind === 'road'}
            <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true" data-road>
                <path
                    d="M 6 32 C 14 26, 24 14, 34 8"
                    fill="none"
                    stroke="var(--feudum-halo)"
                    stroke-width="10"
                    stroke-linecap="round"
                ></path>
                <path
                    d="M 6 32 C 14 26, 24 14, 34 8"
                    fill="none"
                    stroke="var(--feudum-route-road)"
                    stroke-width="6"
                    stroke-linecap="round"
                ></path>
            </svg>
        {:else if choice.art?.kind === 'fare'}
            <span class="part" data-fare={choice.art.count}>
                <ShillingToken value={1} size={Part} />
                <span class="count">{choice.art.count}</span>
            </span>
        {:else if choice.art?.kind === 'tile'}
            <TileFace
                faceShown={choice.art.landscape !== undefined}
                epoch={choice.art.epoch}
                region={choice.art.region}
                landscape={choice.art.landscape}
                size={sizes.tile}
            />
        {/if}
    </button>
</div>

<style>
    .picture {
        position: relative;
        display: flex;
        min-width: 48px;
        min-height: 48px;
        align-items: center;
        justify-content: center;
        padding: 2px;
        border: 1.5px solid transparent;
        border-radius: 8px;
        line-height: 0;
    }

    .picture:hover,
    .picture:focus-visible {
        border-color: var(--feudum-accent);
    }

    .picture.close {
        padding: 0;
        border-width: 0;
        outline: 1.5px solid transparent;
    }

    .picture.close:hover,
    .picture.close:focus-visible,
    .picture.close.picked {
        outline-color: var(--feudum-accent);
    }

    /* A shade over it: no group opacity inside a popup that fades. */
    .picture:disabled::after,
    .picture.refusable::after {
        position: absolute;
        border-radius: inherit;
        background-color: rgb(0 0 0 / 50%);
        content: '';
        inset: 0;
    }

    /* R-4.2.2 */
    .tab {
        position: absolute;
        bottom: calc(100% + 0.5rem + 2px);
        left: 50%;
        line-height: 1;
        transform: translateX(-50%);
    }

    .split {
        display: flex;
        gap: 8px;
        padding: 4px 6px;
    }
    .split.snug {
        gap: 5px;
        padding: 4px 0;
    }

    .part {
        display: flex;
        align-items: center;
        gap: 2px;
        line-height: 1;
    }

    .count {
        color: var(--feudum-text);
        font-size: 0.875rem;
        font-weight: 600;
    }

    .unseen {
        visibility: hidden;
    }

    .picture.refused {
        border-color: var(--feudum-danger);
        animation: picture-refused 0.4s ease-in-out;
    }

    @keyframes picture-refused {
        0%,
        100% {
            transform: translateX(0);
        }
        20% {
            transform: translateX(-5px);
        }
        40% {
            transform: translateX(5px);
        }
        60% {
            transform: translateX(-3px);
        }
        80% {
            transform: translateX(2px);
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .picture.refused {
            animation: none;
        }
    }

    .picture.picked {
        border-color: var(--feudum-accent);
        box-shadow: 0 0 8px color-mix(in srgb, var(--feudum-accent) 55%, transparent);
    }

    .disc {
        position: relative;
        display: inline-block;
    }

    .back {
        position: absolute;
        top: 0;
        right: 0;
    }

    .front {
        position: absolute;
        bottom: 0;
        left: 0;
    }
</style>
