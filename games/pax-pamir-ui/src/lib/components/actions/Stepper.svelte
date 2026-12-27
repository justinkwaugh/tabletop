<script lang="ts">
    let {
        value,
        least,
        most,
        label,
        onchange
    }: {
        value: number
        least: number
        most: number
        label: string
        onchange: (value: number) => void
    } = $props()
</script>

<span class="stepper" role="group" aria-label={label}>
    <button
        type="button"
        class="pp-button quiet small"
        aria-label="Fewer"
        disabled={value <= least}
        onclick={() => onchange(value - 1)}>−</button
    >
    <output>{value}</output>
    <button
        type="button"
        class="pp-button quiet small"
        aria-label="More"
        disabled={value >= most}
        onclick={() => onchange(value + 1)}>+</button
    >
</span>

<style>
    .stepper {
        display: inline-flex;
        align-items: center;
        gap: 4px;
    }
    .stepper .pp-button {
        width: 36px;
        min-height: 36px;
        padding: 0;
        font-size: 19px;
    }
    output {
        min-width: 28px;
        font-size: 19px;
        font-weight: 700;
        text-align: center;
        font-variant-numeric: lining-nums tabular-nums;
    }
</style>
