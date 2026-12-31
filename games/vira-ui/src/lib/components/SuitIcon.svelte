<script lang="ts">
    import { Suit } from '@tabletop/vira'

    // The suit signs, drawn flat so many can sit on the table at little cost.
    let { suit }: { suit: Suit } = $props()
</script>

<svg class="suit" viewBox="0 0 24 24" aria-hidden="true">
    {#if suit === Suit.Clubs}
        <g fill="#1f1d1a">
            <circle cx="12" cy="7" r="4.6"></circle>
            <circle cx="6.9" cy="13.6" r="4.6"></circle>
            <circle cx="17.1" cy="13.6" r="4.6"></circle>
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M11 12 L8.8 22 H15.2 L13 12 Z"></path>
        </g>
    {:else if suit === Suit.Spades}
        <path
            d="M12 2 C5 8 2.5 11 2.5 14 C2.5 16.6 4.6 18.4 7 18.4 C8.8 18.4 10.4 17.4 11.2 16 C10.9 18.6 10 20.6 8.5 22 H15.5 C14 20.6 13.1 18.6 12.8 16 C13.6 17.4 15.2 18.4 17 18.4 C19.4 18.4 21.5 16.6 21.5 14 C21.5 11 19 8 12 2 Z"
            fill="#1f1d1a"
        ></path>
    {:else if suit === Suit.Hearts}
        <path
            d="M12 21.5 C5 15.8 2 12.2 2 8.2 C2 5.2 4.4 3 7.2 3 C9.2 3 11 4.2 12 6 C13 4.2 14.8 3 16.8 3 C19.6 3 22 5.2 22 8.2 C22 12.2 19 15.8 12 21.5 Z"
            fill="#c0392b"
        ></path>
    {:else}
        <path d="M12 2 L20 12 L12 22 L4 12 Z" fill="#c0392b"></path>
    {/if}
</svg>

<style>
    .suit {
        display: block;
        width: 100%;
        height: 100%;
    }
</style>
