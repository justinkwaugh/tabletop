<script lang="ts">
    let {
        minimum,
        maximum,
        disabled,
        onbid
    }: {
        minimum: number
        maximum: number
        // While a save is in flight: every part is disabled and no bid is sent.
        disabled: boolean
        onbid: (amount: number) => void
    } = $props()

    // The stepper starts at the smallest bid, and the player steps it within their cash.
    let amount = $derived(minimum)

    const valid = $derived(Number.isInteger(amount) && amount >= minimum && amount <= maximum)

    function clamp(value: number): number {
        return Math.min(maximum, Math.max(minimum, value))
    }

    function adjust(step: number) {
        amount = clamp((Number.isInteger(amount) ? amount : minimum) + step)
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
        disabled={disabled || !Number.isInteger(amount) || amount <= minimum}>−</button
    >
    <label class="amount" class:invalid={!valid}>
        $<input
            type="number"
            inputmode="numeric"
            aria-label="Bid amount"
            min={minimum}
            max={maximum}
            step="1"
            value={amount}
            {disabled}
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
        disabled={disabled || !Number.isInteger(amount) || amount >= maximum}>+</button
    >
    <button type="button" class="bid" disabled={disabled || !valid} onclick={bid}
        >{valid ? `Bid $${amount}` : 'Bid'}</button
    >
</div>

<style>
    .stepper {
        display: inline-flex;
        align-items: center;
        gap: 4px;
    }

    /* Round steppers either side of the figure, then the navy Bid pill. */
    .step {
        width: 34px;
        height: 34px;
        border: 2px solid var(--pr-lit);
        border-radius: 17px;
        background: var(--pr-chit);
        color: var(--pr-lit);
        font-size: 18px;
        font-weight: 700;
        line-height: 1;
    }

    .step:disabled {
        border-color: var(--pr-line);
        color: var(--pr-grid);
        cursor: default;
    }

    .amount {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 58px;
        height: 34px;
        border: 1.5px solid var(--pr-line);
        border-radius: 7px;
        background: var(--pr-chit);
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 20px;
        font-weight: 700;
    }

    .amount.invalid {
        border-color: var(--pr-stamp);
        color: var(--pr-stamp);
    }

    /* As tall as the box round it, borders included, so the whole box is a tap target. */
    input {
        height: 34px;
        width: 2.4em;
        border: none;
        padding: 0;
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: center;
        appearance: textfield;
        -moz-appearance: textfield;
    }

    input:focus {
        outline: none;
        box-shadow: none;
    }

    input::-webkit-inner-spin-button,
    input::-webkit-outer-spin-button {
        margin: 0;
        -webkit-appearance: none;
    }

    .bid {
        min-height: 34px;
        margin-left: 6px;
        border: 2px solid var(--pr-lit);
        border-radius: 17px;
        padding: 0 16px;
        background: var(--pr-lit);
        color: var(--pr-on-lit);
        font-size: 14.5px;
        font-weight: 700;
        white-space: nowrap;
    }

    .bid:disabled {
        border-color: var(--pr-line);
        background: var(--pr-pill);
        color: var(--pr-grid);
        cursor: default;
    }

    input:disabled {
        color: var(--pr-grid);
        cursor: default;
    }
</style>
