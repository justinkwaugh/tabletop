<script lang="ts">
    import { mapHex } from '@tabletop/wabash-cannonball'
    import { hexCenter, hexPoints } from '$lib/utils/boardGeometry.js'
    import type { Tagged } from '$lib/utils/mapTags.svelte.js'
    import { NAME_TAG, nameTagLayout } from '$lib/utils/nameTag.js'

    // The city whose name tag shows, if any. Drawn over everything and taking no pointer, so it
    // never blocks a pick; hidden from screen readers, which read the hex's own name.
    let { tagged }: { tagged: Tagged | undefined } = $props()

    const tag = $derived.by(() => {
        if (!tagged) return undefined
        const hex = mapHex(tagged.hexId)
        const center = hexCenter(hex)
        const name = hex.name ?? ''
        return { name, points: hexPoints(center), ...nameTagLayout(name, center, tagged.view) }
    })
</script>

{#if tag}
    <g class="name-layer" pointer-events="none">
        <polygon
            class="name-ring"
            points={tag.points}
            fill="none"
            stroke="var(--wc-gold)"
            stroke-width="2.4"
        ></polygon>
        <g class="name-tag" aria-hidden="true">
            <path d={tag.path} fill="var(--wc-panel)" stroke="var(--wc-rule)" stroke-width="1.2"
            ></path>
            <text
                x={tag.textX}
                y={tag.textY}
                font-size={NAME_TAG.size}
                text-anchor="middle"
                fill="var(--wc-ink)">{tag.name}</text
            >
        </g>
    </g>
{/if}
