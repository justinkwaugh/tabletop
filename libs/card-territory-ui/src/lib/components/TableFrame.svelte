<script lang="ts">
    import { untrack, type Snippet } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { MediaQuery } from 'svelte/reactivity'
    import { assertExists } from '@tabletop/common'
    import {
        DefaultTableLayout,
        DefaultTabs,
        type DefaultTab,
        GameChat,
        HistoryControls,
        ScalingWrapper
    } from '@tabletop/frontend-components'
    import { COIN_SIZE_RANGE, NUMBER_SIZE_RANGE } from '@tabletop/card-territory'
    import Board from './Board.svelte'
    import Hand from './Hand.svelte'
    import CardFlights from './CardFlights.svelte'
    import StackView from './StackView.svelte'
    import SideRail from './SideRail.svelte'
    import TurnPanel from './TurnPanel.svelte'
    import { cardRules } from '../board/cardRules.js'
    import { coinLook } from '../board/coinLook.svelte.js'
    import { numberLook } from '../board/numberLook.svelte.js'
    import { fetchDeckArt, readyArt } from '../board/artImages.js'
    import { fetchAllLooks } from '../board/lookImages.js'
    import { asPyramidColor } from '../board/placement.js'
    import { getTableSession } from '../model/tableContext.svelte.js'
    import type { ToggleIcon, ViewToggle } from './viewToggles.js'
    import { BANNER_FONT } from '../fonts/fonts.js'

    // A title's table: its prompts and rules in the turn panel over the shared board, its players
    // and history beside it, and anything of its own drawn over the board, such as a wheel; and any
    // view settings of its own, after the shared ones. Its players are drawn again as a phone's
    // small cards when given what those open.
    let {
        guide,
        tray,
        actionPanel,
        players,
        log,
        onBoard,
        extraToggles = []
    }: {
        guide: Snippet
        // What the hand lies on (HandTray).
        tray: Snippet
        actionPanel: Snippet
        players: Snippet<[onopen?: () => void]>
        log: Snippet
        onBoard?: Snippet
        extraToggles?: ViewToggle[]
    } = $props()

    const session = getTableSession()
    // Every look of the colours at the table ahead of need, once the table is drawn, so those on
    // show are asked for first.
    const preload: Attachment = () =>
        untrack(() => {
            const colors = session.gameState.factions.map((faction) =>
                asPyramidColor(faction.color)
            )
            fetchAllLooks(session.view, new Set(colors))
        })
    // The whole deck's art, whose next card nobody may know, and every hand the viewer may see
    // made ready to paint, as a hotseat's next hand comes on screen all at once.
    const preloadArt: Attachment = () => {
        if (session.plainFaces) return
        const deck = session.deckInPlay
        const hands = readyArt(session.gameState.factions.flatMap((faction) => faction.hand ?? []))
        if (!hands) return fetchDeckArt(deck)
        let stop: (() => void) | undefined
        let detached = false
        void hands.then(() => {
            if (!detached) stop = fetchDeckArt(deck)
        })
        return () => {
            detached = true
            stop?.()
        }
    }

    // A tap anywhere on the board's area that is not on something to tap, on the board or the
    // wasteland round it or the table beyond, lets go of what is chosen. A drag to pan the board
    // is no tap: the scaling wrapper swallows the click that ends it.
    function tapOff(event: MouseEvent) {
        if (
            event.target instanceof Element &&
            event.target.closest(
                'button, a, input, [popover], [role="button"]:not([aria-disabled="true"])'
            )
        ) {
            return
        }
        session.letGo()
    }

    // The menu's rows: its toggles; the cards' faces, the minimal faces turned on and off as the
    // toggles are, light or dark as last shown, or picked light or dark, either picked again going
    // back to the tarot art; the corner numbers likewise, figures or numerals; and the numbers'
    // and the coins' sizes, each of which opens a slider beside it.
    type MenuItem = ViewToggle | 'faces' | 'cornerNumbers' | SizeKind
    // What each of a row's kinds is drawn as.
    type PickGlyph = 'light' | 'dark' | 'figures' | 'numerals'
    // A deck drawn by its title (cardRules.face) has light and dark cards, and neither minimal
    // faces, the tarot art's names and corner numbers, nor the powers' coins.
    const ownDeck = cardRules.face !== undefined
    const onArt = $derived(!ownDeck && !session.plainFaces)
    const viewToggles: MenuItem[] = $derived([
        {
            label: 'Top-down view',
            icon: 'flat',
            pressed: () => session.flatBoard,
            onToggle: () => session.toggleFlatBoard()
        },
        {
            label: 'Square tiles',
            icon: 'square',
            pressed: () => session.squareCards,
            onToggle: () => session.toggleSquareCards()
        },
        {
            label: 'Turn board 90°',
            icon: 'turn',
            pressed: () => session.turnedBoard,
            onToggle: () => session.toggleTurnedBoard()
        },
        ownDeck
            ? {
                  label: 'Dark cards',
                  icon: 'dark',
                  pressed: () => session.darkFaces,
                  onToggle: () => session.toggleDarkFaces()
              }
            : 'faces',
        {
            // On the minimal faces only.
            label: 'Suit colors',
            icon: 'wash',
            pressed: () => session.colorWash,
            onToggle: () => session.toggleColorWash(),
            hidden: () => ownDeck || !session.plainFaces
        },
        {
            // Minimal faces name only the majors, whatever this says.
            label: 'Names on pip cards',
            icon: 'names',
            pressed: () => session.pipNames,
            onToggle: () => session.togglePipNames(),
            hidden: () => ownDeck || session.plainFaces
        },
        {
            // A square tile's banner has them as it is, its art's own cut off.
            label: 'Numerals in major banners',
            icon: 'bannerNumerals',
            pressed: () => session.bannerNumerals,
            onToggle: () => session.toggleBannerNumerals(),
            hidden: () => !onArt
        },
        {
            // Minimal faces have their majors' numerals over them, and every number in a corner.
            label: 'Large numerals',
            icon: 'largeNumerals',
            pressed: () => session.largeNumerals,
            onToggle: () => session.toggleLargeNumerals(),
            hidden: () => !onArt
        },
        {
            label: 'Aces and royalty too',
            icon: 'under',
            pressed: () => session.namedNumerals,
            onToggle: () => session.toggleNamedNumerals(),
            hidden: () => !onArt || !session.largeNumerals || cardRules.namedValue === undefined
        },
        ...(onArt ? ['cornerNumbers' as const] : []),
        {
            // A pip named along its foot has no number there.
            label: 'Upright bottom numbers',
            icon: onArt ? 'under' : 'upright',
            pressed: () => session.uprightNumbers,
            onToggle: () => session.toggleUprightNumbers(),
            hidden: () => onArt && (!session.cornerIndices || session.pipNames)
        },
        ...(onArt && !session.cornerIndices && !session.largeNumerals
            ? []
            : ['numberSize' as const]),
        ...(ownDeck ? [] : ['coinSize' as const]),
        {
            label: 'Mark recent turns',
            icon: 'recent',
            pressed: () => session.recentTurnMarks,
            onToggle: () => session.toggleRecentTurnMarks()
        },
        ...extraToggles
    ])
    // The cards' faces and coins as the player picks them.
    session.followViewSettings()
    // As 1.3, never 1.30000001.
    const sizeLabel = (size: number) => `×${Number(size.toFixed(2))}`

    // A size row opens a slider beside the menu, level with the row, or, where the board has no
    // room for it there (a phone), in the menu itself, a row of its own under the size's row:
    // never over the list, which WebKit on iOS draws on a layer of its own above anything standing
    // over it. While it is dragged the cards follow it a frame at a time; once it is let go the
    // size is kept and the pyramids take their places clear of the coins at it.
    type SizeKind = 'numberSize' | 'coinSize'
    type SizeSetting = {
        label: string
        min: number
        max: number
        step: number
        // As the cards show it, and as kept.
        shown: () => number
        kept: () => number
        preview: (size: number) => void
        keep: (size: number) => void
    }
    const SIZES: Record<SizeKind, SizeSetting> = {
        numberSize: {
            label: 'Number size',
            ...NUMBER_SIZE_RANGE,
            shown: () => numberLook.size,
            kept: () => session.numberSize,
            preview: (size) => (numberLook.size = size),
            keep: (size) => {
                numberLook.size = size
                if (size !== session.numberSize) session.setNumberSize(size)
            }
        },
        coinSize: {
            label: 'Coin size',
            ...COIN_SIZE_RANGE,
            // The title's own largest if it gives one.
            max: cardRules.coinSizeMax ?? COIN_SIZE_RANGE.max,
            shown: () => coinLook.size,
            kept: () => session.coinSize,
            preview: (size) => (coinLook.size = size),
            keep: (size) => {
                coinLook.size = size
                coinLook.placedSize = size
                if (size !== session.coinSize) session.setCoinSize(size)
            }
        }
    }
    let sizePicked: SizeKind | undefined = $state()
    // Only while its row is in the menu, as another setting may take the row away.
    const sizeOpen = $derived(
        sizePicked !== undefined && viewToggles.includes(sizePicked) ? sizePicked : undefined
    )
    let sizeAt = $state({ right: 0, top: 0, inline: false })
    let sizeRow: HTMLElement | undefined
    // The slider's width beside the menu: its track, its value, and its padding and border.
    const SIZE_WIDTH = 216
    const placeSize = () => {
        const list = sizeRow?.parentElement
        const menu = list?.parentElement
        const board = menu?.offsetParent
        if (!sizeRow || !list || !menu || !board) return
        const row = sizeRow.getBoundingClientRect()
        const box = menu.getBoundingClientRect()
        const beside = list.getBoundingClientRect()
        sizeAt = {
            right: box.right - beside.left + 4,
            top: row.top + row.height / 2 - box.top,
            inline: beside.left - 4 - SIZE_WIDTH < board.getBoundingClientRect().left + 4
        }
    }
    // The slider opened in the list scrolls into view there.
    const reveal: Attachment<HTMLElement> = (node) => {
        node.scrollIntoView({ block: 'nearest' })
    }
    let pendingSize: number | undefined
    const previewSize = (setting: SizeSetting, size: number) => {
        if (pendingSize === undefined) {
            requestAnimationFrame(() => {
                if (pendingSize !== undefined) setting.preview(pendingSize)
                pendingSize = undefined
            })
        }
        pendingSize = size
    }
    const keepSize = (setting: SizeSetting, size: number) => {
        pendingSize = undefined
        setting.keep(size)
    }

    // Full screen leaves the page behind it out of reach, so while it is open the action panel and
    // the hand are drawn inside it instead.
    let expanded = $state(false)
    // The hand's place on the page is held while it is away in full screen, so the board does not
    // grow into it and refit on the way back.
    let pageHandHeight = $state(0)

    // Below 40rem DefaultTableLayout lies its columns side by side past the screen's edge. Only
    // upright does the game column show the small player cards: held sideways, however narrow, the
    // board keeps the height.
    const uprightPhone = new MediaQuery('(width < 40rem) and (orientation: portrait)')
    // Held sideways a phone has width to spare and no height: the prompt and the hand stand beside
    // the board, and the players' column folds to a rail, until the player opens it or the phone
    // turns. A short desktop window keeps the desktop's table. The styles below repeat the query.
    const sideways = new MediaQuery(
        '(max-height: 520px) and (orientation: landscape) and (pointer: coarse)'
    )
    let foldChoice: { sideways: boolean; folded: boolean } | undefined = $state()
    const sideFolded = $derived(
        foldChoice?.sideways === sideways.current ? foldChoice.folded : sideways.current
    )
    function foldSide(folded: boolean) {
        foldChoice = { sideways: sideways.current, folded }
    }
    function openSideAt(tab: DefaultTab) {
        sideTab = tab
        foldSide(false)
    }
    // The columns a phone swipes between, the players' the first.
    let table: HTMLElement | undefined = $state()
    let sideTab: DefaultTab | undefined = $state()
    function showPlayers() {
        sideTab = 'players'
        const columns = table?.querySelector('.table-scroller')
        assertExists(columns, 'The table lays its columns out in a scroller')
        columns.scrollTo({ left: 0, behavior: 'smooth' })
    }

    // The view toggles sit in a menu over the board's corner, which stays open until a tap
    // elsewhere or Escape, so several can be changed in one go.
    let menuOpen = $state(false)
    function closeMenu() {
        menuOpen = false
        sizePicked = undefined
    }
    const closeOnTapOff: Attachment<HTMLElement> = (node) => {
        const away = (event: PointerEvent) => {
            if (!(event.target instanceof Node) || !node.contains(event.target)) closeMenu()
        }
        const escape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') closeMenu()
        }
        window.addEventListener('pointerdown', away, true)
        window.addEventListener('keydown', escape)
        return () => {
            window.removeEventListener('pointerdown', away, true)
            window.removeEventListener('keydown', escape)
        }
    }
    // The open menu's list and the size sliders keep their touches from the board's pan and
    // zoom, which would otherwise take a swipe on the list and stop it scrolling. Listened for
    // once, on the menu, as adding or removing a touch or wheel listener restyles the whole page
    // in WebKit (docs/phone-rendering.md).
    const keepMenuTouches: Attachment<HTMLElement> = (menu) => {
        const keep = (event: Event) => {
            if (
                event.target instanceof Element &&
                event.target.closest('.list, .size, [popover]')
            ) {
                event.stopPropagation()
            }
        }
        const kinds = ['touchstart', 'touchmove', 'touchend', 'wheel', 'pointerdown'] as const
        for (const kind of kinds) menu.addEventListener(kind, keep, { passive: true })
        return () => {
            for (const kind of kinds) menu.removeEventListener(kind, keep)
        }
    }
    // The open menu hangs under its opener, and scrolls where the board is too short for it,
    // rather than running off the board's foot: a fade and
    // a chevron at either end show there is more that way.
    let moreAbove = $state(false)
    let moreBelow = $state(false)
    const fitToBoard: Attachment<HTMLElement> = (list) => {
        const look = () => {
            moreAbove = list.scrollTop > 1
            moreBelow = list.scrollTop + list.clientHeight < list.scrollHeight - 1
            if (sizeOpen) placeSize()
        }
        const fit = () => {
            const menu = list.parentElement
            const board = menu?.offsetParent
            if (!menu || !board) return
            const at = menu.getBoundingClientRect()
            const over = board.getBoundingClientRect()
            list.style.maxHeight = `${Math.max(over.bottom - at.bottom - 10, 0)}px`
            look()
        }
        fit()
        window.addEventListener('resize', fit)
        list.addEventListener('scroll', look, { passive: true })
        return () => {
            window.removeEventListener('resize', fit)
            list.removeEventListener('scroll', look)
        }
    }
</script>

<!-- A size's slider, its value beside it where the menu's row is not beside it. -->
{#snippet sizeSlider(setting: SizeSetting, labelled: boolean)}
    <input
        type="range"
        aria-label={setting.label}
        min={setting.min}
        max={setting.max}
        step={setting.step}
        value={setting.kept()}
        style:--fill="{((setting.shown() - setting.min) / (setting.max - setting.min)) * 100}%"
        oninput={(event) => previewSize(setting, Number(event.currentTarget.value))}
        onchange={(event) => keepSize(setting, Number(event.currentTarget.value))}
    />
    {#if labelled}<span class="value">{sizeLabel(setting.shown())}</span>{/if}
{/snippet}

<!-- A row turning a setting on and off as the toggles do, with its kinds beside it in place of
     the dot, each drawn small, at most one picked and ringed. -->
{#snippet pickRow(
    label: string,
    icon: ToggleIcon,
    on: boolean,
    onToggle: () => void,
    picks: { glyph: PickGlyph; label: string; picked: boolean; onPick: () => void }[]
)}
    <div class="picks-row" role="group" aria-label={label}>
        <button
            type="button"
            class="picks-toggle"
            role="menuitemcheckbox"
            aria-checked={on}
            onclick={onToggle}
        >
            {@render toggleIcon(icon)}
            <span>{label}</span>
        </button>
        <span class="pick">
            {#each picks as pick (pick.glyph)}
                <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={pick.picked}
                    aria-label={pick.label}
                    title={pick.label}
                    onclick={pick.onPick}
                >
                    {@render pickGlyph(pick.glyph)}
                </button>
            {/each}
        </span>
    </div>
{/snippet}

<!-- A pick drawn small: a light face, a pale square with a dark circle, or a dark one with a pale
     circle and edge, as large; or a number, as a figure or a numeral in the cards' own letters. -->
{#snippet pickGlyph(glyph: PickGlyph)}
    {#if glyph === 'figures' || glyph === 'numerals'}
        <!-- Set by their ink, as the corners set them (board/indexFigures): each as tall as the
             other, its middle at the middle of the row. -->
        {@const figure = glyph === 'figures'}
        <svg viewBox="0 0 22 16" width="22" height="16" aria-hidden="true">
            <text
                x="11"
                y={figure ? 9.2 : 12.3}
                font-size={figure ? 14 : 12.7}
                font-family="'{BANNER_FONT}', Georgia, serif"
                text-anchor="middle"
                fill="#f6f2e7">{figure ? '7' : 'VII'}</text
            >
        </svg>
    {:else}
        {@const light = glyph === 'light'}
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            {#if light}
                <rect x="1" y="1" width="14" height="14" rx="2.6" fill="#f6f2e7"></rect>
            {:else}
                <rect
                    x="1.6"
                    y="1.6"
                    width="12.8"
                    height="12.8"
                    rx="2"
                    fill="#1c1a17"
                    stroke="#f6f2e7"
                    stroke-width="1.2"
                ></rect>
            {/if}
            <circle cx="8" cy="8" r="3" fill={light ? '#1c1a17' : '#f6f2e7'}></circle>
        </svg>
    {/if}
{/snippet}

{#snippet toggleIcon(icon: ToggleIcon)}
    <svg
        viewBox="0 0 16 16"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.4"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
    >
        {#if icon === 'flat'}
            <path d="M2 2 H14 V14 H2 Z M2 2 L14 14 M14 2 L2 14"></path>
        {:else if icon === 'square'}
            <rect x="2" y="2" width="5" height="5"></rect>
            <rect x="9" y="2" width="5" height="5"></rect>
            <rect x="2" y="9" width="5" height="5"></rect>
            <rect x="9" y="9" width="5" height="5"></rect>
        {:else if icon === 'turn'}
            <!-- A tile standing, dashed, turned a quarter round to lie on its side. -->
            <path d="M2 14 V2.5 H7 V9" stroke-width="1" stroke-dasharray="1.5 1.5"></path>
            <rect x="1.5" y="9" width="13" height="5.5" rx="1"></rect>
            <path d="M9 2.8 A6 6 0 0 1 13.4 7.4"></path>
            <path d="M11 6.8 L13.5 7.8 L14.6 5.2"></path>
        {:else if icon === 'recent'}
            <!-- A pyramid with a loop round its foot, and a dashed one where it came from. -->
            <path d="M10.5 1.5 L14 11 H7 Z"></path>
            <ellipse cx="10.5" cy="11" rx="4.6" ry="3"></ellipse>
            <ellipse cx="2.8" cy="11.5" rx="1.9" ry="1.4" stroke-dasharray="1.2 1.2"></ellipse>
        {:else if icon === 'auto'}
            <!-- A target tapped, and the pyramid that reaches it found for it. -->
            <path d="M4.5 7.5 L7.5 14 H1.5 Z"></path>
            <path d="M5.5 6 Q7.5 2.5 10.5 3.5" stroke-dasharray="1.4 1.3"></path>
            <circle cx="12" cy="5" r="2.6"></circle>
            <circle cx="12" cy="5" r="0.6" fill="currentColor"></circle>
        {:else if icon === 'marquee'}
            <!-- A frame of bulbs, lit but for its last side. -->
            <path
                d="M1.8 4 V3 A1.2 1.2 0 0 1 3 1.8 H13 A1.2 1.2 0 0 1 14.2 3 V13 A1.2 1.2 0 0 1 13 14.2 H3 A1.2 1.2 0 0 1 1.8 13 Z"
            ></path>
            <path d="M5 5 H5.01 M8 5 H8.01 M11 5 H11.01 M5 8 H5.01 M5 11 H5.01" stroke-width="2.2"
            ></path>
            <path d="M11 8 H11.01 M11 11 H11.01 M8 11 H8.01" stroke-width="1.1"></path>
        {:else if icon === 'dark'}
            <!-- A card filled in, a pale spot in its middle. -->
            <path
                d="M5 1.5 H11 A1.5 1.5 0 0 1 12.5 3 V13 A1.5 1.5 0 0 1 11 14.5 H5 A1.5 1.5 0 0 1 3.5 13 V3 A1.5 1.5 0 0 1 5 1.5 Z M8 5.4 A2.6 2.6 0 1 0 8 10.6 A2.6 2.6 0 1 0 8 5.4 Z"
                fill="currentColor"
                fill-rule="evenodd"
                stroke-width="1"
            ></path>
        {:else if icon === 'coinSize'}
            <!-- A small coin and a large one. -->
            <circle cx="4.5" cy="10" r="2.6"></circle>
            <circle cx="10.5" cy="7.5" r="4.6"></circle>
        {:else if icon === 'wash'}
            <!-- A card washed in a colour, drawn as hatching. -->
            <rect x="3.5" y="1.5" width="9" height="13" rx="1.5"></rect>
            <path d="M3.5 7 L8 2.5 M3.5 11.5 L12.5 2.5 M6 14.5 L12.5 8 M10.5 14.5 L12.5 12.5"
            ></path>
        {:else if icon === 'index'}
            <!-- A card with a number in its top right corner and again in its bottom left. -->
            <rect x="3.5" y="1.5" width="9" height="13" rx="1.5"></rect>
            <path d="M9.6 3.6 L10.4 3.2 V6.2 M5.6 12.4 L6.4 12.8 V9.8"></path>
        {:else if icon === 'upright'}
            <!-- A card with its bottom number the right way up, an arrow up beside it. -->
            <rect x="3.5" y="1.5" width="9" height="13" rx="1.5"></rect>
            <path d="M5.6 9.9 L6.4 9.5 V12.5 M9.9 12.4 V7 M8.3 8.6 L9.9 7 L11.5 8.6"></path>
        {:else if icon === 'bannerNumerals'}
            <!-- A card with a name banner across its foot, a numeral before the name. -->
            <rect x="3.5" y="1.5" width="9" height="13" rx="1.5"></rect>
            <path d="M3.5 9.5 H12.5 M5.6 11 V13.2 M7.8 12.1 H10.6"></path>
        {:else if icon === 'largeNumerals'}
            <!-- A card with a large numeral at its top. -->
            <rect x="3.5" y="1.5" width="9" height="13" rx="1.5"></rect>
            <path d="M6.4 3.8 V8 M9.6 3.8 V8 M5.6 3.8 H10.4 M5.6 8 H10.4"></path>
        {:else if icon === 'numberSize'}
            <!-- A small 1 and a large one. -->
            <path d="M2.6 8.6 L4.2 7.4 V13.5" stroke-width="1.3"></path>
            <path d="M8.2 5 L11.4 2.5 V13.5" stroke-width="1.8"></path>
        {:else if icon === 'names'}
            <!-- A card with a name banner across its foot. -->
            <rect x="3.5" y="1.5" width="9" height="13" rx="1.5"></rect>
            <path d="M3.5 10.5 H12.5 M5.8 12.6 H10.2"></path>
        {:else}
            <rect x="3.5" y="1.5" width="9" height="13" rx="1.5"></rect>
            <circle cx="8" cy="8" r="2.4"></circle>
        {/if}
    </svg>
{/snippet}

{#snippet besideBoard()}
    <div class="beside-board">
        {@render turnPanel()}
        <div class="under-prompt">
            {@render tray()}
            <Hand />
        </div>
    </div>
{/snippet}

{#snippet turnPanel()}
    <TurnPanel {guide} small={uprightPhone.current || sideways.current}>
        {@render actionPanel()}
    </TurnPanel>
{/snippet}

<div class="ct-table" bind:this={table}>
    <DefaultTableLayout
        bind:sideFolded={() => sideFolded, foldSide}
        phoneColumns={{ sidePeekVw: 0, paged: true, sideWidth: '90vw' }}
    >
        {#snippet foldedSideContent()}
            <SideRail {players} onopen={openSideAt} />
        {/snippet}
        {#snippet mobileControlsContent()}
            <HistoryControls
                enabledColor="text-(--ct-ink)"
                disabledColor="text-(--ct-control-off)"
                borderClass="border-b border-(--ct-panel-edge)"
                bgClass="bg-(--ct-panel) shadow-(--ct-panel-shadow)"
            />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-(--ct-ink)"
                    disabledColor="text-(--ct-control-off)"
                    borderClass="rounded-lg border border-(--ct-panel-edge)"
                    bgClass="rounded-lg bg-(--ct-panel) shadow-(--ct-panel-shadow)"
                />
            </div>
            <!-- The tab's scroller clips at its edge, so it reaches past the cards in it, leaving room for
                 their rings and glows; on a phone, whose column starts at the screen's edge, they stand
                 in from it. -->
            <DefaultTabs
                bind:selectedTab={sideTab}
                contentClass="-mx-2 -mt-2 px-2 pt-2 pb-0 max-sm:px-2.5 h-full overflow-auto dark:bg-transparent"
                activeTabClass="py-1 px-3 max-sm:[&_svg]:hidden bg-(--ct-panel) shadow-(--ct-panel-shadow) ring-1 ring-(--ct-panel-edge) border-2 border-transparent rounded-lg text-(--ct-ink)"
                inactiveTabClass="text-(--ct-table-ink) py-1 px-3 max-sm:[&_svg]:hidden rounded-lg border-2 border-transparent hover:border-[rgb(214_181_104/0.25)]"
            >
                {#snippet playersPanel()}
                    {@render players()}
                {/snippet}
                {#snippet history()}
                    {@render log()}
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-(--ct-ink-quiet)"
                        messageTextColor="text-(--ct-ink)"
                        composerTextColor="text-(--ct-ink)"
                        messageHoverColor="hover:bg-(--ct-panel-hover)"
                        bgColor="bg-(--ct-panel) shadow-(--ct-panel-shadow)"
                        inputBgColor="bg-(--ct-panel-inset)"
                        inputBorderColor="border-(--ct-panel-rule)"
                        borderColor="border-(--ct-panel-edge)"
                    />
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet gameContent()}
            {#if uprightPhone.current}
                <div class="shrink-0">{@render players(showPlayers)}</div>
            {/if}
            {#if !sideways.current}<div class="shrink-0">{@render turnPanel()}</div>{/if}
            <div
                class="board-area relative grow-0 overflow-hidden pt-1"
                class:sideways={sideways.current}
                style="flex:1;"
                role="presentation"
                onclick={tapOff}
                {@attach preload}
                {@attach preloadArt}
            >
                <ScalingWrapper
                    bind:expanded
                    beside={sideways.current ? besideBoard : undefined}
                    justify="center"
                    controls="bottom-right"
                    maxScale={3}
                    maxFitScale={1.6}
                    renderAtViewScale
                    expandable
                >
                    <Board />
                    {#snippet overlay()}
                        {@render onBoard?.()}
                        <div class="view-menu" {@attach closeOnTapOff} {@attach keepMenuTouches}>
                            <button
                                type="button"
                                class="opener"
                                aria-label="View options"
                                aria-haspopup="menu"
                                aria-expanded={menuOpen}
                                onclick={() => (menuOpen ? closeMenu() : (menuOpen = true))}
                            >
                                <svg
                                    viewBox="0 0 16 16"
                                    width="16"
                                    height="16"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.4"
                                    stroke-linecap="round"
                                    aria-hidden="true"
                                >
                                    <path d="M2 4 H14 M2 8 H14 M2 12 H14"></path>
                                    <circle cx="5" cy="4" r="1.6" fill="currentColor"></circle>
                                    <circle cx="11" cy="8" r="1.6" fill="currentColor"></circle>
                                    <circle cx="7" cy="12" r="1.6" fill="currentColor"></circle>
                                </svg>
                            </button>
                            {#if menuOpen}
                                <div class="list" role="menu" {@attach fitToBoard}>
                                    <div
                                        class="more above"
                                        class:shown={moreAbove}
                                        aria-hidden="true"
                                    >
                                        <svg viewBox="0 0 12 6" width="12" height="6">
                                            <path d="M1 5 L6 1 L11 5"></path>
                                        </svg>
                                    </div>
                                    {#each viewToggles.filter((item) => typeof item === 'string' || !item.hidden?.()) as item (typeof item === 'string' ? item : item.label)}
                                        {#if item === 'faces'}
                                            {@render pickRow(
                                                'Minimal faces',
                                                'plain',
                                                session.plainFaces,
                                                () => session.toggleMinimalFaces(),
                                                [
                                                    {
                                                        glyph: 'light',
                                                        label: 'Light',
                                                        picked: session.faces === 'light',
                                                        onPick: () =>
                                                            session.pickMinimalFaces('light')
                                                    },
                                                    {
                                                        glyph: 'dark',
                                                        label: 'Dark',
                                                        picked: session.faces === 'dark',
                                                        onPick: () =>
                                                            session.pickMinimalFaces('dark')
                                                    }
                                                ]
                                            )}
                                        {:else if item === 'cornerNumbers'}
                                            {@render pickRow(
                                                'Corner numbers',
                                                'index',
                                                session.cornerIndices,
                                                () => session.toggleCornerIndices(),
                                                [
                                                    {
                                                        glyph: 'figures',
                                                        label: 'Figures',
                                                        picked: session.cornerNumbers === 'figures',
                                                        onPick: () =>
                                                            session.pickCornerNumbers('figures')
                                                    },
                                                    {
                                                        glyph: 'numerals',
                                                        label: 'Roman numerals',
                                                        picked:
                                                            session.cornerNumbers === 'numerals',
                                                        onPick: () =>
                                                            session.pickCornerNumbers('numerals')
                                                    }
                                                ]
                                            )}
                                        {:else if item === 'numberSize' || item === 'coinSize'}
                                            {@const setting = SIZES[item]}
                                            <button
                                                type="button"
                                                role="menuitem"
                                                aria-haspopup="dialog"
                                                aria-expanded={sizeOpen === item}
                                                onclick={(event) => {
                                                    sizeRow = event.currentTarget
                                                    sizePicked =
                                                        sizeOpen === item ? undefined : item
                                                    placeSize()
                                                }}
                                            >
                                                {@render toggleIcon(item)}
                                                <span>{setting.label}</span>
                                                <span class="value"
                                                    >{sizeLabel(setting.shown())}</span
                                                >
                                            </button>
                                            {#if sizeOpen === item && sizeAt.inline}
                                                <div
                                                    class="size inline"
                                                    role="group"
                                                    aria-label={setting.label}
                                                    {@attach reveal}
                                                >
                                                    {@render sizeSlider(setting, false)}
                                                </div>
                                            {/if}
                                        {:else}
                                            <button
                                                type="button"
                                                role="menuitemcheckbox"
                                                class:under={item.icon === 'under'}
                                                aria-checked={item.pressed()}
                                                onclick={item.onToggle}
                                            >
                                                {#if item.icon === 'under'}
                                                    <span class="branch" aria-hidden="true"></span>
                                                {:else}
                                                    {@render toggleIcon(item.icon)}
                                                {/if}
                                                <span>{item.label}</span>
                                                <span class="dot"></span>
                                            </button>
                                        {/if}
                                    {/each}
                                    <div
                                        class="more below"
                                        class:shown={moreBelow}
                                        aria-hidden="true"
                                    >
                                        <svg viewBox="0 0 12 6" width="12" height="6">
                                            <path d="M1 1 L6 5 L11 1"></path>
                                        </svg>
                                    </div>
                                </div>
                                {#if sizeOpen && !sizeAt.inline}
                                    <div
                                        class="size beside"
                                        role="group"
                                        aria-label={SIZES[sizeOpen].label}
                                        style:right="{sizeAt.right}px"
                                        style:top="{sizeAt.top}px"
                                    >
                                        {@render sizeSlider(SIZES[sizeOpen], true)}
                                    </div>
                                {/if}
                            {/if}
                        </div>
                    {/snippet}
                    {#snippet toolbar()}
                        {#if expanded && !sideways.current}
                            {@render turnPanel()}
                        {/if}
                    {/snippet}
                    {#snippet below()}
                        {#if expanded}
                            {#if !sideways.current}<Hand {tray} />{/if}
                            <StackView />
                            <CardFlights />
                        {/if}
                    {/snippet}
                </ScalingWrapper>
            </div>
            <div
                class="shrink-0"
                bind:clientHeight={pageHandHeight}
                style:height={expanded && !sideways.current ? `${pageHandHeight}px` : undefined}
            >
                {#if !expanded && !sideways.current}<Hand {tray} />{/if}
            </div>
        {/snippet}
    </DefaultTableLayout>
    {#if !expanded}<StackView /><CardFlights />{/if}
</div>

<style>
    .ct-table {
        --ct-cloth:
            radial-gradient(ellipse at 50% 40%, var(--ct-table-glow), transparent 70%),
            var(--ct-table);
        --full-screen-background: var(--ct-cloth);
        --side-fold-tab-color: var(--ct-table-ink);
        height: 100%;
        touch-action: manipulation;
        background: var(--ct-cloth);
    }

    /* A press held on a card would select the nearest words that may be, wherever they are. */
    .ct-table :global(.game-column) {
        user-select: none;
        -webkit-user-select: none;
    }

    .board-area {
        min-height: 34dvh;
    }

    .board-area.sideways {
        --beside-width: clamp(240px, 37vw, 340px);
        min-height: 0;
        padding-top: 0;
    }

    /* The prompt over the hand beside the board, as far as the room's foot. */
    .beside-board {
        position: relative;
        display: flex;
        flex-direction: column;
        width: var(--beside-width);
        height: 100%;
        margin-left: 6px;
    }

    /* The hand at the foot of its tray, which takes all the room there and is as wide as the
       prompt. */
    .under-prompt :global(.tray) {
        right: 0;
    }
    .under-prompt {
        isolation: isolate;
        position: relative;
        display: flex;
        flex: 1;
        flex-direction: column;
        justify-content: flex-end;
        min-height: 0;
        margin-top: 8px;
    }

    /* The hand's tray runs to the screen's edges, the game column let down over the table's
       margin. */
    .ct-table :global(.table-scroller .game-column) {
        height: calc(100dvh - var(--table-top-padding) - var(--app-shell-height));
        margin-right: -8px;
        margin-bottom: -8px;
        padding-inline-end: 8px;
    }
    @media (max-width: 639px) {
        .ct-table :global(.table-scroller .game-column) {
            height: calc(100dvh - var(--table-top-padding) - 44px - var(--app-shell-height));
            margin-right: 0;
        }
    }

    .view-menu {
        position: absolute;
        right: 0;
        top: 2px;
        z-index: 10;
        display: flex;
        pointer-events: auto;
    }

    .view-menu .opener {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 38px;
        height: 34px;
        border: 2px solid rgb(55 65 81);
        border-radius: 8px;
        background: rgb(0 0 0 / 0.7);
        color: rgb(209 213 219);
    }

    .view-menu .opener[aria-expanded='true'] {
        color: white;
        box-shadow: inset 0 0 0 1.5px var(--ct-toggle-on);
    }

    .view-menu .list {
        position: absolute;
        top: calc(100% + 4px);
        right: 0;
        display: flex;
        flex-direction: column;
        overflow-y: auto;
        overscroll-behavior: contain;
        touch-action: pan-y;
        padding: 4px;
        border: 2px solid rgb(55 65 81);
        border-radius: 8px;
        background: rgb(0 0 0 / 0.85);
        color: rgb(209 213 219);
        font-size: 13px;
        white-space: nowrap;
    }

    /* At either end of a list too long for the board, a fade and a chevron saying there is more
       that way; each takes no room, standing over the rows it fades. */
    .view-menu .more {
        position: sticky;
        z-index: 1;
        flex-shrink: 0;
        height: 0;
        overflow: visible;
        pointer-events: none;
        visibility: hidden;
    }
    .view-menu .more.shown {
        visibility: visible;
    }
    .view-menu .more.above {
        top: 0;
    }
    .view-menu .more.below {
        bottom: 0;
    }
    .view-menu .more svg {
        position: absolute;
        left: 0;
        right: 0;
        display: block;
        width: 100%;
        height: 22px;
        padding: 0 calc(50% - 7px);
        fill: none;
        stroke: white;
        stroke-width: 1.6;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .view-menu .more.above svg {
        top: -4px;
        padding-bottom: 12px;
        background: linear-gradient(rgb(0 0 0 / 0.95) 40%, transparent);
    }
    .view-menu .more.below svg {
        bottom: -4px;
        padding-top: 12px;
        background: linear-gradient(transparent, rgb(0 0 0 / 0.95) 60%);
    }
    .view-menu .list button {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 8px;
        flex-shrink: 0;
        border-radius: 5px;
    }

    @media (hover: hover) {
        .view-menu .list button:hover {
            background: rgb(255 255 255 / 0.08);
        }
    }

    /* A row that belongs to the one above it: inset under its name, a line down from its icon
       turning in to it. */
    .view-menu .list button.under {
        position: relative;
        padding: 3px 8px 6px 32px;
        font-size: 12px;
    }
    .view-menu .branch {
        position: absolute;
        left: 15.5px;
        top: -6px;
        width: 10px;
        height: 17px;
        border: solid rgb(107 114 128);
        border-width: 0 0 1.4px 1.4px;
        border-bottom-left-radius: 4px;
    }

    .view-menu .dot {
        width: 8px;
        height: 8px;
        margin-left: auto;
        border-radius: 999px;
        box-shadow: inset 0 0 0 1.5px rgb(75 85 99);
    }

    .view-menu .list button[aria-checked='true'] {
        color: white;
    }

    .view-menu .value {
        margin-left: auto;
        padding-left: 8px;
        font-variant-numeric: tabular-nums;
    }

    .view-menu .list button[aria-expanded='true'] {
        color: white;
        background: rgb(255 255 255 / 0.08);
    }

    /* A size's slider, beside the menu and level with its row, or a row of the list. */
    .view-menu .size {
        display: flex;
        align-items: center;
        gap: 8px;
        color: white;
        font-size: 13px;
        touch-action: none;
    }

    .view-menu .size.beside {
        position: absolute;
        translate: 0 -50%;
        padding: 8px 10px;
        border: 2px solid rgb(55 65 81);
        border-radius: 8px;
        background: rgb(0 0 0 / 0.85);
    }

    /* Under the size's row, its track starting under the row's name. */
    .view-menu .size.inline {
        flex-shrink: 0;
        padding: 0 8px 6px 32px;
    }
    .view-menu .size.inline input {
        flex: 1;
        width: auto;
        min-width: 100px;
    }

    /* Drawn alike in every browser (WebKit ignores accent-color, leaving a dark track on the
       dark panel): a light track, filled in the toggles' colour up to a round thumb. */
    .view-menu .size input {
        width: 140px;
        height: 24px;
        margin: 0;
        appearance: none;
        -webkit-appearance: none;
        background: transparent;
    }
    .view-menu .size input::-webkit-slider-runnable-track {
        height: 4px;
        border-radius: 2px;
        background: linear-gradient(
            to right,
            var(--ct-toggle-on) var(--fill),
            rgb(255 255 255 / 0.3) var(--fill)
        );
    }
    .view-menu .size input::-moz-range-track {
        height: 4px;
        border-radius: 2px;
        background: linear-gradient(
            to right,
            var(--ct-toggle-on) var(--fill),
            rgb(255 255 255 / 0.3) var(--fill)
        );
    }
    .view-menu .size input::-webkit-slider-thumb {
        -webkit-appearance: none;
        width: 18px;
        height: 18px;
        margin-top: -7px;
        border: none;
        border-radius: 50%;
        background: white;
    }
    .view-menu .size input::-moz-range-thumb {
        width: 18px;
        height: 18px;
        border: none;
        border-radius: 50%;
        background: white;
    }

    .view-menu .size .value {
        min-width: 3.2em;
        padding-left: 0;
        text-align: right;
    }

    .view-menu .list button[aria-checked='true'] .dot {
        background: var(--ct-toggle-on);
        box-shadow: none;
    }

    /* A row with its kinds beside it, as the minimal faces' Light and Dark: each drawn small, at
       most one picked and ringed, where the other rows have their dots. */
    .view-menu .picks-row {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
        padding: 2px 4px 2px 0;
    }
    .view-menu .list .picks-row .picks-toggle {
        flex: 1;
    }
    .view-menu .picks-row .pick {
        display: flex;
        gap: 2px;
        margin-left: auto;
    }
    .view-menu .list .picks-row .pick button {
        padding: 3px;
        border: 1.5px solid transparent;
        border-radius: 6px;
    }
    .view-menu .list .picks-row .pick button[aria-checked='true'] {
        border-color: var(--ct-toggle-on);
        background: rgb(255 255 255 / 0.08);
    }
</style>
