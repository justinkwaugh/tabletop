const clock = new Intl.DateTimeFormat([], {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
})

export function clockTime(date: Date): string {
    return clock.format(date)
}
