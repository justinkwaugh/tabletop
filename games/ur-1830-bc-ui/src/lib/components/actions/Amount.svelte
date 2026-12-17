<script lang="ts">
    // A sum of silver, stepped up and down within what the rules allow.
    let {
        value = $bindable(),
        min,
        max,
        step = 5,
        label
    }: { value: number; min: number; max: number; step?: number; label: string } = $props()

    function set(next: number) {
        value = Math.max(min, Math.min(max, next))
    }
</script>

<span class="amount" role="group" aria-label={label}>
    <button
        type="button"
        aria-label="Less"
        disabled={value <= min}
        onclick={() => set(value - step)}>−</button
    >
    <span class="value">{value}<small>SPL</small></span>
    <button
        type="button"
        aria-label="More"
        disabled={value >= max}
        onclick={() => set(value + step)}>+</button
    >
</span>

<style>
    .amount {
        display: inline-flex;
        align-items: stretch;
        border: 2px solid var(--ur-bitumen);
        border-radius: 6px;
        overflow: hidden;
        background: #fff8e8;
    }
    button {
        width: 32px;
        font-size: 18px;
        font-weight: 700;
        background: var(--ur-clay);
        color: var(--ur-bitumen);
    }
    button:disabled {
        opacity: 0.4;
    }
    /* Centred, so a stepper stretched to a button's height keeps its figure in the middle. */
    .value {
        align-self: center;
        min-width: 64px;
        padding: 3px 8px;
        text-align: center;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }
    small {
        margin-left: 3px;
        font-size: 11px;
        font-weight: 600;
    }
</style>
