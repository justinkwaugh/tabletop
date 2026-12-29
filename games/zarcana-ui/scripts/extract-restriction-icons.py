#!/usr/bin/env python3
"""Takes the restriction icons, as drawn, from page 3 of the 5th edition of Zarcana's rules.

    python3 extract-restriction-icons.py ZarcanaRules5e.pdf > ../src/lib/board/restrictionIcons.ts

Needs pdftocairo (Poppler). Each icon is a list of shapes, back to front, painted in ink or paper.
"""
import re
import subprocess
import sys
from xml.etree import ElementTree

SVG = "{http://www.w3.org/2000/svg}"
HREF = "{http://www.w3.org/1999/xlink}href"
# Where each stands on the page, in points: left, top, right, bottom.
BOXES = {
    "upright": (61, 350, 90, 393),
    "lying": (53, 398, 97, 426),
    "onCard": (48, 438, 103, 477),
    "population": (48, 485, 103, 521),
    "handLimit": (53, 532, 97, 577),
    "standUp": (55, 587, 96, 628),
}
MARGIN = 1


def matrix(transform):
    if not transform:
        return (1, 0, 0, 1, 0, 0)
    kind, inside = re.match(r"(\w+)\(([^)]*)\)", transform).groups()
    values = [float(value) for value in re.split("[ ,]+", inside.strip())]
    return tuple(values) if kind == "matrix" else (1, 0, 0, 1, *values)


def times(a, b):
    return (
        a[0] * b[0] + a[2] * b[1],
        a[1] * b[0] + a[3] * b[1],
        a[0] * b[2] + a[2] * b[3],
        a[1] * b[2] + a[3] * b[3],
        a[0] * b[4] + a[2] * b[5] + a[4],
        a[1] * b[4] + a[3] * b[5] + a[5],
    )


def moved(path, m):
    """The path's commands, each with its points where they lie on the page."""
    commands = []
    for command, inside in re.findall(r"([MLCZ])([^MLCZ]*)", path):
        n = [float(value) for value in re.findall(r"-?[\d.]+", inside)]
        commands.append(
            (
                command,
                [
                    (m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5])
                    for x, y in zip(n[::2], n[1::2])
                ],
            )
        )
    return commands


def tone(colour):
    if colour in (None, "none"):
        return None
    return "paper" if colour.startswith("rgb(100%") else "ink"


def shapes(root):
    named = {element.get("id"): element for element in root.iter() if element.get("id")}

    def walk(element, m):
        if element.tag in (f"{SVG}defs", f"{SVG}clipPath", f"{SVG}symbol"):
            return
        fill = element.get("fill")
        m = times(m, matrix(element.get("transform")))
        if element.tag == f"{SVG}use":
            at = (1, 0, 0, 1, float(element.get("x", 0)), float(element.get("y", 0)))
            for path in named[element.get(HREF)[1:]].iter(f"{SVG}path"):
                yield moved(path.get("d"), times(m, at)), "figure", None, 0
            return
        if element.tag == f"{SVG}path" and element.get("d"):
            width = float(element.get("stroke-width", 0)) * m[0]
            yield moved(element.get("d"), m), tone(fill), tone(element.get("stroke")), width
        for child in element:
            yield from walk(child, m)

    yield from walk(root, (1, 0, 0, 1, 0, 0))


def main():
    page = subprocess.run(
        ["pdftocairo", "-svg", "-f", "3", "-l", "3", sys.argv[1], "-"],
        check=True,
        capture_output=True,
    ).stdout
    icons = {name: [] for name in BOXES}
    for commands, fill, stroke, width in shapes(ElementTree.fromstring(page)):
        points = [point for _, inside in commands for point in inside]
        for name, (left, top, right, bottom) in BOXES.items():
            if points and all(left <= x <= right and top <= y <= bottom for x, y in points):
                icons[name].append((commands, fill, stroke, width, points))
    print("// Taken by scripts/extract-restriction-icons.py from the 5th edition of Zarcana's rules: each")
    print("// restriction's icon, as shapes from back to front in points. Do not edit by hand.")
    print("export type IconShape = {")
    print("    d: string\n    fill?: 'ink' | 'paper'\n    stroke?: 'ink' | 'paper' | 'edge'\n}")
    print("export const ICON_LINE = 1.66\n")
    print("export const RESTRICTION_ICONS = {")
    for name, parts in icons.items():
        points = [point for part in parts for point in part[4]]
        left = min(x for x, _ in points) - MARGIN
        top = min(y for _, y in points) - MARGIN
        size = [max(p[axis] for p in points) + MARGIN - (left, top)[axis] for axis in (0, 1)]
        print(f"    {name}: {{\n        width: {size[0]:.1f},\n        height: {size[1]:.1f},\n        shapes: [")
        for commands, fill, stroke, _, _ in parts:
            # The 3 stands on a black pyramid, the 6 on a white card.
            fill = ("paper" if name == "population" else "ink") if fill == "figure" else fill
            if name == "population" and stroke == "ink" and fill != "paper":
                # Drawn small, the crowd's black pyramids run together: each is thinly edged in paper
                # instead, and its own black edge left out.
                if fill is None:
                    continue
                stroke = "edge"
            d = "".join(
                command + " ".join(f"{x - left:.1f} {y - top:.1f}" for x, y in inside)
                for command, inside in commands
                if command == "Z" or inside
            )
            d = re.sub(r"M[\d. -]+$", "", d)
            paint = "".join(
                f", {key}: '{value}'" for key, value in (("fill", fill), ("stroke", stroke)) if value
            )
            print(f"            {{ d: '{d}'{paint} }},")
        print("        ]\n    },")
    print("} as const satisfies Record<")
    print("    string,\n    { width: number; height: number; shapes: readonly IconShape[] }\n>")


main()
