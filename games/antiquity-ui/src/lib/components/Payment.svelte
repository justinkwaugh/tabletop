<script lang="ts">
    import type { Good, Shortfall } from '@tabletop/antiquity'
    import { GOOD_NAMES } from '$lib/words/goodWords.js'
    import { missingWords } from '$lib/words/costWords.js'
    import GoodToken from './GoodToken.svelte'

    let {
        payment,
        short,
        small = false,
        exchangeable = () => false,
        onexchange
    }: {
        payment: readonly Good[] | undefined
        short?: Shortfall
        small?: boolean
        exchangeable?: (index: number) => boolean
        onexchange?: (index: number) => void
    } = $props()

    const size = $derived(small ? 23 : 29)
    const missing = $derived(short ? missingWords(short) : [])
    const canExchange = $derived(payment?.some((_good, index) => exchangeable(index)) ?? false)
</script>

<div class="payment" class:small>
    {#if payment === undefined}
        <span class="short">{missing.join(', ')} short</span>
    {:else if payment.length === 0}
        <span class="free">Free</span>
    {:else}
        <span>Pay</span>
        {#each payment as good, index (index)}
            {#if exchangeable(index)}
                <button
                    type="button"
                    onclick={() => onexchange?.(index)}
                    aria-label="Pay something else than {GOOD_NAMES[good]}"
                >
                    <GoodToken {good} {size} />
                    <svg viewBox="0 0 12 12" aria-hidden="true"
                        ><path d="M1.5 4h8M7 1.5 9.5 4 7 6.5M10.5 8.5h-8M5 6 2.5 8.5 5 11"
                        ></path></svg
                    >
                </button>
            {:else}
                <GoodToken {good} {size} />
            {/if}
        {/each}
        {#if canExchange}<span class="hint">tap to change</span>{/if}
    {/if}
</div>

<style>
    .payment {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 6px;
        min-height: 31px;
        font-weight: 700;
    }

    .small {
        min-height: 25px;
    }

    button {
        position: relative;
        padding: 0;
    }

    button svg {
        position: absolute;
        right: -5px;
        bottom: -5px;
        width: 15px;
        height: 15px;
        padding: 2px;
        border: 1px solid var(--aq-ink);
        border-radius: 50%;
        fill: none;
        stroke: var(--aq-ink);
        stroke-width: 1.5;
        background: var(--aq-paper-bright);
    }

    .short {
        color: var(--aq-rubric);
    }

    .hint {
        margin-left: 4px;
        font-size: 13px;
        font-weight: 500;
        color: var(--aq-ink-quiet);
    }
</style>
