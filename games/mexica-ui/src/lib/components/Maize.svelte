<script lang="ts">
    // Young maize growing in a garden plot: three rows of two.
    const PLANTS = [
        [12, 18, 1.12],
        [38, 17, 0.9],
        [18, 40, 0.92],
        [44, 39, 1.1],
        [11, 62, 1.05],
        [36, 61, 0.95]
    ].map(([x, y, size], index) => ({ x, y, size, pale: index % 3 !== 1 }))
</script>

<svg viewBox="0 0 56 66" width="56" height="66" aria-hidden="true">
    {#each PLANTS as { x, y, size, pale } (`${x}-${y}`)}
        <path
            transform="translate({x} {y}) scale({size})"
            stroke={pale ? '#6fa044' : '#5b8c3b'}
            d="M0 0C-1-6-5-9-9-9M0 0C1-6 5-9 9-9M0 0C-1-8-3-13-5-16M0 0C1-8 3-13 5-16M0 0V-17"
        ></path>
    {/each}
</svg>

<style>
    svg {
        display: block;
    }

    path {
        fill: none;
        stroke-width: 2.4;
        stroke-linecap: round;
    }
</style>
