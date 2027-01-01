<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { SVGAttributes } from 'svelte/elements'
    import { TagPad, TagType, tagLayout, type TagFrom } from '$lib/utils/parchmentTag.js'

    let {
        label,
        count,
        picture,
        pictureSize = 0,
        full = false,
        from = 'middle',
        ...rest
    }: {
        label: string
        count?: number
        picture?: Snippet
        pictureSize?: number
        full?: boolean
        from?: TagFrom
    } & SVGAttributes<SVGGElement> = $props()

    let layout = $derived(
        tagLayout({
            ...(count === undefined ? {} : { count }),
            ...(picture ? { picture: pictureSize } : {}),
            from
        })
    )
    let left = $derived(layout.box.x)
    let width = $derived(layout.box.width)
    let height = $derived(layout.box.height)
</script>

<g role="img" aria-label={label} data-full={full ? '' : undefined} {...rest}>
    <rect
        x={left + 1}
        y={-height / 2 + 1.5}
        {width}
        {height}
        rx="6"
        fill="var(--feudum-halo)"
        fill-opacity="0.3"
    ></rect>
    <rect
        x={left}
        y={-height / 2}
        {width}
        {height}
        rx="6"
        fill="var(--feudum-parchment)"
        stroke={full ? 'var(--feudum-print-gold)' : 'var(--feudum-ink)'}
        stroke-opacity={full ? undefined : 0.55}
        stroke-width={full ? 2.6 : 1}
    ></rect>
    {#if count !== undefined}
        <text
            x={layout.numberAt}
            y={TagType.baseline}
            text-anchor="middle"
            font-size={TagType.font}
            font-weight="700"
            style:font-family="var(--feudum-font-title)"
            fill="var(--feudum-ink)"
            data-tag-number>{count}</text
        >
    {/if}
    {#if picture}
        <g transform="translate({left + TagPad + pictureSize / 2} 0)">{@render picture()}</g>
    {/if}
</g>
