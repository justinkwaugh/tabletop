<script lang="ts">
    // A heading over a block in a pane of its own (the railroads; on a phone, the tracks too).
    let { title }: { title: string } = $props()
</script>

<h2 class="title">{title}</h2>

<style>
    /* The heading reads like the turn line over the game column, and lines up with it. */
    .title {
        display: flex;
        flex: none;
        align-items: center;
        height: 40px;
        padding: 0 6px;
        color: var(--wc-on-table);
        font-family: var(--wc-font-display);
        font-size: 17px;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
    }

    @media (max-width: 639px) {
        .title {
            height: 36px;
            font-size: 14px;
        }
    }
</style>
