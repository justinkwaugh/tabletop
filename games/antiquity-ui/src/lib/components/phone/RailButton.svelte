<script lang="ts">
    type Picture = 'cities' | 'others' | 'map' | 'mine' | 'show' | 'full'
    let {
        picture,
        label,
        pressed,
        disabled = false,
        onclick
    }: {
        picture: Picture
        label: string
        pressed?: boolean
        disabled?: boolean
        onclick: () => void
    } = $props()

    const PICTURES: Record<Picture, string> = {
        cities: 'M3 5H7V8H10V5H14V8H17V5H21V20H14.5V14.5H9.5V20H3Z',
        others: 'M8.5 11.5A3.5 3.5 0 1 0 8.5 4.5 3.5 3.5 0 0 0 8.5 11.5ZM2 20V18.5A5 5 0 0 1 7 13.5H10A5 5 0 0 1 15 18.5V20M15 4.8A3.5 3.5 0 0 1 15 11.2M17.5 13.8A5 5 0 0 1 22 18.5V20',
        map: 'M8 3.5H12.5L14.8 7.5 12.5 11.5H8L5.7 7.5ZM14.8 7.5H19.3L21.6 11.5 19.3 15.5H14.8L12.5 11.5M8 11.5H12.5L14.8 15.5 12.5 19.5H8L5.7 15.5Z',
        mine: 'M12 2.5V7M12 17V21.5M2.5 12H7M17 12H21.5M9 6.8H15L18 12 15 17.2H9L6 12Z',
        show: 'M7.5 4H16.5L21 12 16.5 20H7.5L3 12ZM9.8 8.2H14.2L16.4 12 14.2 15.8H9.8L7.6 12Z',
        full: 'M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15'
    }
</script>

<button type="button" aria-pressed={pressed} {disabled} {onclick}>
    <svg viewBox="0 0 24 24" class:solid={picture === 'cities'} aria-hidden="true"
        ><path d={PICTURES[picture]}></path></svg
    ><span>{label}</span>
</button>

<style>
    button {
        display: flex;
        flex: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1px;
        min-width: 52px;
        min-height: 46px;
        padding: 3px 2px 4px;
        border: 1px solid #17120d;
        border-radius: 3px;
        font-size: 12.5px;
        font-weight: 700;
        line-height: 1.1;
        white-space: nowrap;
        color: var(--aq-ink);
        background: var(--aq-paper);
    }

    button[aria-pressed='true'] {
        background: var(--aq-paper-bright);
    }

    button:disabled {
        color: var(--aq-ink-off);
        background: var(--aq-paper-low);
    }

    svg {
        width: 23px;
        height: 23px;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.8;
        stroke-linejoin: round;
        stroke-linecap: round;
    }

    .solid {
        fill: currentColor;
        stroke: none;
    }

    @container stage (max-aspect-ratio: 1/1) {
        button {
            flex-direction: row;
            gap: 5px;
            min-height: 38px;
            padding: 3px 9px;
            font-size: 14px;
        }

        svg {
            width: 20px;
            height: 20px;
        }
    }

    /* Pictures alone where the names would not fit side by side. */
    @container stage (max-aspect-ratio: 1/1) and (width < 350px) {
        button {
            min-width: 38px;
            padding: 3px 0;
        }

        span {
            position: absolute;
            overflow: hidden;
            width: 1px;
            height: 1px;
            clip-path: inset(50%);
        }
    }
</style>
