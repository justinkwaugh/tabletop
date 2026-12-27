<script lang="ts" module>
    const ICONS = {
        undo: 'M8 4 3.5 8.5 8 13M4 8.5h9.5a6 6 0 0 1 0 12H8',
        redo: 'm16 4 4.5 4.5L16 13M20 8.5h-9.5a6 6 0 0 0 0 12H16',
        restart: 'M4 4v6h6M4.5 10A8.5 8.5 0 1 1 3.6 15',
        next: 'm9 5 8 7-8 7',
        open: 'm5 9 7 7 7-7',
        close: 'M5 5l14 14M19 5 5 19',
        plus: 'M12 5v14M5 12h14',
        minus: 'M5 12h14',
        right: 'M3 12h17M14 6l6 6-6 6',
        left: 'M21 12H4M10 6l-6 6 6 6',
        up: 'M12 20V5M6 11l6-6 6 6',
        down: 'M12 4v15M6 13l6 6 6-6',
        clock: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 7v5l4 2',
        order: 'M4 6h3M10 6h10M4 12h3M10 12h10M4 18h3M10 18h10',
        check: 'm4 13 5 5L20 6',
        full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
        shrink: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
        whole: 'M12 2.5 20.2 7.2v9.6L12 21.5 3.8 16.8V7.2z',
        home: 'M4 12l8-8 8 8M6 10v10h12V10',
        players:
            'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M15.5 4.3a3.5 3.5 0 0 1 0 6.4M18 14.6c2.3.8 3.5 2.7 3.5 5.4',
        history: 'M4 4v5h5M4.5 9A8.5 8.5 0 1 1 3.5 13M12 8v5l3.5 2',
        chat: 'M4 5h16v11H10l-5 4v-4H4z'
    } as const
    export type IconName = keyof typeof ICONS
</script>

<script lang="ts">
    let {
        name,
        size = 23,
        weight = 2.6
    }: { name: IconName; size?: number; weight?: number } = $props()
</script>

<svg width={size} height={size} viewBox="0 0 24 24" stroke-width={weight} aria-hidden="true"
    ><path d={ICONS[name]}></path></svg
>

<style>
    svg {
        display: block;
        flex: none;
        fill: none;
        stroke: currentColor;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
</style>
