<script lang="ts">
    let { value, size = 26 }: { value: number; size?: number } = $props()

    const PIPS: Record<number, readonly (readonly [number, number])[]> = {
        1: [[0, 0]],
        2: [
            [-5, -5],
            [5, 5]
        ],
        3: [
            [-5, -5],
            [0, 0],
            [5, 5]
        ],
        4: [
            [-5, -5],
            [5, -5],
            [-5, 5],
            [5, 5]
        ],
        5: [
            [-5, -5],
            [5, -5],
            [0, 0],
            [-5, 5],
            [5, 5]
        ],
        6: [
            [-5, -5],
            [5, -5],
            [-5, 0],
            [5, 0],
            [-5, 5],
            [5, 5]
        ]
    }
</script>

<svg
    class="die"
    viewBox="-12 -12 24 24"
    width={size}
    height={size}
    role="img"
    aria-label={String(value)}
>
    <rect
        x="-11"
        y="-11"
        width="22"
        height="22"
        rx="4"
        fill="var(--pr-panel)"
        stroke="var(--pr-ink)"
        stroke-width="1.6"
    ></rect>
    {#each PIPS[value] ?? [] as [x, y], index (index)}
        <circle cx={x} cy={y} r="2.2" fill="var(--pr-ink)"></circle>
    {/each}
</svg>

<style>
    .die {
        display: inline-block;
        vertical-align: middle;
    }
</style>
