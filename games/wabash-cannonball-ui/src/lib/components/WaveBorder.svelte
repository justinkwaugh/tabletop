<script lang="ts">
    // The engraved border round the map's frame: overlapping thin waves in pale gold on the
    // table's green, one band per edge. Each edge is its own small SVG whose pattern starts at
    // the edge's own corner, so the waves meet every edge whole whatever the frame's size.
    const uid = $props.id()

    // One period of the waves along a band 12 px deep: a chain of short waves, both ways, and two
    // long waves across it.
    const WAVES = [
        'M0 6 Q3 1 6 6 T12 6 T18 6 T24 6',
        'M0 6 Q3 11 6 6 T12 6 T18 6 T24 6',
        'M0 6 Q6 -2 12 6 T24 6',
        'M0 6 Q6 14 12 6 T24 6'
    ]

    // Top and bottom run their waves across; the sides run them down, the pattern turned.
    const EDGES: readonly { side: string; across: boolean }[] = [
        { side: 'top', across: true },
        { side: 'bottom', across: true },
        { side: 'left', across: false },
        { side: 'right', across: false }
    ]
</script>

{#each EDGES as edge (edge.side)}
    <svg class="wave {edge.side}" aria-hidden="true">
        <defs>
            <pattern
                id="{uid}-{edge.side}"
                width="24"
                height="12"
                patternUnits="userSpaceOnUse"
                patternTransform={edge.across ? undefined : 'rotate(90)'}
            >
                <rect width="24" height="12" fill="var(--wc-table)"></rect>
                {#each WAVES as wave (wave)}
                    <path d={wave} fill="none" stroke="var(--wc-wave)" stroke-width="0.6"></path>
                {/each}
            </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#{uid}-{edge.side})"></rect>
    </svg>
{/each}

<style>
    .wave {
        position: absolute;
        pointer-events: none;
    }

    .top,
    .bottom {
        left: 0;
        width: 100%;
        height: 12px;
    }

    .top {
        top: 0;
    }

    .bottom {
        bottom: 0;
    }

    .left,
    .right {
        top: 12px;
        bottom: 12px;
        width: 12px;
        height: calc(100% - 24px);
    }

    .left {
        left: 0;
    }

    .right {
        right: 0;
    }
</style>
