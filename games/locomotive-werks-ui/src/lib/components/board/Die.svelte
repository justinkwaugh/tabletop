<script lang="ts">
    import { REEL_STEP, reelId } from '$lib/animators/diceRoll.js'

    // A d6: rounded body, white pips, a lighter rim for its bevel; a black Chessex die, unless the
    // board inks it (`--lw-die-body`, `--lw-die-face`, `--lw-die-rim`). While it is
    // rolled, its face is a window onto a reel of faces (`reel`, ending on `face`) that the dice
    // roll animator spins; at rest the reel shows `face` exactly where the plain pips sit.
    let {
        x,
        y,
        size,
        face,
        id,
        reel
    }: { x: number; y: number; size: number; face: number; id?: string; reel?: number[] } = $props()

    const PIPS: Record<number, [number, number][]> = {
        1: [[0, 0]],
        2: [
            [-1, -1],
            [1, 1]
        ],
        3: [
            [-1, -1],
            [0, 0],
            [1, 1]
        ],
        4: [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1]
        ],
        5: [
            [-1, -1],
            [1, -1],
            [0, 0],
            [-1, 1],
            [1, 1]
        ],
        6: [
            [-1, -1],
            [1, -1],
            [-1, 0],
            [1, 0],
            [-1, 1],
            [1, 1]
        ]
    }

    const corner = $derived(size * 0.2)
    const spread = $derived(size * 0.27)
    const pip = $derived(size * 0.095)
    const inset = $derived(size * 0.12)
    const step = $derived(size * REEL_STEP)
</script>

{#snippet pips(shown: number, offset: number)}
    {#each PIPS[shown] ?? [] as [px, py], index (index)}
        <circle cx={px * spread} cy={py * spread + offset} r={pip} fill="#f3f5f7"></circle>
    {/each}
{/snippet}

<g transform="translate({x} {y})" aria-label="Die showing {face}">
    <rect
        x={-size / 2 + 1.5}
        y={-size / 2 + 2.5}
        width={size}
        height={size}
        rx={corner}
        fill="#2a333b"
        fill-opacity="0.35"
    ></rect>
    <rect class="die-body" x={-size / 2} y={-size / 2} width={size} height={size} rx={corner}
    ></rect>
    <rect
        x={-size / 2 + 1}
        y={-size / 2 + 1}
        width={size - 2}
        height={size - 2}
        rx={corner - 1}
        class="die-rim"
        stroke-width="1.4"
    ></rect>
    <rect
        x={-size / 2 + size * 0.12}
        y={-size / 2 + size * 0.12}
        width={size * 0.76}
        height={size * 0.76}
        rx={corner * 0.7}
        class="die-face"
    ></rect>
    {#if reel && id}
        <!-- Reel faces sit one step above the next; the last but one is `face`, and the last
             peeks in when the reel overshoots its stop. -->
        <clipPath id="{id}-window">
            <rect
                x={-size / 2 + inset}
                y={-size / 2 + inset}
                width={size - 2 * inset}
                height={size - 2 * inset}
                rx={corner * 0.7}
            ></rect>
        </clipPath>
        <g clip-path="url(#{id}-window)">
            <g id={reelId(id)}>
                {#each reel as shown, index (index)}
                    {@render pips(shown, -index * step)}
                {/each}
            </g>
        </g>
    {:else}
        {@render pips(face, 0)}
    {/if}
</g>

<style>
    .die-body {
        fill: var(--lw-die-body, #121212);
    }

    .die-rim {
        fill: none;
        stroke: var(--lw-die-rim, #4a4a4a);
    }

    .die-face {
        fill: var(--lw-die-face, #1b1b1b);
    }
</style>
