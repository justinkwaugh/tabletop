<script lang="ts">
    import Die from './board/Die.svelte'

    // An order die as the selling box draws it: the board's pip die, small. A die the sale fills
    // carries a dark tick badge on its corner (dark, not gold: gold marks what can be pressed).
    let {
        face,
        size,
        fills = false,
        faded = false
    }: { face: number; size: number; fills?: boolean; faded?: boolean } = $props()

    const badge = $derived(Math.round(size * 0.33))
    const width = $derived(fills ? size + badge - 1 : size + 3)
    const height = $derived(fills ? size + badge - 1 : size + 4)
</script>

<svg
    class="sale-die"
    class:faded
    {width}
    {height}
    viewBox="{-size / 2 - 1} {-size / 2 - 1} {width} {height}"
    role="img"
    aria-label={fills ? `die showing ${face}, which fills` : `die showing ${face}`}
>
    <Die x={0} y={0} {size} {face} />
    {#if fills}
        <g transform="translate({size / 2 - 3} {size / 2 - 3})">
            <circle r={badge} fill="#25303a" stroke="#f7f9fb" stroke-width="1.6"></circle>
            <path
                d="M{-badge * 0.48} {badge * 0.02} L{-badge * 0.12} {badge * 0.4} L{badge *
                    0.5} {-badge * 0.38}"
                fill="none"
                stroke="#f7f9fb"
                stroke-width={Math.max(1.6, badge * 0.28)}
                stroke-linecap="round"
                stroke-linejoin="round"
            ></path>
        </g>
    {/if}
</svg>

<style>
    .sale-die {
        display: block;
        flex: none;
        overflow: visible;
    }

    .faded {
        opacity: 0.4;
    }
</style>
