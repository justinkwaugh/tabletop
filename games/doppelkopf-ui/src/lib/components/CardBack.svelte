<script lang="ts">
    import { CardBackArt } from '$lib/images/cards.js'
    import { CardAspect } from '$lib/utils/cardText.js'
</script>

<div class="back" style:--aspect={CardAspect} aria-label="Face-down card">
    <div class="face"><img src={CardBackArt} alt="" draggable="false" /></div>
</div>

<style>
    /* Its edge is a flat shape behind the face, as on the faces (Card.svelte). */
    .back {
        position: relative;
        width: var(--card-w, 80px);
        height: calc(var(--card-w, 80px) / var(--aspect));
    }

    .back::before {
        content: '';
        position: absolute;
        inset: 1px 0 -1px;
        border-radius: calc(var(--card-w, 80px) * 0.06);
        background: rgb(0 0 0 / 0.45);
    }

    .face {
        position: relative;
        width: 100%;
        height: 100%;
        box-sizing: border-box;
        overflow: hidden;
        border-radius: calc(var(--card-w, 80px) * 0.06);
        border: 1px solid #b9ae95;
        background: #fff;
    }

    img {
        display: block;
        width: 100%;
        height: 100%;
        user-select: none;
    }
</style>
