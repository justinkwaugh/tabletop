<script lang="ts">
    /** R-3.3 */
    let { size, x, y }: { size: number; x?: number; y?: number } = $props()
</script>

<svg
    class="block"
    {x}
    {y}
    width={size}
    height={size * 0.75}
    viewBox="0 0 24 18"
    aria-hidden="true"
    data-two-cards
>
    <rect
        x="0.75"
        y="0.75"
        width="22.5"
        height="16.5"
        rx="4"
        fill="var(--feudum-surface)"
        stroke="var(--feudum-accent)"
        stroke-width="1.5"
    ></rect>
    <rect x="5" y="4" width="6" height="10" rx="1.2" fill="var(--feudum-accent)"></rect>
    <rect x="13" y="4" width="6" height="10" rx="1.2" fill="var(--feudum-accent)"></rect>
</svg>
