<script lang="ts">
    import { isGenre } from '@tabletop/cannes'
    import type { Puff } from '$lib/animators/puffs.js'
    import { itemArt } from '$lib/images/art.js'

    let { puff }: { puff: Puff } = $props()

    const HEIGHT = $derived(puff.item && isGenre(puff.item) ? 140 : 84)
    const WIDTH = $derived(puff.item && isGenre(puff.item) ? 95 : 84)
</script>

<g transform="translate({puff.at.x.toFixed(2)} {puff.at.y.toFixed(2)})">
    {#if puff.item}
        <image
            href={itemArt(puff.item)}
            x={-WIDTH / 2}
            y={-HEIGHT / 2}
            width={WIDTH}
            height={HEIGHT}
            preserveAspectRatio="none"
        ></image>
        {#if isGenre(puff.item)}
            {#each [-1, 1] as side (side)}
                <rect class="film" x={side * 60 - 13} y="-78" width="26" height="156"></rect>
                {#each [-60, -36, -12, 12, 36, 60] as hole (hole)}<rect
                        class="hole"
                        x={side * 61 - 6}
                        y={hole - 7}
                        width="12"
                        height="14"
                        rx="2"
                    ></rect>{/each}
            {/each}
            <path class="film" d="M-60 -78H60V-68H-60zM-60 68H60V78H-60z"></path>
        {/if}
        <rect class="edge" x={-WIDTH / 2} y={-HEIGHT / 2} width={WIDTH} height={HEIGHT} rx="3"
        ></rect>
    {:else if puff.profit !== undefined}
        <rect class="ticket" x="-108" y="-37" width="216" height="74" rx="5"></rect>
        <text x="-90" y="20">€{puff.profit}</text>
        <text class="unit" x="94" y="20" text-anchor="end">MLN</text>
    {/if}
</g>

<style>
    .edge {
        fill: none;
        stroke: #1c1712;
        stroke-width: 4;
    }

    .film {
        fill: #100e0f;
    }

    .hole {
        fill: #f2ecdc;
    }

    .ticket {
        fill: #f4c22c;
        stroke: #1c1712;
        stroke-width: 4;
    }

    text {
        font-family: var(--cn-ticket);
        font-size: 60px;
        fill: #1c1712;
    }

    .unit {
        font-size: 32px;
    }
</style>
