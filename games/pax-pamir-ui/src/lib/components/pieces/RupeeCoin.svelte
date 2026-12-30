<script lang="ts">
    // The rupees lying on a card, as one coin with their number struck on it.
    let { count, size }: { count: number; size: number } = $props()
</script>

<svg
    viewBox="0 0 50 50"
    width={size}
    height={size}
    role="img"
    aria-label="{count} {count === 1 ? 'rupee' : 'rupees'}"
>
    <circle cx="25" cy="25" r="24.5" fill="#120c0e"></circle>
    <circle cx="25" cy="26.3" r="21.5" fill="#8d8579"></circle>
    <circle cx="25" cy="24" r="21.5" fill="#f4f0e6"></circle>
    <circle cx="25" cy="24" r="17.5" fill="none" stroke="#8d8579" stroke-width="1.5"></circle>
    <text x="25" y={count > 9 ? 31.5 : 33} font-size={count > 9 ? 22 : 27}>{count}</text>
</svg>

<style>
    svg {
        display: block;
    }
    text {
        fill: #120c0e;
        font-weight: 700;
        font-variant-numeric: lining-nums;
        text-anchor: middle;
    }
</style>
