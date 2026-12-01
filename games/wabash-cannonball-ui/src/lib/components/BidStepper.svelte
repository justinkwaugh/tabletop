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

<div class="stepper">
    <button
        type="button"
        class="step"
        aria-label="Lower the bid"
        onclick={() => adjust(-1)}
        disabled={disabled || (Number.isInteger(amount) && amount <= range.lowest)}>−</button
    >
    <label class="value" class:invalid={!valid}>
        $<input
            type="number"
            inputmode="numeric"
            aria-label="Bid amount"
            min={range.lowest}
            max={range.highest}
            step="1"
            {disabled}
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
    <button type="button" class="primary" disabled={disabled || !valid} onclick={bid}
        >{valid ? `Bid $${amount}` : 'Bid'}</button
    >
</div>

<style>
    .stepper {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
    }

    button,
    .value {
        min-height: 38px;
        border: 1.5px solid var(--wc-ink);
        border-radius: 8px;
        background: var(--wc-panel);
        color: var(--wc-ink);
        font-weight: 700;
    }

    .step {
        width: 38px;
        font-size: 18px;
    }

    .step:disabled {
        border-color: var(--wc-line);
        color: var(--wc-disabled);
    }

    .value {
        display: inline-flex;
        align-items: center;
        padding: 0 8px;
        font-size: 16px;
    }

    .value.invalid {
        border-color: var(--wc-stamp);
    }

    input {
        width: 3.2em;
        padding: 0 0 0 2px;
        border: 0;
        background: transparent;
        font: inherit;
        appearance: textfield;
    }

    input::-webkit-inner-spin-button,
    input::-webkit-outer-spin-button {
        appearance: none;
        margin: 0;
    }

    .primary {
        padding: 0 16px;
        border-color: var(--wc-ink);
        background: var(--wc-ink);
        color: var(--wc-panel);
    }

    .primary:disabled {
        border-color: var(--wc-line);
        background: var(--wc-disabled-fill);
        color: var(--wc-disabled);
    }
</style>
