<script lang="ts">
    import { onMount, type ComponentProps } from 'svelte'
    import ScalingWrapper from '../ScalingWrapper.svelte'
    let {
        maxScale = 1,
        maxFitScale,
        scrollable = false,
        verticalBody = false,
        modal = false,
        expandable = false,
        overpan = 'none',
        gestureOverpanReach,
        coverBelowScale,
        renderAtViewScale = false,
        insetTop,
        coveredBottom,
        controls = 'top-left',
        settings = '',
        panels = false,
        besideEmpty = false,
        toolbarHeight = 40,
        boardWidth = 1000,
        boardHeight = 800,
        boardWithPieces = false,
        focus,
        focusOptions,
        reveal,
        grown
    }: Pick<
        ComponentProps<typeof ScalingWrapper>,
        | 'maxScale'
        | 'maxFitScale'
        | 'expandable'
        | 'overpan'
        | 'gestureOverpanReach'
        | 'coverBelowScale'
        | 'renderAtViewScale'
        | 'insetTop'
        | 'coveredBottom'
    > & {
        controls?: ComponentProps<typeof ScalingWrapper>['controls']
        /** The wrapper's custom properties, as a style. */
        settings?: string
        /** A toolbar above, 30px below and 60px beside. */
        panels?: boolean
        /** The place beside the board is given, with nothing in it for now. */
        besideEmpty?: boolean
        /** In pixels; 40 unless set. */
        toolbarHeight?: number
        boardWidth?: number
        boardHeight?: number
        boardWithPieces?: boolean
        scrollable?: boolean
        verticalBody?: boolean
        modal?: boolean
        focus?: Parameters<ScalingWrapper['focusRect']>[0]
        focusOptions?: Parameters<ScalingWrapper['focusRect']>[1]
        reveal?: Parameters<ScalingWrapper['revealRect']>[0]
        /** How far the board reaches to the left and up once it has grown. */
        grown?: { x: number; y: number }
    } = $props()
    let clicks = $state(0)
    let boardTaps = $state(0)
    let expanded = $state(false)
    let shown = $state(true)
    let covered = $state(true)
    let hasGrown = $state(false)
    const reach = $derived(hasGrown && grown ? grown : { x: 0, y: 0 })
    let panelPresses = $state(0)
    let dialog: HTMLDialogElement
    let wrapper: ScalingWrapper | undefined = $state()
    onMount(() => {
        if (modal) {
            dialog.showModal()
            wrapper?.focusRect({ x: 200, y: 200, width: 300, height: 200 })
        }
        if (focus) wrapper?.focusRect(focus, focusOptions)
    })
</script>

<dialog bind:this={dialog} open={!modal} style="margin:0;padding:0;border:0">
    <div data-testid="table-scroll" style="width:400px;overflow:auto">
        <div style={scrollable ? 'width:800px;padding-left:400px' : ''}>
            {#snippet toolbar()}<button
                    data-testid="toolbar"
                    style="display:block;width:100%;height:{toolbarHeight}px"
                    onclick={() => panelPresses++}>Toolbar</button
                >{/snippet}
            {#snippet below()}<div data-testid="below" style="height:30px"></div>{/snippet}
            {#snippet beside()}{#if !besideEmpty}<div
                        data-testid="beside"
                        style="width:60px"
                    ></div>{/if}{/snippet}
            {#snippet pane()}<div data-testid="pane" style="width:400px;height:300px;{settings}">
                    {#if shown}<ScalingWrapper
                            bind:this={wrapper}
                            bind:expanded
                            toolbar={panels ? toolbar : undefined}
                            below={panels ? below : undefined}
                            beside={panels ? beside : undefined}
                            {controls}
                            {maxScale}
                            {maxFitScale}
                            {expandable}
                            {overpan}
                            {gestureOverpanReach}
                            {coverBelowScale}
                            {renderAtViewScale}
                            {insetTop}
                            origin={{ x: -reach.x, y: -reach.y }}
                            coveredBottom={covered ? coveredBottom : 0}
                        >
                            {#if boardWithPieces}<div
                                    role="presentation"
                                    data-testid="board"
                                    style="display:flex;gap:100px;width:{boardWidth}px;height:{boardHeight}px"
                                    onclick={() => boardTaps++}
                                >
                                    <button
                                        data-testid="button-piece"
                                        style="width:100px;height:100px">Piece</button
                                    >
                                    <div
                                        role="button"
                                        tabindex="0"
                                        data-testid="role-piece"
                                        style="width:100px;height:100px"
                                    >
                                        Piece
                                    </div>
                                    <div
                                        role="button"
                                        aria-disabled="true"
                                        tabindex="-1"
                                        data-testid="disabled-piece"
                                        style="width:100px;height:100px"
                                    >
                                        Piece
                                    </div>
                                    <div
                                        data-testid="pointer-piece"
                                        style="width:100px;height:100px;cursor:pointer"
                                    >
                                        Piece
                                    </div>
                                </div>{:else}<button
                                    data-testid="board"
                                    style="display:block;width:{boardWidth}px;height:{boardHeight}px;margin:{reach.y}px 0 0 {reach.x}px"
                                    onclick={() => clicks++}>Board</button
                                >{/if}
                        </ScalingWrapper>{/if}
                </div>{/snippet}
            {#if verticalBody}<div
                    data-testid="body-scroll"
                    style="height:300px;overflow:auto;overscroll-behavior-y:none"
                >
                    {@render pane()}
                    <div style="height:300px"></div>
                </div>{:else}{@render pane()}{/if}
        </div>
    </div>
    <output>{clicks}</output><span data-testid="board-taps">{boardTaps}</span><span
        data-testid="scale">{wrapper?.viewScale()}</span
    ><span data-testid="expanded">{expanded}</span><span data-testid="panel-presses"
        >{panelPresses}</span
    >
    <button data-testid="expand" onclick={() => (expanded = true)}>Expand</button>
    <button data-testid="uncover" onclick={() => (covered = false)}>Uncover</button>
    <button data-testid="remove" onclick={() => (shown = false)}>Remove</button>
    {#if grown}<button data-testid="grow" onclick={() => (hasGrown = !hasGrown)}>Grow</button>
        <button data-testid="fit" onclick={() => wrapper?.fitToContent({ animate: true })}
            >Fit</button
        >
        <button
            data-testid="grow-and-fit"
            onclick={() => {
                hasGrown = true
                wrapper?.fitToContent({ animate: true })
            }}>Grow and fit</button
        >{/if}
    {#if reveal}<button data-testid="reveal" onclick={() => wrapper?.revealRect(reveal)}
            >Reveal</button
        >{/if}
</dialog>
