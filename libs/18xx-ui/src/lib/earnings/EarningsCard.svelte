<script lang="ts">
    import type { MoneyFormat } from '../presentation/money.js'
    import { isTreasuryPayment, paymentsInDisplayOrder } from './earningsPayments.js'
    import DividendMarketMove from './DividendMarketMove.svelte'
    import type { EarningsChoice, EarningsDetails, Owner, StockMarketChart } from '@tabletop/18xx'
    let {
        money,
        choice,
        details,
        label,
        companyId,
        chart,
        sharePrice,
        ownerName,
        reason,
        onclick,
        disabled = false
    }: {
        money: MoneyFormat
        choice: EarningsChoice
        details?: EarningsDetails
        label: string
        companyId: string
        chart: StockMarketChart
        /** The company's price before the payout, when it has a marker on the market. */
        sharePrice?: number
        ownerName: (owner: Owner) => string
        reason?: string
        onclick?: () => void
        disabled?: boolean
    } = $props()
    // With part of the revenue decided apart, a card that withholds the rest may still pay.
    const keepsAll = $derived(choice === 'withhold' && !details?.dividendPerShare)
</script>

{#snippet content()}
    <span class="choice-heading">
        <strong class="choice-name">{label}</strong>
        {#if details}
            <span class="heading-amounts">
                <span class="heading-amount">
                    <b>{money(keepsAll ? details.retained : details.dividendPerShare)}</b>
                    {#if !keepsAll}<small>/share</small>{/if}
                </span>
                {#if choice === 'half-pay' || (details.separate && !keepsAll && details.retained)}
                    <span class="heading-amount"
                        ><b>{money(details.retained)}</b><small>&nbsp;retained</small></span
                    >
                {/if}
            </span>
        {/if}
    </span>
    {#if details}
        {#if details.bonusPerShare}<small>Includes {money(details.bonusPerShare)}/share bonus</small
            >{/if}
        {#if !keepsAll}<span class="payments">
                {#each paymentsInDisplayOrder(details.payments, companyId) as payment, i (i)}
                    <span
                        ><span
                            >{isTreasuryPayment(payment.to, companyId)
                                ? 'Treasury'
                                : ownerName(payment.to)}</span
                        ><b>{money(payment.amount)}</b></span
                    >
                {/each}
            </span>{/if}
        {#if sharePrice !== undefined}
            <span class="market"
                >Market <DividendMarketMove
                    {chart}
                    price={sharePrice}
                    move={details.marketMove}
                /></span
            >
        {/if}
    {:else}<small>{reason}</small>{/if}
{/snippet}
{#if onclick}
    <button class="choice" aria-label={label} {disabled} {onclick}>{@render content()}</button>
{:else}
    <div class="choice" aria-label={label}>{@render content()}</div>
{/if}

<style>
    .choice {
        font: inherit;
        color: inherit;
        background: var(--rail-surface, #fffdf8);
        border: 1px solid var(--rail-border, #c7b8a6);
        border-radius: 7px;
    }
    .choice {
        display: flex;
        flex-direction: column;
        gap: 7px;
        padding: 10px 12px;
        text-align: left;
        font-variant-numeric: tabular-nums;
    }
    .choice-heading {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 16px;
    }
    .heading-amount {
        display: flex;
        align-items: baseline;
        gap: 0;
        text-align: right;
        white-space: nowrap;
    }
    .heading-amounts {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 2px;
    }
    .heading-amount b,
    .choice-name {
        font-size: 14px;
        font-weight: 600;
        line-height: 1.25;
    }
    small {
        color: var(--rail-text, #786550);
        font-size: 10px;
    }
    b {
        font-weight: 600;
    }
    .payments {
        display: flex;
        flex-direction: column;
        gap: 2px;
        border-top: 1px solid var(--rail-border, #e4dacd);
        padding-top: 6px;
    }
    .payments > span,
    .market {
        display: flex;
        justify-content: space-between;
        gap: 14px;
    }
    .market {
        border-top: 1px solid var(--rail-border, #e4dacd);
        padding-top: 6px;
        margin-top: auto;
    }

    button {
        cursor: pointer;
    }
    button:hover:not(:disabled) {
        background: var(--rail-surface-raised, #efe7db);
        border-color: var(--rail-border, #a68c6d);
    }
    button:focus-visible {
        outline: 2px solid #a87948;
        outline-offset: 2px;
    }
    button:disabled {
        opacity: 0.45;
        cursor: default;
    }
</style>
