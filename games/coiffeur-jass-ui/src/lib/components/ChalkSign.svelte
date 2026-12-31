<script lang="ts">
    import { Suit } from '@tabletop/coiffeur-jass'
    import type { CardStyle } from '$lib/utils/cardFaces.js'

    // A suit sign as it is chalked on a slate: the card's own sign in outline, Swiss or French.
    let { suit, style }: { suit: Suit; style: CardStyle } = $props()

    const SwissSigns: Readonly<Record<Suit, string>> = {
        [Suit.Acorns]:
            'M5.6 13.4V5.3C5.6 3.2 7.1 2.6 9.4 2.4C10.7 2.3 11.2 1.9 12 1.1C12.8 1.9 13.3 2.3 14.6 2.4C16.9 2.6 18.4 3.2 18.4 5.3V13.4M5 13.3C8 14.1 16 14.1 19 13.3C19.9 17.6 17.3 22.3 12 22.3S4.1 17.6 5 13.3Z',
        [Suit.Shields]: 'M3.4 2.3H20.6V15.8L12 22.5L3.4 15.8ZM3.4 5L18 17.8M6.9 2.3L20.6 14.4',
        [Suit.Roses]:
            'M12 9.3A2.7 2.7 0 1 0 12 14.7A2.7 2.7 0 1 0 12 9.3ZM12.5 8.8L13.2 4.6C13.8 1.9 15.8 1.7 17.4 2.6C19 3.6 19.8 5.4 17.8 7.3L14.5 10M15 10.8L19 9.3C21.6 8.5 22.8 10.1 22.8 12C22.8 13.9 21.6 15.5 19 14.7L15 13.2M14.5 14L17.8 16.7C19.8 18.6 19 20.4 17.4 21.4C15.8 22.3 13.8 22.1 13.2 19.4L12.5 15.2M11.5 15.2L10.8 19.4C10.2 22.1 8.2 22.3 6.6 21.4C5 20.4 4.2 18.6 6.2 16.7L9.5 14M9 13.2L5 14.7C2.4 15.5 1.2 13.9 1.2 12C1.2 10.1 2.4 8.5 5 9.3L9 10.8M9.5 10L6.2 7.3C4.2 5.4 5 3.6 6.6 2.6C8.2 1.7 10.2 1.9 10.8 4.6L11.5 8.8',
        [Suit.Bells]:
            'M12.6 1.8A9.6 9.6 0 1 0 12.6 21A9.6 9.6 0 1 0 12.6 1.8ZM5.5 4.9L21 16.1M3.4 8.6L18.2 19.2M4.2 18A2.1 2.1 0 1 0 6.3 20.1'
    }

    const Signs: Readonly<Record<CardStyle, Readonly<Record<Suit, string>>>> = {
        swiss: SwissSigns,
        swiss1850: SwissSigns,
        french: {
            [Suit.Acorns]:
                'M9.4 10.4A4.4 4.4 0 1 1 14.6 10.4A4.4 4.4 0 1 1 13 15.6L14.8 21.5H9.2L11 15.6A4.4 4.4 0 1 1 9.4 10.4Z',
            [Suit.Shields]:
                'M12 2.5C6 8 3.5 10.8 3.5 13.8C3.5 18 9 18.8 11.2 15.8L9 21.5H15L12.8 15.8C15 18.8 20.5 18 20.5 13.8C20.5 10.8 18 8 12 2.5Z',
            [Suit.Roses]:
                'M12 21C5.5 15.8 2.8 12.4 2.8 8.6C2.8 3.4 9.8 2.2 12 7C14.2 2.2 21.2 3.4 21.2 8.6C21.2 12.4 18.5 15.8 12 21Z',
            [Suit.Bells]: 'M12 2.5L19.5 12L12 21.5L4.5 12Z'
        }
    }

    // The finer strokes inside a Swiss sign.
    const Details: Readonly<Record<Suit, string>> = {
        [Suit.Acorns]:
            'M8 14.2L15.2 21.2M12.6 14.2L17.8 19.2M16 14.2L8.8 21.2M11.4 14.2L6.2 19.2M14.2 5C15.4 5.6 15.4 7 15.4 8V13',
        [Suit.Shields]: 'M16.4 4V8.2M14.3 6.1H18.5M7.8 12.6V16.8M5.7 14.7H9.9',
        [Suit.Roses]:
            'M14.5 7.7L16 5.1M17 12L20 12M14.5 16.3L16 18.9M9.5 16.3L8 18.9M7 12L4 12M9.5 7.7L8 5.1',
        [Suit.Bells]:
            'M17.6 3.8Q19.8 6 17.4 7.8M17.4 7.4A0.6 0.6 0 1 0 17.4 8.6A0.6 0.6 0 1 0 17.4 7.4'
    }
</script>

<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={Signs[style][suit]}></path>
    {#if style !== 'french'}
        <path class="detail" d={Details[suit]}></path>
    {/if}
</svg>

<style>
    svg {
        display: block;
        width: 1.35em;
        height: 1.35em;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.7;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .detail {
        stroke-width: 1.1;
    }
</style>
