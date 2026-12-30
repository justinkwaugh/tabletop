<script lang="ts">
    import { assetUrl, weaponAsset } from '$lib/art/assetMap.js'
    import type { WeaponKind } from '$lib/model/fightTally.js'
    import PieceFrame from './PieceFrame.svelte'

    /**
     * R-4.4.2 The sword and longsword are cut from the writ's art; the bow and crossbow, and either
     * sword without its file, are drawn.
     */
    let {
        weapon,
        size = 24,
        x,
        y,
        mirrored = false
    }: {
        weapon: WeaponKind
        size?: number
        x?: number
        y?: number
        mirrored?: boolean
    } = $props()

    let url = $derived(
        weapon === 'sword' || weapon === 'longsword' ? assetUrl(weaponAsset(weapon)) : undefined
    )
    /** The longsword's blade runs further from the guard. */
    let tip = $derived(weapon === 'longsword' ? 1 : 4)
</script>

<g transform={mirrored ? `translate(${2 * (x ?? 0) + size} 0) scale(-1 1)` : undefined}>
    <PieceFrame label={weapon} {url} width={size} height={size} viewBox="0 0 24 24" {x} {y}>
        {#if weapon === 'sword' || weapon === 'longsword'}
            <path
                d="M {23 - tip} {tip - 1} L {24 - tip} {tip + 1} L 9.5 15.6 L 8.4 14.5 Z"
                fill="var(--feudum-good-iron)"
                stroke="var(--feudum-map-ink)"
                stroke-width="0.8"
                stroke-linejoin="round"
            ></path>
            <path
                d="M 5.5 12.5 L 11.5 18.5"
                stroke="var(--feudum-gilt)"
                stroke-width="2.2"
                stroke-linecap="round"
            ></path>
            <path
                d="M 8 16 L 3.6 20.4"
                stroke="var(--feudum-wood-dark)"
                stroke-width="2.4"
                stroke-linecap="round"
            ></path>
            <circle cx="2.8" cy="21.2" r="1.5" fill="var(--feudum-gilt)"></circle>
        {:else if weapon === 'bow'}
            <path
                d="M 5 2.5 Q 22 4 21.5 19"
                fill="none"
                stroke="var(--feudum-wood-dark)"
                stroke-width="2.4"
                stroke-linecap="round"
            ></path>
            <path d="M 5 2.5 L 21.5 19" stroke="var(--feudum-ink)" stroke-width="0.9"></path>
            <path
                d="M 3 21 L 17 7"
                stroke="var(--feudum-good-iron)"
                stroke-width="1.4"
                stroke-linecap="round"
            ></path>
        {:else}
            <path
                d="M 4 20 L 18 6"
                stroke="var(--feudum-wood-dark)"
                stroke-width="3"
                stroke-linecap="round"
            ></path>
            <path
                d="M 9 3.5 Q 18 9 20.5 15"
                fill="none"
                stroke="var(--feudum-wood-piece)"
                stroke-width="2.4"
                stroke-linecap="round"
            ></path>
            <path d="M 9 3.5 L 20.5 15" stroke="var(--feudum-ink)" stroke-width="0.9"></path>
        {/if}
    </PieceFrame>
</g>
