<script lang="ts">
    import KrudBarrel from '$lib/components/pieces/KrudBarrel.svelte'
    import SealFace from '$lib/components/pieces/SealFace.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import VesselToken from '$lib/components/pieces/VesselToken.svelte'
    import WritFace from '$lib/components/pieces/WritFace.svelte'
    import type { PairReward } from '$lib/model/guildPair.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import FeastBarrel from './FeastBarrel.svelte'

    let { reward, paint }: { reward: PairReward; paint: SeatPaint | undefined } = $props()

    const Piece = 18
    const WritWidth = 13

    const range = (low: number, high: number) => (low === high ? `${high}` : `${low}–${high}`)
</script>

<span
    class="reward"
    class:reached={reward.reached}
    role="img"
    aria-label={reward.label}
    data-pair-reward={reward.reached ? 'reached' : 'none'}
>
    {#each reward.pieces as piece, index (index)}
        <span
            class="part"
            class:feast={piece.kind === 'feast'}
            aria-hidden="true"
            data-reward-piece={piece.kind}
        >
            {#if piece.kind === 'lines'}
                <svg viewBox="0 0 18 18" width={Piece} height={Piece} data-line-icon>
                    <rect x="1" y="7" width="16" height="4" rx="2" fill="currentColor"></rect>
                    <circle cx="4" cy="9" r="1.2" fill="var(--feudum-surface-raised)"></circle>
                    <circle cx="9" cy="9" r="1.2" fill="var(--feudum-surface-raised)"></circle>
                    <circle cx="14" cy="9" r="1.2" fill="var(--feudum-surface-raised)"></circle>
                </svg>
                <span data-reward-count>{range(piece.low ?? piece.count, piece.count)}</span>
            {:else if piece.kind === 'invention'}
                {#if piece.invention === 'krud-barrel'}
                    <KrudBarrel size={Piece} />
                {:else}
                    <VesselToken vessel={piece.invention} size={Piece + 6} />
                {/if}
            {:else if piece.kind === 'rosary'}
                <SealFace faceShown size={Piece} />
                <span data-reward-count>{range(piece.low, piece.high)}</span>
            {:else if piece.kind === 'vp'}
                {#if paint}
                    <SeatToken kind="disc" {paint} size={Piece} />
                {/if}
                <span data-reward-vp>+{range(piece.low, piece.high)}</span>
            {:else if piece.kind === 'writ'}
                <WritFace faceShown={false} width={WritWidth} />
                <span data-reward-count>+{range(piece.low, piece.high)}</span>
            {:else if piece.kind === 'feast'}
                <FeastBarrel {paint} size={Piece} />
                <span data-reward-vp>+{piece.vp}</span>
            {:else if paint}
                <SeatToken kind="reeve" {paint} size={Piece} />
                <span data-reward-count>+{piece.count}</span>
            {/if}
        </span>
    {/each}
</span>

<style>
    .reward {
        display: inline-flex;
        gap: 8px;
        align-items: center;
        padding: 2px 10px;
        border: 2px solid var(--feudum-frame);
        border-radius: 999px;
        background: var(--feudum-surface-raised);
        color: var(--feudum-text-muted);
        font-size: 13px;
        font-weight: 700;
        line-height: 1;
        white-space: nowrap;
    }

    .reward.reached {
        border-color: var(--feudum-accent);
        color: var(--feudum-text);
    }

    .part {
        display: inline-flex;
        gap: 3px;
        align-items: center;
    }

    /* R-3.16-H2 The feast's vp are scored whatever the function reaches. */
    .part.feast {
        margin-block: -2px;
        padding: 0 6px 0 2px;
        border: 2px solid var(--feudum-accent);
        border-radius: 999px;
        color: var(--feudum-text);
    }
</style>
