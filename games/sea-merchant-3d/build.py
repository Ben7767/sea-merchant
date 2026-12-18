#!/usr/bin/env python3
"""Assemble games/sea-merchant-3d/index.html = the 2D game (unchanged) + Three.js + the 3D scene layer."""
import pathlib,re
here=pathlib.Path(__file__).parent;base=(here.parent/'sea-merchant-2'/'index.html').read_text(encoding='utf-8')
three=(here/'src'/'three.min.js').read_text(encoding='utf-8');scene=(here/'src'/'scene3d.js').read_text(encoding='utf-8')
assert '</body>' in base
out=base.replace('</body>','<script>'+three+'</script><script>'+scene+'</script></body>',1)
(here/'index.html').write_text(out,encoding='utf-8');print('wrote',len(out))
