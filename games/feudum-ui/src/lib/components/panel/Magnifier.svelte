<script lang="ts">
    import Enlargeable from '$lib/components/table/Enlargeable.svelte'
    import type { EnlargedFace } from '$lib/model/tableLayers.svelte.js'

    let {
        label,
        face,
        small = false,
        foot = false,
        among,
        key
    }: {
        label: string
        face: () => EnlargedFace
        small?: boolean
        foot?: boolean
        among?: object
        key?: string
    } = $props()
</script>

<div class={foot ? 'foot' : 'corner absolute right-0.5 bottom-0.5'} class:small>
    <Enlargeable tag="div" {label} {face} {among} {key}>
        <span
            class="flex h-5 w-5 items-center justify-center rounded-full border border-feudum-frame bg-feudum-surface-raised text-feudum-text"
        >
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.6"
                ></circle>
                <line x1="10.4" y1="10.4" x2="14" y2="14" stroke="currentColor" stroke-width="1.6"
                ></line>
            </svg>
        </span>
    </Enlargeable>
</div>

<style>
    .foot {
        --past: var(--magnifier-past, 21px);
        position: absolute;
        bottom: calc(var(--past) * -1);
        left: 0;
    }

    .foot :global([data-enlarge]) {
        display: flex;
        width: 44px;
        height: 44px;
        align-items: flex-end;
        padding: 0 0 max(3px, calc(var(--past) + 3px)) 3px;
    }

    .foot span {
        width: 26px;
        height: 26px;
    }

    .foot svg {
        width: 60%;
        height: 60%;
    }

    @media (pointer: coarse) {
        .corner :global([data-enlarge]) {
            display: flex;
            align-items: center;
            justify-content: center;
            min-width: 44px;
            min-height: 44px;
            margin: -12px;
        }
    }

    @media (width < 40rem), (max-height: 520px) and (orientation: landscape) {
        .corner.small {
            right: auto;
            bottom: var(--magnifier-foot, 2px);
            left: 50%;
            transform: translateX(-50%);
        }

        .corner:not(.small) {
            top: max(44px, calc(100% - 44px));
            right: 0;
            bottom: -12px;
            left: 0;
        }

        .corner:not(.small)::before {
            position: absolute;
            inset: 0 0 12px;
            border-radius: 0 0 6px 6px;
            background-color: var(--feudum-surface-raised);
            content: '';
            opacity: 0.45;
            pointer-events: none;
        }

        .corner:not(.small) :global([data-enlarge]) {
            position: relative;
            display: flex;
            align-items: flex-end;
            justify-content: center;
            height: 100%;
            margin: 0;
            padding-bottom: 14px;
        }
    }
</style>
