<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { Attachment } from 'svelte/attachments'

    // The group that moves has its origin at the piece's middle, so the piece scales about it.
    let {
        x,
        y,
        motion,
        children
    }: { x: number; y: number; motion?: Attachment<SVGGElement>; children: Snippet } = $props()
</script>

<g transform="translate({x} {y})">
    <g {@attach motion}>
        <g transform="translate({-x} {-y})">{@render children()}</g>
    </g>
</g>
