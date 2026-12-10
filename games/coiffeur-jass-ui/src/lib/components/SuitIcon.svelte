<script lang="ts">
    import { Suit } from '@tabletop/coiffeur-jass'
    import type { CardStyle } from '$lib/utils/cardFaces.js'

    // The suit signs, Swiss or French, drawn flat so many can sit on the table at little cost.
    let { suit, style }: { suit: Suit; style: CardStyle } = $props()
</script>

<svg class="suit" viewBox="0 0 24 24" aria-hidden="true">
    {#if style === 'french'}
        {#if suit === Suit.Acorns}
            <g fill="#1f1d1a">
                <circle cx="12" cy="7" r="4.6" />
                <circle cx="6.9" cy="13.6" r="4.6" />
                <circle cx="17.1" cy="13.6" r="4.6" />
                <circle cx="12" cy="12" r="3" />
                <path d="M11 12 L8.8 22 H15.2 L13 12 Z" />
            </g>
        {:else if suit === Suit.Shields}
            <path
                d="M12 2 C5 8 2.5 11 2.5 14 C2.5 16.6 4.6 18.4 7 18.4 C8.8 18.4 10.4 17.4 11.2 16 C10.9 18.6 10 20.6 8.5 22 H15.5 C14 20.6 13.1 18.6 12.8 16 C13.6 17.4 15.2 18.4 17 18.4 C19.4 18.4 21.5 16.6 21.5 14 C21.5 11 19 8 12 2 Z"
                fill="#1f1d1a"
            />
        {:else if suit === Suit.Roses}
            <path
                d="M12 21.5 C5 15.8 2 12.2 2 8.2 C2 5.2 4.4 3 7.2 3 C9.2 3 11 4.2 12 6 C13 4.2 14.8 3 16.8 3 C19.6 3 22 5.2 22 8.2 C22 12.2 19 15.8 12 21.5 Z"
                fill="#c0392b"
            />
        {:else}
            <path d="M12 2 L20 12 L12 22 L4 12 Z" fill="#c0392b" />
        {/if}
    {:else if suit === Suit.Acorns}
        <rect x="11.1" y="1.5" width="1.8" height="4" rx="0.9" fill="#5a3410" />
        <ellipse cx="12" cy="15.5" rx="5.6" ry="7" fill="#c07a2e" stroke="#5a3410" />
        <path d="M5 11.5 Q12 2.5 19 11.5 Z" fill="#6b4218" stroke="#3d240a" />
        <path d="M7.5 9.5 H16.5 M9 7.5 H15" stroke="#3d240a" stroke-width="0.8" />
    {:else if suit === Suit.Shields}
        <path d="M4 3 H20 V12 Q20 19 12 22.5 Q4 19 4 12 Z" fill="#f2c94c" stroke="#2b2620" />
        <path d="M4 3 H20 V9 H4 Z" fill="#2b2620" />
        <path d="M12 9 V22" stroke="#b8322a" stroke-width="2.2" />
    {:else if suit === Suit.Roses}
        <circle cx="12" cy="5.8" r="4.4" fill="#c0392b" />
        <circle cx="18" cy="10.2" r="4.4" fill="#c0392b" />
        <circle cx="15.7" cy="17.3" r="4.4" fill="#c0392b" />
        <circle cx="8.3" cy="17.3" r="4.4" fill="#c0392b" />
        <circle cx="6" cy="10.2" r="4.4" fill="#c0392b" />
        <circle cx="12" cy="12.4" r="4.2" fill="#f2c94c" stroke="#8a2a1f" />
        <circle cx="12" cy="12.4" r="1.6" fill="#8a2a1f" />
    {:else}
        <circle cx="12" cy="3.6" r="2" fill="none" stroke="#7a5a10" stroke-width="1.4" />
        <circle cx="12" cy="13.5" r="8.4" fill="#e0b030" stroke="#7a5a10" />
        <path d="M4.2 12.5 H19.8" stroke="#7a5a10" stroke-width="1.4" />
        <circle cx="12" cy="17.6" r="1.5" fill="#7a5a10" />
        <path d="M12 17.6 V21.5" stroke="#7a5a10" stroke-width="1.2" />
    {/if}
</svg>

<style>
    .suit {
        display: block;
        width: 100%;
        height: 100%;
    }
</style>
