<script lang="ts">
    import type { CompletionCount } from '@tabletop/feudum'

    /** R-4.6.1 */
    let { lines, finished, size }: { lines: CompletionCount; finished: number; size: number } =
        $props()

    const Room = 24
    const Fewest = 3
    const Step = 6.5

    let bars = $derived(Math.max(Fewest, finished))
    let width = $derived(Room + (bars - Fewest) * Step)
</script>

<svg
    width={lines === 'columns' ? (size * width) / Room : size}
    height={lines === 'rows' ? (size * width) / Room : size}
    viewBox={lines === 'columns' ? `0 0 ${width} ${Room}` : `0 0 ${Room} ${width}`}
    aria-hidden="true"
    data-finished={lines}
>
    <g transform={lines === 'rows' ? 'matrix(0 1 1 0 0 0)' : undefined}>
        <rect x="1" y="1" width={width - 2} height={Room - 2} rx="3" fill="var(--feudum-parchment)"
        ></rect>
        {#each { length: bars }, at (at)}
            <rect
                x={3 + at * Step}
                y="3"
                width="5"
                height="18"
                rx="1.5"
                fill={at < finished ? 'var(--feudum-accent)' : 'none'}
                stroke="var(--feudum-ink)"
                stroke-width="1.2"
            ></rect>
        {/each}
    </g>
</svg>
