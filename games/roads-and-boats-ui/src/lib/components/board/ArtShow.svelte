<script lang="ts">
    import { CONFETTI } from '$lib/animators/confetti.js'
    import {
        POINTER,
        SHOW_KEYS,
        WALL_HEIGHT,
        WORK,
        hangsAt,
        wallWidth,
        type Exhibition
    } from '$lib/animators/exhibition.js'
    import { goodArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // An exhibition while it is held. The animator moves all of it.
    let { exhibition }: { exhibition: Exhibition } = $props()

    const session = getGameSession()
    const { animator } = session

    const AWNING = 22
    const STRIPE = 17
    const NAIL = 37

    const { works, tip, scale, isBelow, shift, counts } = $derived(exhibition)
    const fill = $derived(session.colorOf(exhibition.playerId))
    const width = $derived(wallWidth(works.length))
    const left = $derived(shift - width / 2)
    const top = $derived(isBelow ? POINTER : -POINTER - WALL_HEIGHT)
    const stripes = $derived(Math.round((width + 16) / STRIPE / 2) * 2 + 1)
    const stripe = $derived((width + 16) / stripes)
    // Points at the home, wherever the wall had to go to stay in sight.
    const base = $derived(isBelow ? top + 4 : -POINTER - 4)
    const paper = $derived([fill, '#fbf5e7', '#d9a441', '#b3266f'])
</script>

<g transform="translate({tip.x.toFixed(1)} {tip.y.toFixed(1)}) scale({scale.toFixed(3)})">
    <g class="show" {@attach animator.piece(SHOW_KEYS.wall)}>
        <rect class="side" x={left + 4} y={top + 5} {width} height={WALL_HEIGHT} rx="3"></rect>
        <rect class="wall" x={left} y={top} {width} height={WALL_HEIGHT} rx="3"></rect>
        <path class="wall" d="M-13 {base}L0 0L13 {base}"></path>
        <g transform="translate({(left - 8).toFixed(1)} {top - 7})">
            {#each { length: stripes } as _, index (index)}
                <path
                    class="awning"
                    d="M{index * stripe} 0H{(index + 1) * stripe}V{AWNING}a{stripe / 2} {stripe /
                        2} 0 0 1 {-stripe} 0Z"
                    fill={index % 2 === 0 ? fill : '#fbf5e7'}
                ></path>
            {/each}
        </g>
        {#each works as good, index (good)}
            <g
                transform="translate({(shift + hangsAt(index, works.length)).toFixed(1)} {top +
                    NAIL})"
            >
                <g {@attach animator.piece(SHOW_KEYS.work(good))}>
                    <g {@attach animator.piece(SHOW_KEYS.swing(good))}>
                        <path class="wire" d="M-18 12L0 0L18 12"></path>
                        <circle r="2.6"></circle>
                        <rect class="wood" x={-WORK / 2} y="10" width={WORK} height={WORK} rx="2"
                        ></rect>
                        <image
                            href={goodArt(good)}
                            x={-WORK / 2 + 7}
                            y="17"
                            width={WORK - 14}
                            height={WORK - 14}
                        ></image>
                        <rect
                            class="rim"
                            x={-WORK / 2 + 7}
                            y="17"
                            width={WORK - 14}
                            height={WORK - 14}
                        ></rect>
                    </g>
                </g>
            </g>
        {/each}
        {#if counts}
            <g transform="translate({(shift + width / 2 - 4).toFixed(1)} {top + WALL_HEIGHT - 12})">
                <g {@attach animator.piece(SHOW_KEYS.award)}>
                    <path class="tail" d="M-13 8L-19 40L-9 33L-2 42L2 12Z" {fill}></path>
                    <path class="tail" d="M13 8L19 40L9 33L2 42L-2 12Z" {fill}></path>
                    <circle class="rosette" r="22" {fill}></circle>
                    <circle class="face" r="15.5"></circle>
                    <text y="8.5">{works.length}</text>
                </g>
            </g>
            <g transform="translate({shift.toFixed(1)} {(top + 20).toFixed(1)})">
                {#each CONFETTI as { width: w, height: h, color }, index (index)}
                    <g {@attach animator.piece(SHOW_KEYS.confetti(index))}
                        ><rect
                            class="bit"
                            x={-w / 2}
                            y={-h / 2}
                            width={w}
                            height={h}
                            fill={paper[color]}
                        ></rect></g
                    >
                {/each}
            </g>
        {:else}
            <g transform="translate({shift.toFixed(1)} {top + 66}) rotate(-5)">
                <g {@attach animator.piece(SHOW_KEYS.award)}>
                    <rect class="verdict" x="-72" y="-17" width="144" height="34" rx="3"></rect>
                    <text class="words" y="6.5">Does not count</text>
                </g>
            </g>
        {/if}
    </g>
</g>

<style>
    .show {
        pointer-events: none;
    }

    path,
    rect,
    circle {
        stroke: #1d1713;
        stroke-width: 2.5;
        stroke-linejoin: round;
    }

    .bit {
        stroke-width: 1.2;
    }

    .side {
        fill: #b9a888;
    }

    .wall {
        fill: #f4ecd8;
    }

    path.wall {
        stroke-linecap: round;
    }

    .wire {
        fill: none;
        stroke-width: 1.8;
    }

    .wood {
        fill: #d9a441;
    }

    .rim {
        fill: none;
        stroke-width: 1.8;
    }

    .face,
    .verdict {
        fill: #fbf5e7;
        stroke-width: 2;
    }

    text {
        font: 900 24px/1 var(--rb-cut);
        text-anchor: middle;
        fill: #1d1713;
    }

    .words {
        font: 800 19px/1 var(--rb-body);
    }
</style>
