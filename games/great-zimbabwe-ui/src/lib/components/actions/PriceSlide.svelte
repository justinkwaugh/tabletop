<script lang="ts">
    import { PRICES, type Price } from '@tabletop/great-zimbabwe'
    import Cattle from '../Cattle.svelte'

    let {
        name,
        label,
        chosen,
        allowed,
        onchoose
    }: {
        name: string
        label: string
        chosen: Price
        allowed: readonly Price[]
        onchoose: (price: Price) => void
    } = $props()

    const at = $derived(PRICES.indexOf(chosen))
</script>

<span class="slide" role="radiogroup" aria-label={label} style:--gz-stops={PRICES.length}>
    <span class="thumb" aria-hidden="true" style:transform="translateX({at * 100}%)"></span>
    {#each PRICES as price (price)}
        {@const open = allowed.includes(price)}
        <label class:on={price === chosen} class:shut={!open}>
            <input
                type="radio"
                {name}
                value={price}
                checked={price === chosen}
                disabled={!open}
                aria-label="{price} cattle"
                onchange={() => onchoose(price)}
            />
            <Cattle count={price} />
        </label>
    {/each}
</span>

<style>
    .slide {
        position: relative;
        display: inline-grid;
        grid-template-columns: repeat(var(--gz-stops), minmax(0, 1fr));
        padding: 2px;
        border: 2px solid var(--gz-edge);
        border-radius: 6px;
        background: var(--gz-char);
    }
    .thumb {
        position: absolute;
        top: 2px;
        bottom: 2px;
        left: 2px;
        width: calc((100% - 4px) / var(--gz-stops));
        border-radius: 4px;
        background: var(--gz-bone);
        transition: transform 160ms ease-out;
    }
    label {
        position: relative;
        display: grid;
        place-items: center;
        min-width: 48px;
        min-height: 28px;
        padding: 0 10px;
        border-radius: 4px;
        color: var(--gz-bone);
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
    }
    label.on {
        color: var(--gz-ochre-ink);
    }
    label.shut {
        opacity: 0.4;
        cursor: not-allowed;
    }
    label:has(:focus-visible) {
        outline: 2px solid var(--gz-ochre);
        outline-offset: 2px;
    }
    input {
        position: absolute;
        inset: 0;
        margin: 0;
        opacity: 0;
        cursor: inherit;
    }
    @media (pointer: coarse) {
        label {
            min-height: 36px;
        }
    }
    @media (prefers-reduced-motion: reduce) {
        .thumb {
            transition: none;
        }
    }
</style>
