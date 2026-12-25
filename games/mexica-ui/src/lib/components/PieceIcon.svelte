<script lang="ts" module>
    export type TurnPiece = Level | 'canal' | 'bridge' | 'token'
</script>

<script lang="ts">
    import { Axis, type Level } from '@tabletop/mexica'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { bridgeLook, templeLook } from '$lib/board/looks.js'
    import { bridgeBounds } from '$lib/board/bridgeShape.js'
    import { templeMark } from '$lib/board/templeMarks.js'
    import { DESIGN, templeBounds } from '$lib/board/templeShape.js'
    import { TILT, type Box } from '$lib/board/view.js'
    import TempleMarks from './TempleMarks.svelte'
    import CanalTile from './CanalTile.svelte'
    import MaskIcon from './MaskIcon.svelte'

    // A piece as the board draws it, tilted, fitted to `size` pixels square; a temple with no
    // `fill` is bare stone.
    let { piece, fill, size }: { piece: TurnPiece; fill?: string; size: number } = $props()

    const square = (box: Box): string => {
        const side = Math.max(box.width, box.height)
        return `${box.x - (side - box.width) / 2} ${box.y - (side - box.height) / 2} ${side} ${side}`
    }
    const bridge = $derived(bridgeBounds(Axis.EastWest, TILT))
</script>

{#if typeof piece === 'number'}
    {@const box = templeBounds(4, TILT)}
    {@const mark = templeMark(piece, TILT)}
    <svg viewBox={square(box)} width={size} height={size} aria-hidden="true">
        <!-- Traced as on the board: the stroke under the stone shows only its outer half. -->
        <path d={mark.path} class="trace"></path>
        <image
            href={LOOK_URLS[templeLook(piece, false)]}
            {...templeBounds(piece, TILT)}
            preserveAspectRatio="none"
        ></image>
        <TempleMarks {mark} stair={DESIGN.stair} {fill} />
    </svg>
{:else if piece === 'bridge'}
    <svg viewBox={square(bridge)} width={size} height={size} aria-hidden="true">
        {#each ['back', 'front'] as layer (layer)}
            <image
                href={LOOK_URLS[bridgeLook(Axis.EastWest, false, layer)]}
                {...bridge}
                preserveAspectRatio="none"
            ></image>
        {/each}
    </svg>
{:else if piece === 'canal'}
    <svg viewBox="-20 -20 40 40" width={size} height={size} aria-hidden="true">
        <CanalTile width={38} height={22} bank={4} />
    </svg>
{:else}
    <!-- An action token: a mask, with the point it adds. -->
    <div class="token" style:--size="{size}px">
        <MaskIcon size={size * 0.86} />
        <span class="plus">+1</span>
    </div>
{/if}

<style>
    svg {
        display: block;
        overflow: visible;
    }

    .trace {
        fill: none;
        stroke: #1c1712;
        stroke-width: 1.6;
        stroke-linejoin: round;
    }

    .token {
        width: var(--size);
        height: var(--size);
        position: relative;
        display: grid;
        place-items: center;
    }

    .plus {
        position: absolute;
        left: 4%;
        bottom: 4%;
        font-weight: 800;
        line-height: 1;
        color: #2b3680;
        -webkit-text-stroke: 3px var(--mx-plaster-light);
        paint-order: stroke fill;
    }
</style>
