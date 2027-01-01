<script lang="ts">
    import type { StepRing } from '$lib/animators/boardPlan.js'
    import { DeclineRadius } from '$lib/model/chipSize.js'
    import DeclineFace from './DeclineFace.svelte'

    let { rings }: { rings: readonly (StepRing & { readonly id: number })[] } = $props()

    const Corner = 8
    const CrossShare = 0.42
    const Glow = [
        { reach: 9, opacity: 0.16 },
        { reach: 5, opacity: 0.3 }
    ] as const
</script>

{#snippet outline(ring: StepRing, ink: string, width: number, opacity?: number, out = 0)}
    {@const inset = ring.stroke / 2 - out}
    {@const across = ring.box.width - 2 * inset}
    {@const down = ring.box.height - 2 * inset}
    <rect
        x={-across / 2}
        y={-down / 2}
        width={across}
        height={down}
        rx={ring.round ? Math.min(across, down) / 2 : Corner + out}
        fill="none"
        stroke={ink}
        stroke-width={width}
        stroke-opacity={opacity}
    ></rect>
{/snippet}

{#each rings as ring (ring.id)}
    {@const { box, look, stroke } = ring}
    {@const refused = look === 'refused'}
    <g
        transform="translate({box.x + box.width / 2} {box.y + box.height / 2})"
        data-step-ring={look}
        aria-hidden="true"
    >
        {#if refused}
            <rect
                x={-box.width / 2}
                y={-box.height / 2}
                width={box.width}
                height={box.height}
                rx={Corner}
                fill="var(--feudum-decline)"
                fill-opacity="0.32"
            ></rect>
            {@render outline(ring, 'var(--feudum-halo)', stroke * 1.6, 0.7)}
            {@render outline(ring, 'var(--feudum-decline)', stroke)}
            <g transform="scale({(box.width * CrossShare) / (2 * DeclineRadius)})">
                <DeclineFace />
            </g>
        {:else}
            {#each Glow as { reach, opacity } (reach)}
                {@render outline(ring, 'var(--feudum-accent)', stroke + 2 * reach, opacity)}
            {/each}
            {@render outline(ring, 'var(--feudum-halo)', stroke + 1.5, 0.55)}
            {@render outline(ring, 'var(--feudum-accent-light)', stroke)}
        {/if}
    </g>
{/each}
