<script lang="ts" generics="Group extends AskGroup">
    import { onDestroy, untrack, type Snippet } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import type { BoundingBox } from '@tabletop/common'
    import type { ViewPlacer } from '$lib/animators/viewPlacer.svelte.js'
    import { isTab, type AskGround, type AskGroup, type AskStand } from '$lib/model/askTabs.js'
    import { followTable } from '$lib/utils/tableView.js'
    import PopupTail from './PopupTail.svelte'

    let {
        ground,
        viewport,
        covered,
        placer,
        asks,
        mark,
        rows
    }: {
        ground: AskGround<Group>
        viewport: HTMLElement
        covered?: () => BoundingBox | undefined
        placer: ViewPlacer<AskGround<Group>, AskStand<Group>>
        asks: (groups: readonly Group[]) => boolean
        mark: (groups: readonly Group[]) => Readonly<Record<`data-${string}`, string>>
        rows: Snippet<[Group, boolean]>
    } = $props()

    const follow: Attachment = () => {
        const taken = covered?.()
        const now = taken ? { ...ground, covered: taken } : ground
        return untrack(() => followTable(viewport, (view) => placer.see(now, view)))
    }
    onDestroy(() => placer.leave())

    let standing = $derived((placer.stand ?? []).filter(({ groups }) => asks(groups)))
</script>

<div class="contents" {@attach follow}>
    {#each standing as { groups, box, tails } (groups[0].spaceId)}
        <div
            class="stand"
            style:transform="translate({box.x}px, {box.y}px)"
            style:width="{box.width}px"
            style:height="{box.height}px"
            style:--cell="{ground.sizes.cell}px"
            style:--gap="{ground.sizes.gap}px"
            style:--pad="{ground.sizes.pad}px"
            style:--rim="{ground.sizes.rim}px"
            style:--line="{ground.sizes.line}px"
            {...mark(groups)}
        >
            <div class="panel">
                {#each groups as group, index (group.spaceId)}
                    {#if index > 0}
                        <div class="between" data-ask-line></div>
                    {/if}
                    {@render rows(group, isTab(groups))}
                {/each}
            </div>
            {#each tails as tail, index (index)}
                <PopupTail {tail} />
            {/each}
        </div>
    {/each}
</div>

<style>
    .stand {
        position: absolute;
        top: 0;
        left: 0;
    }

    .panel {
        display: flex;
        flex-direction: column;
        gap: var(--gap);
        width: 100%;
        height: 100%;
        padding: var(--pad);
        border: var(--rim) solid var(--feudum-accent);
        border-radius: 12px;
        background: var(--feudum-surface-raised);
        box-shadow: 0 3px 12px rgb(0 0 0 / 60%);
    }

    .between {
        height: calc(var(--line) - 2 * var(--gap));
        background: linear-gradient(var(--feudum-frame) 0 0) center / 100% 1px no-repeat;
    }
</style>
