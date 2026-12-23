"""Opens every generated font with fontTools: full decompile, cmap and drawable outlines."""
import glob, sys
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import RecordingPen
bad = 0
for f in sorted(sys.argv[1:] or glob.glob('out/*.ttf')):
    try:
        t = TTFont(f, checkChecksums=2); [t[k] for k in t.keys()]; gs, cm = t.getGlyphSet(), t.getBestCmap()
        for g in cm.values(): gs[g].draw(RecordingPen())
        print(f, 'ok', len(cm), 'characters')
    except Exception as e: bad += 1; print(f, 'FAILED', repr(e)[:200])
sys.exit(bad > 0)
