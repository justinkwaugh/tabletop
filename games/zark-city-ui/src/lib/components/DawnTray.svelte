<script lang="ts">
    import { GiltDefs, HandTray } from '@tabletop/card-territory-ui'
    import ground from '$lib/images/tray-ground.webp'

    // Dawn over the city: navy lacquer inlaid with rising suns (scripts/render-tray.py) in a gilt
    // frame, a sun rising from each of its corners.
    const uid = $props.id()
    // How far in from the tray's edges the frame's rule lies, and a finer one within it.
    const RULE = 3.5
    const FINE = 7
    // How far the frame curves in round each corner's sun, before `size`.
    const BITE = 17
    const sizeFor = (width: number) => (width > 700 ? 1.5 : 1)

    // A quarter of a disc, right and down of 0,0.
    const quarter = (r: number) => `M0 0 H${r} A${r} ${r} 0 0 1 0 ${r} Z`

    function plate(width: number, height: number, inset: number, bite: number): string {
        const [l, t, r, b] = [inset, inset, width - inset, height - inset]
        const curve = `A${bite} ${bite} 0 0 0`
        return (
            `M${l + bite} ${t} H${r - bite} ${curve} ${r} ${t + bite} V${b - bite} ` +
            `${curve} ${r - bite} ${b} H${l + bite} ${curve} ${l} ${b - bite} V${t + bite} ` +
            `${curve} ${l + bite} ${t} Z`
        )
    }
</script>

<HandTray shaded>
    {#snippet children(width, height)}
        {@const size = sizeFor(width)}
        {@const [right, foot] = [width - RULE, height - RULE]}
        <svg {width} {height} viewBox="0 0 {width} {height}">
            <GiltDefs id={uid} {ground} wide={384} tall={216} />
            <rect {width} {height} fill="url(#{uid}-ground)"></rect>
            <rect {width} {height} fill="url(#{uid}-dusk)"></rect>
            <path
                class="edge"
                d="M0 0 H{width} V{height} H0 Z M{RULE} {RULE} V{foot} H{right} V{RULE} Z"
            ></path>
            {#each [[RULE, RULE], [right, RULE], [right, foot], [RULE, foot]] as [x, y], index (index)}
                <g transform="translate({x} {y}) rotate({index * 90}) scale({size})">
                    <path class="edge" d={quarter(BITE)}></path>
                    <path class="orange" d={quarter(14)}></path>
                    <path class="navy" d={quarter(10)}></path>
                    <path class="yellow" d={quarter(6.5)}></path>
                </g>
            {/each}
            <path class="fine" d={plate(width, height, FINE, BITE * size)}></path>
            <path class="rule" d={plate(width, height, RULE, BITE * size)} stroke="url(#{uid}-foil)"
            ></path>
        </svg>
    {/snippet}
</HandTray>

<style>
    svg {
        display: block;
    }
    .edge {
        fill: #121a38;
    }
    .orange {
        fill: #f5791b;
    }
    .navy {
        fill: #21305d;
    }
    .yellow {
        fill: #f9cb0c;
    }
    .rule,
    .fine {
        fill: none;
        stroke-width: 1.4;
    }
    .fine {
        stroke: rgb(214 181 104 / 0.4);
        stroke-width: 0.75;
    }
</style>
