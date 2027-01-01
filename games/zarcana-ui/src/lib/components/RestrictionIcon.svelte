<script lang="ts">
    import type { Restrictions } from '@tabletop/zarcana'
    import { ICON_LINE, type IconShape, RESTRICTION_ICONS } from '$lib/board/restrictionIcons.js'
    import { restrictionWords } from '$lib/model/names.js'

    // One of the rulebook's restriction icons, light on the table's dark panels where the rulebook
    // prints it black on pale: `size` is how tall the tallest of them stands.
    let { kind, size = 20 }: { kind: keyof Restrictions; size?: number } = $props()

    const TALLEST = 44
    const icon = $derived(RESTRICTION_ICONS[kind])
    const shapes: readonly IconShape[] = $derived(icon.shapes)
    const words = $derived(restrictionWords([kind])[0])
</script>

<svg
    viewBox="0 0 {icon.width} {icon.height}"
    width={(icon.width / TALLEST) * size}
    height={(icon.height / TALLEST) * size}
    role="img"
    aria-label={words}
>
    <title>{words}</title>
    {#each shapes as { d, fill, stroke }, index (index)}
        <path {d} class="fill-{fill ?? 'none'} stroke-{stroke ?? 'none'}" stroke-width={ICON_LINE}
        ></path>
    {/each}
</svg>

<style>
    svg {
        flex-shrink: 0;
        overflow: visible;
        stroke-linejoin: round;
        stroke-linecap: round;
    }

    .fill-none {
        fill: none;
    }

    .fill-ink {
        fill: var(--ct-ink);
    }

    .fill-paper {
        fill: var(--ct-panel);
    }

    .stroke-ink {
        stroke: var(--ct-ink);
    }

    .stroke-paper,
    .stroke-edge {
        stroke: var(--ct-panel);
    }

    .stroke-edge {
        stroke-width: 0.9;
    }
</style>
