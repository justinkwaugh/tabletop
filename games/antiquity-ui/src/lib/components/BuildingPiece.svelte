<script lang="ts">
    import {
        BuildingType,
        type QuarterTurn,
        type Saint,
        type StorageSize
    } from '@tabletop/antiquity'
    import { SQUARE, outlineOf, pieceCells, pieceSize, storageTiles } from '$lib/city/pieceShape.js'
    import { BUILDING_ART, SAINT_PRINTS, houseArt } from '$lib/images/art.js'

    let {
        type,
        turn = 0,
        size,
        house,
        saint,
        look = 'standing'
    }: {
        type: BuildingType
        turn?: QuarterTurn
        size?: StorageSize
        house?: number
        saint?: Saint
        look?: 'standing' | 'held' | 'idle'
    } = $props()

    const INSET = 3
    const id = $props.id()

    const piece = $derived({ type, turn, ...(size ? { size } : {}) })
    const unturned = $derived(pieceSize({ ...piece, turn: 0 }))
    const outline = $derived(outlineOf(pieceCells(piece), INSET))
    const art = $derived(type === BuildingType.House ? houseArt(house) : BUILDING_ART[type])

    const turning = $derived.by(() => {
        const [width, height] = [unturned.width * SQUARE, unturned.height * SQUARE]
        switch (turn) {
            case 0:
                return undefined
            case 1:
                return `translate(${height} 0) rotate(90)`
            case 2:
                return `translate(${width} ${height}) rotate(180)`
            case 3:
                return `translate(0 ${width}) rotate(270)`
        }
    })
</script>

<g class="piece {look}">
    <clipPath id="{id}-shape"><path d={outline}></path></clipPath>
    <path class="under" d={outline}></path>
    <g clip-path="url(#{id}-shape)">
        <g transform={turning}>
            {#if type === BuildingType.Storage}
                {#each storageTiles(unturned) as { x, y, upright } (`${x},${y}`)}
                    <image
                        href={art}
                        width={SQUARE * 2}
                        height={SQUARE}
                        preserveAspectRatio="none"
                        transform={upright
                            ? `translate(${(x + 1) * SQUARE} ${y * SQUARE}) rotate(90)`
                            : `translate(${x * SQUARE} ${y * SQUARE})`}
                    ></image>
                {/each}
            {:else}
                <image
                    href={art}
                    width={unturned.width * SQUARE}
                    height={unturned.height * SQUARE}
                    preserveAspectRatio="none"
                ></image>
            {/if}
            {#if saint}
                <image href={SAINT_PRINTS[saint]} x="112" y="216" width="76" height="76"></image>
            {/if}
        </g>
    </g>
    <path class="edge" d={outline}></path>
</g>

<style>
    .under {
        fill: var(--aq-parchment);
    }

    .edge {
        fill: none;
        stroke: var(--aq-ink);
        stroke-width: 3.5;
        stroke-linejoin: round;
    }

    .held .edge {
        stroke: var(--aq-paper-bright);
        stroke-width: 8;
    }
</style>
