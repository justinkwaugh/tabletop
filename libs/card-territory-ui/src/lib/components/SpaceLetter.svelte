<script lang="ts">
    // The letter that pairs a space the offered cards go to with each card that goes there, drawn
    // in the card's own frame (origin at its centre, `width` by `height`) under a parent that
    // places, turns (`turn`) and tilts (`tilt`) it; the letter itself stays upright.
    // On the table (`edge` right) it is a dog-ear folded down over the card's own top right
    // corner, clear of its coins, its name and its neighbours. In the hand (`edge` left, the side
    // a fanned card shows) it is a tab standing up from the left of the card's cyan outline,
    // joined to it.
    let {
        letter,
        width,
        height,
        edge,
        r,
        turn = 0,
        tilt = 1
    }: {
        letter: string
        width: number
        height: number
        edge: 'left' | 'right'
        r: number
        turn?: number
        tilt?: number
    } = $props()

    const drawn = $derived.by(() => {
        const top = -height / 2
        if (edge === 'right') {
            const right = width / 2
            const s = r * 2.7
            return {
                path: `M ${right - s} ${top} H ${right - 6} Q ${right} ${top} ${right} ${top + 6} V ${top + s} Z`,
                fold: `M ${right - s} ${top} L ${right} ${top + s}`,
                at: { x: right - s * 0.3, y: top + s * 0.3 },
                size: r * 1.15
            }
        }
        // The card's cyan outline and the tab as one shape, so nothing shows between them: the
        // frame CardRing.svelte would draw round an offered card (3px at a phone's card width,
        // over the card's dark edge line) with the tab standing up from it, filleted into
        // it.
        const [L, R, T, B, R0] = [-width / 2 - 6.5, width / 2 + 6.5, top - 6.5, -top + 6.5, 18]
        const [l, rr, t, b, r0] = [
            -width / 2 + 0.77,
            width / 2 - 0.77,
            top + 0.77,
            -top - 0.77,
            7.6
        ]
        const half = r * 0.9
        const peak = T - r * 0.85
        const k = r * 0.33
        const f = r * 0.33
        // At the card's left, over its coins, its left edge running straight up from the
        // outline's and its right filleted into the outline's top.
        const z = L + half * 2
        const x = (L + z) / 2 + 1.5
        const outer =
            `M ${L} ${T + R0} V ${peak + k} Q ${L} ${peak} ${L + k} ${peak} H ${z - k} ` +
            `Q ${z} ${peak} ${z} ${peak + k} V ${T - f} Q ${z} ${T} ${z + f} ${T} ` +
            `H ${R - R0} Q ${R} ${T} ${R} ${T + R0} ` +
            `V ${B - R0} Q ${R} ${B} ${R - R0} ${B} H ${L + R0} Q ${L} ${B} ${L} ${B - R0} Z`
        const inner =
            `M ${l} ${t + r0} V ${b - r0} Q ${l} ${b} ${l + r0} ${b} H ${rr - r0} ` +
            `Q ${rr} ${b} ${rr} ${b - r0} V ${t + r0} Q ${rr} ${t} ${rr - r0} ${t} H ${l + r0} ` +
            `Q ${l} ${t} ${l} ${t + r0} Z`
        return {
            path: `${outer} ${inner}`,
            fold: undefined,
            at: { x, y: (peak + t) / 2 },
            size: r * 0.95
        }
    })
    const size = $derived(drawn.size)
</script>

<g class="space-letter" aria-hidden="true">
    <path class="shape" d={drawn.path} fill-rule="evenodd"></path>
    {#if drawn.fold}<path class="fold" d={drawn.fold}></path>{/if}
    <!-- Upright and unsquashed whatever the card's turn and the table's tilt. Centred on the
         alphabetic baseline with a shift in user units, as WebKit misplaces a central baseline
         (docs/phone-rendering.md). -->
    <g transform="translate({drawn.at.x} {drawn.at.y}) rotate({-turn}) scale(1 {1 / tilt})">
        <text y={size * 0.35} font-size={size}>{letter}</text>
    </g>
</g>

<style>
    .shape {
        fill: var(--ct-mark);
    }

    .fold {
        fill: none;
        stroke: rgb(8 18 28 / 0.45);
        stroke-width: 2;
    }

    text {
        fill: #08121c;
        font-family: inherit;
        font-weight: 700;
        text-anchor: middle;
    }

    .space-letter {
        pointer-events: none;
    }
</style>
