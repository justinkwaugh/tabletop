export interface WorkspaceTab {
    id: string
    label: string
    shortLabel?: string
    optional?: boolean
    closable?: boolean
    /** Its pane can be shown as a strip: no tab row, and as tall as its content. */
    strip?: boolean
}

/** A choice about a tab's content, offered at the top of its pane's menu while the tab is open. */
export interface WorkspaceTabOption {
    label: string
    value: string
    choices: readonly { value: string; label: string }[]
    onSelect: (value: string) => void
}

export interface WorkspaceFixedPane {
    target: HTMLElement | undefined
    tabs: readonly string[]
    label: string
    deletable?: boolean
}

export interface WorkspaceAttention {
    tab: string
    label: string
}
