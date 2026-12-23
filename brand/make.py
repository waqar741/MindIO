"""Builds every logo SVG from one line drawing. Needs fonttools and brotli.
Usage: python3 brand/make.py path/to/hanken-grotesk-latin-wght-normal.woff2"""
import sys
from pathlib import Path
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

OUT = Path(__file__).parent
STEEL, BRASS, FROST = "#15234a", "#e0ac4c", "#e9eef7"
# Three lines of a form. The last one becomes a tick.
LINES = "M20 32H58M20 52H43M20 72H34L46 84L82 36"


def mark(color, scale=1.0, width=8, at=50):
    return (
        f'<path transform="translate({at} 50) scale({scale}) translate(-51 -58)" fill="none" stroke="{color}" '
        f'stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round" d="{LINES}"/>'
    )


def svg(name, box, body):
    (OUT / name).write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}" role="img" aria-label="Tykdo">{body}</svg>\n'
    )


font = instantiateVariableFont(TTFont(sys.argv[1]), {"wght": 680})
glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
k, x, word = 88 / font["head"].unitsPerEm, 0.0, []
for ch in "Tykdo":
    glyph = cmap[ord(ch)]
    pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
    glyphs[glyph].draw(TransformPen(pen, (k, 0, 0, -k, 102 + x, 77)))
    word.append(pen.getCommands())
    x += glyphs[glyph].width * k - (11 if ch == "T" else 3.4)
word, wide = "".join(word), f"0 0 {round(106 + x)} 100"

svg("mark.svg", "0 0 100 100", mark(STEEL, 1.12))
svg("mark-on-dark.svg", "0 0 100 100", mark(BRASS, 1.12))
tile = f'<rect width="100" height="100" rx="23" fill="{STEEL}"/>'
svg("icon.svg", "0 0 100 100", tile + mark(BRASS, 0.84))
svg("icon-small.svg", "0 0 100 100", tile + mark(BRASS, 1.0, 10.5))
svg("icon-square.svg", "0 0 100 100", f'<rect width="100" height="100" fill="{STEEL}"/>' + mark(BRASS, 0.7))
svg("logo.svg", wide, mark(STEEL, 1.12, at=46) + f'<path fill="{STEEL}" d="{word}"/>')
svg("logo-on-dark.svg", wide, mark(BRASS, 1.12, at=46) + f'<path fill="{FROST}" d="{word}"/>')
