<script lang="ts">
    /** R-6.1 By its epoch's numeral: the dawns up to the fourth, or the last. */
    let { numeral, size }: { numeral: string; size: number } = $props()

    const Rays = [-75, -45, -15, 15, 45, 75]
</script>

<svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    {#each Rays as turn (turn)}
        <path
            d="M12 1.5 L13.6 7 H10.4 Z"
            transform="rotate({turn} 12 17)"
            fill="var(--feudum-accent-light)"
        ></path>
    {/each}
    <path
        d="M2.5 20 A9.5 9.5 0 0 1 21.5 20 Z"
        fill="var(--feudum-sun)"
        stroke="var(--feudum-accent-light)"
    ></path>
    <text
        x="12"
        y="19"
        text-anchor="middle"
        font-size="9.5"
        font-weight="800"
        font-family="Georgia, serif"
        fill="var(--feudum-score-ink)">{numeral}</text
    >
</svg>
