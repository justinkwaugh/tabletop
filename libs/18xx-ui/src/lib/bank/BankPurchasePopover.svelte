<script lang="ts">
    import type { BoundingBox } from '@tabletop/common'
    import type { Snippet } from 'svelte'
    import { popoverBeside } from '../presentation/popoverPlacement.js'
    import type { MoneyFormat } from '../presentation/money.js'
    import '../stock/tradePopover.css'
    import type { BankPurchase } from './bankPurchases.js'

    let {
        name,
        heading,
        purchases,
        money,
        anchor,
        pointerY,
        onclose
    }: {
        name: string
        heading: Snippet
        purchases: readonly BankPurchase[]
        money: MoneyFormat
        anchor: BoundingBox
        pointerY: number
        onclose: () => void
    } = $props()

    let popover = $state<HTMLDivElement>()
    let size = $state({ width: 0, height: 0 })
    const position = $derived(
        popoverBeside(anchor, pointerY, size, {
            width: window.innerWidth,
            height: window.innerHeight
        })
    )

    // Removed on unmount: a close queued by a popover already replaced must not close its successor.
    function openWhileMounted(element: HTMLDivElement) {
        const closed = (event: ToggleEvent) => {
            if (event.newState === 'closed') onclose()
        }
        element.addEventListener('toggle', closed)
        element.showPopover()
        element.focus()
        return () => element.removeEventListener('toggle', closed)
    }
    function press(purchase: BankPurchase) {
        popover?.hidePopover()
        onclose()
        void purchase.buy()
    }
</script>

<div
    class="bank-purchase trade-popover"
    popover="auto"
    role="dialog"
    tabindex="-1"
    aria-label={`Buy ${name}`}
    bind:this={popover}
    bind:offsetWidth={size.width}
    bind:offsetHeight={size.height}
    style:left={`${position.x}px`}
    style:top={`${position.y}px`}
    {@attach openWhileMounted}
>
    <div class="heading">{@render heading()}</div>
    <div class="trade-content">
        <div class="chips">
            {#each purchases as purchase, index (index)}
                <button
                    class="chip buy"
                    aria-label={`${purchase.label} ${name} for ${money(purchase.price)}`}
                    onclick={() => press(purchase)}
                >
                    <span>{purchase.label}</span>
                    {#if purchase.note}<small>{purchase.note}</small>{/if}
                    <strong>{money(purchase.price)}</strong>
                </button>
            {/each}
        </div>
    </div>
</div>

<style>
    .bank-purchase:focus {
        outline: none;
    }
    .heading {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 10px;
        white-space: nowrap;
        font-weight: 650;
    }
</style>
