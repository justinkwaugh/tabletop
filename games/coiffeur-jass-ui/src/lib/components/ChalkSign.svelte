<script lang="ts">
    import { Suit } from '@tabletop/coiffeur-jass'
    import type { CardStyle } from '$lib/utils/cardFaces.js'

    // A suit sign as it is chalked on a slate: an outline, Swiss or French.
    let { suit, style }: { suit: Suit; style: CardStyle } = $props()

    const Signs: Readonly<Record<CardStyle, Readonly<Record<Suit, string>>>> = {
        swiss: {
            [Suit.Acorns]:
                'M5 10.5C5 6.5 8 4.6 12 4.6S19 6.5 19 10.5C17 12 7 12 5 10.5ZM6.6 11.6C6.6 16.5 9 19.6 12 22C15 19.6 17.4 16.5 17.4 11.6M12 4.6C12 3.2 12.6 2.2 13.8 1.6',
            [Suit.Shields]: 'M4.5 3.5H19.5V12Q19.5 18.5 12 22Q4.5 18.5 4.5 12ZM5 14L18.6 4',
            [Suit.Roses]:
                'M12 9.1A3.1 3.1 0 1 0 12 15.3A3.1 3.1 0 1 0 12 9.1ZM9.4 9.8C6.4 6.8 8.6 2.4 12 3.4C15.4 2.4 17.6 6.8 14.6 9.8C18.6 8.4 21.8 12 19.6 14.8C18.8 17.6 15.6 17.2 14.4 14.4C16.4 18.2 14.6 21.6 12 21C9.4 21.6 7.6 18.2 9.6 14.4C8.4 17.2 5.2 17.6 4.4 14.8C2.2 12 5.4 8.4 9.4 9.8',
            [Suit.Bells]:
                'M12 5A8 8 0 1 0 12 21A8 8 0 1 0 12 5ZM4.2 12.4Q12 15 19.8 12.4M12 16.6V20.8M10.4 5C9.4 2 14.6 2 13.6 5'
        },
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
</script>

<svg viewBox="0 0 24 24" aria-hidden="true"><path d={Signs[style][suit]}></path></svg>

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
</style>
