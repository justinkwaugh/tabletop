<script lang="ts">
    import type { Snippet } from 'svelte'
    import { PickedRise, type PickLook } from '$lib/model/pickLook.js'

    /**
     * The motion is a class on these wrappers, so the node an animator moves and the piece's own
     * art keep their transforms.
     */
    let {
        look,
        shadow,
        ringOnly = false,
        children
    }: {
        look: PickLook | undefined
        shadow?: { readonly width: number; readonly height: number; readonly corner: number }
        ringOnly?: boolean
        children: Snippet
    } = $props()

    const ShadowOpacity = 0.45
</script>

<g class:shake={look?.refused} data-pick-shake={look?.refused ? true : undefined}>
    {#if look?.raised && shadow}
        <rect
            x={-shadow.width / 2}
            y={-shadow.height / 2}
            width={shadow.width}
            height={shadow.height}
            rx={shadow.corner}
            fill="var(--feudum-halo)"
            fill-opacity={ShadowOpacity}
            data-pick-shadow
        ></rect>
    {/if}
    <g
        class:raised={look?.raised}
        class:ring-only={ringOnly}
        style:--rise="{-PickedRise}px"
        data-pick-raised={look?.raised ? true : undefined}
    >
        {@render children()}
    </g>
</g>

<style>
    .raised {
        transform: translateY(var(--rise));
    }

    .raised.ring-only {
        transform: translateY(-4px);
    }

    .shake {
        animation: refused-shake 0.4s ease-in-out;
    }

    @keyframes refused-shake {
        0%,
        100% {
            transform: translateX(0);
        }
        20% {
            transform: translateX(-20px);
        }
        40% {
            transform: translateX(20px);
        }
        60% {
            transform: translateX(-14px);
        }
        80% {
            transform: translateX(9px);
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .shake {
            animation: none;
        }
    }
</style>
