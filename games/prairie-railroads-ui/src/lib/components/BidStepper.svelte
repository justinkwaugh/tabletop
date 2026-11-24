<script lang="ts">
    let {
        minimum,
        maximum,
        onbid
    }: { minimum: number; maximum: number; onbid: (amount: number) => void } = $props()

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
        if (valid) {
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
        disabled={!Number.isInteger(amount) || amount <= minimum}>−</button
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
        disabled={!Number.isInteger(amount) || amount >= maximum}>+</button
    >
    <button type="button" class="bid" disabled={!valid} onclick={bid}
        >{valid ? `Bid $${amount}` : 'Bid'}</button
    >
</div>

<style>
    .stepper {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }

    .step {
        width: 34px;
        height: 34px;
        border: 1.6px solid var(--pr-ink);
        border-radius: 7px;
        background: var(--pr-panel);
        color: var(--pr-ink);
        font-weight: 800;
    }

    .step:disabled {
        border-color: var(--pr-line);
        color: var(--pr-grid);
    }

    .amount {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 62px;
        height: 34px;
        border: 1.6px solid var(--pr-ink);
        border-radius: 7px;
        background: var(--pr-panel);
        font-size: 16px;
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
        min-height: 36px;
        border: 1.6px solid var(--pr-ink);
        border-radius: 7px;
        padding: 6px 12px;
        background: var(--pr-ink);
        color: var(--pr-panel);
        font-weight: 600;
    }

    .bid:disabled {
        border-color: var(--pr-line);
        background: var(--pr-pill);
        color: var(--pr-grid);
    }
</style>
