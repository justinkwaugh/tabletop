<script lang="ts">
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import type { SulfurToken } from '$lib/model/bottomHand.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import TwoCardsBadge from './TwoCardsBadge.svelte'

    /** R-3.3 */
    let { token, size, flash }: { token: SulfurToken; size: number; flash: boolean } = $props()

    const gameSession = getGameSession()
</script>

<button
    type="button"
    class="sulfur relative flex items-center justify-center rounded-full"
    class:on={token.on}
    class:greyed={token.greyed}
    class:flash
    style:width="{Math.max(44, size)}px"
    style:height="{Math.max(44, size)}px"
    aria-label={token.on ? 'Take the sulfur off the pouch' : 'Put the sulfur on the pouch'}
    aria-pressed={token.on}
    aria-disabled={token.greyed}
    {@attach gameSession.handAnimator.sulfur}
    data-sulfur-token={token.on ? 'on' : token.greyed ? 'greyed' : 'off'}
    onclick={() => gameSession.pressSulfur()}
>
    <span class="piece relative block" style:width="{size}px" style:height="{size}px">
        <GoodToken good="sulfur" {size} />
    </span>
    <span class="badge absolute" aria-hidden="true">
        <TwoCardsBadge size={Math.round(size * 0.55)} />
    </span>
    {#if token.on}
        <span class="tick absolute" aria-hidden="true" data-tick>
            <svg viewBox="0 0 16 16" width="16" height="16">
                <circle cx="8" cy="8" r="8" fill="var(--feudum-accent)"></circle>
                <path
                    d="M4.5 8.5 L7 11 L11.5 5.5"
                    fill="none"
                    stroke="var(--feudum-ink)"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                ></path>
            </svg>
        </span>
    {/if}
</button>

<style>
    .sulfur {
        border: 2px solid transparent;
    }

    .on {
        border-color: var(--feudum-accent);
    }

    .greyed .piece::after {
        position: absolute;
        inset: 0;
        border-radius: 50%;
        background-color: color-mix(in srgb, var(--feudum-surface) 65%, transparent);
        content: '';
    }

    .greyed {
        border-color: var(--feudum-text-muted);
        cursor: not-allowed;
    }

    .badge {
        right: -2px;
        bottom: -2px;
    }

    .tick {
        top: -4px;
        right: -4px;
    }

    .flash {
        animation: sulfur-flash 0.6s steps(2, jump-none) 1;
    }

    @keyframes sulfur-flash {
        0%,
        100% {
            border-color: var(--feudum-danger);
        }
        50% {
            border-color: transparent;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .flash {
            animation: none;
            border-color: var(--feudum-danger);
        }
    }
</style>
