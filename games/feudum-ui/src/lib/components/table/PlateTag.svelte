<script lang="ts">
    import { visualClientRect } from '@tabletop/frontend-components'
    import {
        TagFadeMs,
        TagRestMs,
        type PlateTag
    } from '$lib/animators/plateTallyAnimator.svelte.js'
    import { tagTop } from '$lib/utils/tagPlace.js'

    /** The cell's name carries the count, so a screen reader skips this. */
    let {
        tag,
        small = false,
        stays = false,
        close = false
    }: {
        tag: Pick<PlateTag, 'change'>
        small?: boolean
        stays?: boolean
        close?: boolean
    } = $props()

    let top: number | undefined = $state()

    function standClear(node: HTMLElement) {
        const cell = node.closest('[data-plate-cell]')
        if (!cell) {
            return
        }
        const others = [
            ...(node.closest('[data-own-plate]')?.querySelectorAll('[data-plate-number]') ?? [])
        ].filter((number) => !cell.contains(number))
        const table = node.closest('[data-game-ui]')
        top = tagTop(
            visualClientRect(cell),
            visualClientRect(node),
            others.map((number) => visualClientRect(number)),
            table ? visualClientRect(table).top : 0
        )
    }
</script>

<span
    class="tag"
    class:small
    class:stays
    class:close
    style:top={top === undefined ? undefined : `${top}px`}
    style:animation-delay={`${TagRestMs}ms`}
    style:animation-duration={`${TagFadeMs}ms`}
    aria-hidden="true"
    data-plate-tag={stays ? 'staged' : 'landed'}
    {@attach standClear}
>
    {tag.change > 0 ? '+' : '−'}{Math.abs(tag.change)}
</span>

<style>
    .tag {
        position: absolute;
        top: calc(100% + 4px);
        left: 50%;
        z-index: 1;
        transform: translateX(-50%);
        padding: 3px 9px;
        border: 2px solid var(--feudum-accent);
        border-radius: 999px;
        background: var(--feudum-primary);
        color: var(--feudum-accent-light);
        font:
            700 17px/1 system-ui,
            sans-serif;
        white-space: nowrap;
        pointer-events: none;
        animation-name: tag-fades;
        animation-timing-function: linear;
        animation-fill-mode: forwards;
    }

    .small {
        padding: 2px 3px;
        border-width: 1.5px;
        font-size: 13px;
    }

    @keyframes tag-fades {
        to {
            opacity: 0;
        }
    }

    .stays {
        animation: none;
    }

    .close {
        top: calc(100% - var(--tag-up, 0.5px));
        padding-block: var(--tag-pad, 2px);
        font-size: var(--tag-type, 13px);
    }

    @media (prefers-reduced-motion: reduce) {
        .tag {
            animation: none;
        }
    }
</style>
