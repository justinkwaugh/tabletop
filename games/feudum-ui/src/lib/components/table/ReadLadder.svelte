<script lang="ts">
    import type { Point } from '@tabletop/common'
    import type { SeatLadder } from '$lib/model/charterLadder.js'
    import type { RulesNote } from '$lib/model/rulesText.js'
    import { CrownPath, StarPath } from '$lib/utils/pieceShapes.js'

    let {
        id,
        note,
        ladder,
        at,
        width,
        waits,
        onTall
    }: {
        id: string
        note: RulesNote
        ladder: SeatLadder
        at: Point | undefined
        width: number
        waits: boolean
        onTall: (height: number) => void
    } = $props()
</script>

<aside
    class="ladder"
    class:waits={waits || !at}
    style:left="{at?.x ?? 0}px"
    style:top="{at?.y ?? 0}px"
    style:width="{width}px"
    aria-hidden="true"
    data-read-ladder={ladder.ruled}
    bind:offsetHeight={null, onTall}
>
    <div class="words">
        <h2>{note.title}</h2>
        <div {id}>
            {#each note.lines as { term, text, spoken } (term)}
                <p>
                    {text}
                    <span class="sr-only">{spoken} {ladder.ruler} {ladder.ruled} of them.</span>
                </p>
            {/each}
        </div>
    </div>
    {#each ladder.rungs as { spaces, vp, lit } (spaces)}
        <span class="rung" class:lit data-rung={spaces} data-lit={lit ? '' : undefined}>
            <span class="count">{spaces}</span>
            <svg width="14" height="10" viewBox="0 0 20 14">
                <path
                    d="M1 7 H16 M11 2 L17 7 L11 12"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.6"
                ></path>
            </svg>
            <svg width="27" height="27" viewBox="-12 -12 24 24">
                <path
                    d={StarPath}
                    transform="scale(1.15) translate(-12 -11.8)"
                    fill="var(--feudum-accent-light)"
                    stroke="var(--feudum-gilt)"
                ></path>
                <text y="0" dy="4.6" class="vp">{vp}</text>
            </svg>
        </span>
    {/each}
    <span class="ruled" data-ruled>
        <svg width="18" height="18" viewBox="0 0 24 24">
            <path d={CrownPath} fill="var(--feudum-accent-light)"></path>
        </svg>
        <b>{ladder.ruled}</b>
    </span>
</aside>

<style>
    .ladder {
        position: absolute;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1px;
        padding: 7px 9px;
        border: 1px solid var(--feudum-gilt);
        border-radius: 12px;
        background: var(--feudum-surface-raised);
        box-shadow: 0 6px 18px color-mix(in srgb, var(--feudum-halo) 55%, transparent);
        color: var(--feudum-text);
        pointer-events: none;
    }

    .ladder.waits {
        visibility: hidden;
    }

    .words {
        width: 100%;
        margin-bottom: 3px;
        padding-bottom: 5px;
        border-bottom: 1px solid var(--feudum-gilt);
        font-size: 12px;
        line-height: 1.25;
    }

    h2 {
        margin-bottom: 2px;
        font-size: 13px;
        font-weight: 700;
        letter-spacing: -0.01em;
        white-space: nowrap;
    }

    .rung,
    .ruled {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .rung {
        padding: 2px 6px;
        border-radius: 8px;
    }

    .rung.lit {
        background: color-mix(in srgb, var(--feudum-accent) 45%, transparent);
        box-shadow: inset 0 0 0 1.5px var(--feudum-accent-light);
    }

    .count,
    .ruled b {
        font:
            800 13px/1 system-ui,
            sans-serif;
    }

    .count {
        display: grid;
        place-items: center;
        width: 22px;
        height: 22px;
        border: 3px solid var(--feudum-pick-core);
        border-radius: 50%;
    }

    .vp {
        fill: var(--feudum-ink);
        font:
            900 10.5px system-ui,
            sans-serif;
        text-anchor: middle;
    }

    .ruled {
        justify-content: center;
        margin-top: 4px;
        padding: 6px 4px 0;
        border-top: 1px solid var(--feudum-gilt);
    }
</style>
