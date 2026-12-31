<script lang="ts">
    // The coloured frame round a card or a pile that can be tapped or is chosen, filling a box the
    // size and shape of the card (or set in from its parent by --ring-inset). It is drawn as a
    // line on the card's edge rather than as a CSS outline, which Chromium moves to whole pixels,
    // leaving the table showing between it and a tilted card. `cover` is how much of the card it
    // lies over, as a share of the card's width: as far as a face's dark edge line reaches in,
    // which would otherwise show between the two, and hardly at all on a back, whose pale border
    // parts the frame from the picture. Its colour and width are --ring-color and --ring-width.
    let { cover = 0.0055 }: { cover?: number } = $props()
</script>

<span class="card-ring" style:--cover="{cover * 100}cqw" aria-hidden="true">
    <svg><rect></rect></svg>
</span>

<style>
    /* Not "ring": Tailwind's class of that name draws a shadow round the element. */
    .card-ring {
        position: absolute;
        inset: var(--ring-inset, 0);
        container-type: size;
        pointer-events: none;
    }

    svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        overflow: visible;
    }

    /* The line's middle lies half its whole width, less what is on the card, outside the edge; the
       card's corners are 6% of its width (CardDrawing). */
    rect {
        --line: calc(var(--ring-width, 2px) + var(--cover));
        --out: calc(var(--line) / 2 - var(--cover));
        x: calc(-1 * var(--out));
        y: calc(-1 * var(--out));
        width: calc(100% + 2 * var(--out));
        height: calc(100% + 2 * var(--out));
        rx: calc(6cqw + var(--out));
        fill: none;
        stroke: var(--ring-color, var(--ct-mark));
        stroke-width: var(--line);
    }
</style>
