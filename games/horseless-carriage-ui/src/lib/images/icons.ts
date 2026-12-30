/** Line drawings in a square of 20, for places and for the steps of a year. */
export const ICONS = {
    garage: 'M2 18V7L10 2 18 7V18ZM6 18V11H14V18',
    flag: 'M4 19V2M4 3H17L14 7 17 11H4',
    factory: 'M2 18V6L7.5 9.5V6L13 9.5V2H18V18Z',
    market: 'M2 2H18V18H2ZM7.3 2V18M12.7 2V18M2 7.3H18M2 12.7H18',
    flask: 'M7 2H13M8.4 2V8L3 16.5V18H17V16.5L11.6 8V2M6 13H14',
    chart: 'M7 4H3.5V18H16.5V4H13M7 2H13V6H7ZM6.8 10H11M9 14H13.2',
    tag: 'M2 2H10.5L18.5 10 10 18.5 2 10.5ZM6.2 6.2V6.3',
    swap: 'M6 18V3M2 7 6 3 10 7M14 2V17M10 13 14 17 18 13',
    buyer: 'M10 9.6A3.8 3.8 0 1 0 10 2 3.8 3.8 0 0 0 10 9.6ZM2.5 18C2.8 14.5 5.5 12.8 10 12.8S17.2 14.5 17.5 18Z'
} as const

export type IconName = keyof typeof ICONS
