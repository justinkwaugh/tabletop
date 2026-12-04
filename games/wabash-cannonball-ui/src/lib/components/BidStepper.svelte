<script lang="ts">
    import { stepBid, type BidRange } from '$lib/utils/bidding.js'

    let {
        range,
        disabled,
        onbid
    }: { range: BidRange; disabled: boolean; onbid: (amount: number) => void } = $props()

    let amount = $derived(range.lowest)

    const valid = $derived(
        Number.isInteger(amount) && amount >= range.lowest && amount <= range.highest
    )

    function adjust(step: number) {
        amount = stepBid(Number.isInteger(amount) ? amount : range.lowest, step, range)
    }

    function bid() {
        if (valid && !disabled) {
            onbid(amount)
        }
    }
</script>

<!-- The amount in one joined field, − and + at its ends, then Bid. -->
<div class="stepper">
    <div class="field" class:invalid={!valid}>
        <button
            type="button"
            class="step"
            aria-label="Lower the bid"
            onclick={() => adjust(-1)}
            disabled={disabled || (Number.isInteger(amount) && amount <= range.lowest)}>−</button
        >
        <label class="value">
            $<input
                type="number"
                inputmode="numeric"
                aria-label="Bid amount"
                min={range.lowest}
                max={range.highest}
                step="1"
                {disabled}
                style:width="{Math.max(1, Number.isFinite(amount) ? String(amount).length : 1)}ch"
                value={amount}
                oninput={(event) => (amount = event.currentTarget.valueAsNumber)}
                onkeydown={(event) => {
                    if (event.key === 'Enter') {
                        bid()
                    }
                }}
            />
        </label>
        <button
            type="button"
            class="step"
            aria-label="Raise the bid"
            onclick={() => adjust(1)}
            disabled={disabled || (Number.isInteger(amount) && amount >= range.highest)}>+</button
        >
    </div>
    <button type="button" class="primary" disabled={disabled || !valid} onclick={bid}
        >{valid ? `Bid $${amount}` : 'Bid'}</button
    >
</div>

<style>
    /* One row with Pass, on a phone too. */
    .stepper {
        display: inline-flex;
        flex: none;
        gap: 8px;
        align-items: center;
    }

    .field {
        display: inline-flex;
        align-items: stretch;
        height: 40px;
        overflow: hidden;
        border: 1px solid var(--wc-edge);
        border-radius: var(--wc-radius);
        background: var(--wc-button);
    }

    .field:focus-within {
        border-color: var(--wc-ink);
    }

    .field.invalid {
        border-color: var(--wc-stamp);
    }

    .step {
        width: 38px;
        color: var(--wc-ink);
        font-size: 20px;
        font-weight: 500;
        line-height: 1;
    }

    .step:enabled:hover {
        background: var(--wc-pill);
    }

    .step:disabled {
        color: var(--wc-disabled);
        cursor: default;
    }

    /* The amount centred between − and +, its input as wide as its digits. */
    .value {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 64px;
        padding: 0 4px;
        border-right: 1px solid var(--wc-edge);
        border-left: 1px solid var(--wc-edge);
        color: var(--wc-ink);
        font-size: 17px;
        font-variant-numeric: tabular-nums;
        font-weight: 700;
    }

    input {
        padding: 0;
        border: 0;
        background: transparent;
        font: inherit;
        text-align: left;
        appearance: textfield;
    }

    input:focus {
        outline: none;
        box-shadow: none;
    }

    input::-webkit-inner-spin-button,
    input::-webkit-outer-spin-button {
        appearance: none;
        margin: 0;
    }

    .primary {
        min-height: 40px;
        padding: 0 18px;
        border-radius: var(--wc-radius);
        background: var(--wc-ink);
        color: var(--wc-panel);
        font-size: 15px;
        font-weight: 650;
    }

    .primary:enabled:hover {
        background: var(--wc-ink-strong);
    }

    .primary:disabled {
        background: var(--wc-disabled-fill);
        color: var(--wc-disabled);
        cursor: default;
    }

    /* Phones: narrower, so the stepper and Pass share one row at 375 px. */
    @media (max-width: 639px) {
        .stepper {
            gap: 5px;
        }

        /* 36 px with the field's edge, so − and + inside it are 34 px targets. */
        .field,
        .primary {
            height: 36px;
            min-height: 36px;
        }

        .step {
            width: 34px;
        }

        .value {
            width: 52px;
        }

        .primary {
            padding: 0 10px;
        }
    }
</style>
