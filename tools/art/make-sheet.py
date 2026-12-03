# Builds the art kit review sheet from the master SVGs.
# Usage: python3 -I tools/art/make-sheet.py web/src/art docs/storyboards/art-kit.html
import os, re, sys
ART, OUT = sys.argv[1], sys.argv[2]

def load(rel):
    s = open(os.path.join(ART, rel)).read()
    vb = [float(v) for v in re.search(r'viewBox="([^"]+)"', s).group(1).split()]
    inner = re.sub(r'^<svg[^>]*>\s*', '', s.strip())
    inner = re.sub(r'</svg>\s*$', '', inner)
    return vb, inner

def nested(rel, x0=0, y0=0, k=1):
    (mx, my, w, h), inner = load(rel)
    return f'<svg x="{x0+mx*k:.1f}" y="{y0+my*k:.1f}" width="{w*k:.1f}" height="{h*k:.1f}" viewBox="{mx} {my} {w} {h}" overflow="visible">{inner}</svg>'

SKY = {
 'jurassic': ('#1f6ab8', '#6ab8e0', '#e8f6c0', '#5aa02e'),
 'first': ('#061a40', '#0c4a80', '#3fc3c9', '#2f8f8a'),
 'cambrian': ('#05235e', '#0d5fc0', '#3cc0ee', '#ddb072'),
 'devonian': ('#0a0826', '#241e66', '#6a5cf0', '#3e3078'),
 'asteroid': ('#120526', '#4a1060', '#ff5a2a', '#3a1230'),
 'paleocene': ('#41608e', '#9eb2c6', '#f2ddb0', '#928250'),
 'stone': ('#1c0f4c', '#7a2a78', '#ff8a4a', '#a8462a'),
 'holocene': ('#2a2aa0', '#e87a8a', '#ffd88a', '#b06e30'),
 'cities': ('#070c34', '#1a2880', '#5a78ff', '#303e8c'),
 'ice': ('#2f62a0', '#79b4de', '#eaf8ff', '#b6d8ee'),
 'night': ('#06041a', '#1a1050', '#4a3aa0', '#4a5a9e'),
}

def card(rel, era, name, note, floating=False):
    (mx, my, w, h), _ = load(rel)
    a, b, c, g = SKY[era]
    pad = max(w, h) * .12
    gb = 0 if floating else h * .16
    vb = f'{mx-pad:.1f} {my-pad:.1f} {w+2*pad:.1f} {h+pad+(pad if floating else gb):.1f}'
    ground = '' if floating else f'<rect x="-9999" y="0" width="19999" height="9999" fill="{g}"/><rect x="-9999" y="0" width="19999" height="{max(2,h*.012):.1f}" fill="#fff" opacity=".35"/>'
    return (f'<figure class="cd"><div class="art" style="background:linear-gradient({a},{b} 60%,{c})">'
            f'<svg viewBox="{vb}" preserveAspectRatio="xMidYMax meet" role="img" aria-label="{name}">{ground}{nested(rel)}</svg></div>'
            f'<figcaption><b>{name}</b><span>{note}</span><code>{rel}</code></figcaption></figure>')

GECKO = [('gecko/walk.svg', 'jurassic', 'Walk', 'The master. Every pose reuses its parts.'),
         ('gecko/hatch.svg', 'jurassic', 'Hatch', 'Stop 01: head and hands out, cap on its head.'),
         ('gecko/cheer.svg', 'holocene', 'Cheer', 'Summit and best trade: head up, happy eyes, a step forward. The flag is its own prop.'),
         ('gecko/startled.svg', 'asteroid', 'Startled', 'Asteroid and worst trade: wide eye, tail up.'),
         ('gecko/mark.svg', 'night', 'Mark', 'Head only, for the brand row and the favicon.')]
PERSONAS = [('creatures/ancient-one.svg', 'first', 'Ancient One', 'Coelacanth. "I was here before the giants."', True),
            ('creatures/survivor.svg', 'ice', 'Survivor', 'Cockroach. "I survived the asteroid."', False),
            ('creatures/fossil-collector.svg', 'stone', 'Fossil Collector', 'Archaeologist gecko. "I dig."', False),
            ('creatures/hatchling-hunter.svg', 'jurassic', 'Hatchling Hunter', 'Egg-thief raptor. "I find them before they hatch."', False),
            ('creatures/fire-starter.svg', 'night', 'Fire Starter', 'Fire-breather. "I live in the meme plains."', False),
            ('creatures/grazer.svg', 'holocene', 'Grazer', 'Herd sauropod. "Slow, steady, still standing."', False),
            ('creatures/shellback.svg', 'paleocene', 'Shellback', 'Tortoise. "Diamond shell."', False),
            ('creatures/mayfly.svg', 'devonian', 'Mayfly', 'Mayfly. "I live fast."', True)]
ERA_CREATURES = [('creatures/jellyfish.svg', 'cambrian', 'Jellyfish', 'Cambrian ecosystem tokens, sized by market cap.', True),
                 ('creatures/trilobite.svg', 'cambrian', 'Trilobite', 'Cambrian floor dwellers.', False),
                 ('creatures/shrew.svg', 'paleocene', 'Shrew', 'Paleocene survivors; your tokens alive today.', False),
                 ('creatures/grazer.svg', 'jurassic', 'Giant', 'The Grazer, scaled up and tinted: FTX and Alameda in the Jurassic.', False)]
FLORA = [('flora/lava-rocks.svg', 'asteroid', 'Lava rocks', 'Hadean, Asteroid'),
         ('flora/reef.svg', 'cambrian', 'Reef', 'First life, Cambrian'),
         ('flora/fern.svg', 'paleocene', 'Fern', 'Devonian, Paleocene'),
         ('flora/cycad.svg', 'jurassic', 'Cycad', 'Jurassic'),
         ('flora/conifer.svg', 'paleocene', 'Conifer', 'Jurassic, Paleocene, Holocene'),
         ('flora/grass.svg', 'stone', 'Grass', 'Stone Age, Holocene'),
         ('flora/first-cities.svg', 'cities', 'First Cities', 'Spot SOL ETF hall and the Firedancer tower'),
         ('flora/ice.svg', 'ice', 'Ice', 'Ice Age, Today')]
PROPS = [('props/egg.svg', 'night', 'Egg', 'Incubating, the hatch, the raptor\'s prize.', False),
         ('props/flag.svg', 'holocene', 'Summit flag', 'Planted at the all-time high and your best trade.', False),
         ('props/bone.svg', 'paleocene', 'Bone', 'Fossils in the deep ground bands.', True),
         ('props/ammonite.svg', 'paleocene', 'Ammonite', 'Fossils in the deep ground bands.', True)]

# The line-up, to scale, on one ground.
K, GY = 1.0, 300
line = [('gecko/walk.svg', 130), ('creatures/shrew.svg', 290), ('creatures/survivor.svg', 420), ('creatures/shellback.svg', 620), ('creatures/fire-starter.svg', 820),
        ('creatures/hatchling-hunter.svg', 1060), ('creatures/fossil-collector.svg', 1270), ('creatures/grazer.svg', 1560), ('props/egg.svg', 1760)]
lineup = ''.join(nested(r, x, GY, K) for r, x in line)
lineup += nested('creatures/mayfly.svg', 470, 120, K) + nested('creatures/ancient-one.svg', 980, 110, K) + nested('creatures/jellyfish.svg', 1760, 120, .8)
hero = (f'<svg viewBox="0 0 1860 360" preserveAspectRatio="xMidYMax slice" role="img" aria-label="The cast to scale">'
        f'<defs><linearGradient id="hs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c0f4c"/><stop offset=".6" stop-color="#7a2a78"/><stop offset="1" stop-color="#ff8a4a"/></linearGradient>'
        f'<radialGradient id="hg"><stop offset="0" stop-color="#ffd06a" stop-opacity=".8"/><stop offset="1" stop-color="#ffd06a" stop-opacity="0"/></radialGradient></defs>'
        f'<rect width="1860" height="360" fill="url(#hs)"/><ellipse cx="930" cy="300" rx="1100" ry="120" fill="url(#hg)"/>'
        f'<path d="M0,240 C300,210 600,250 930,226 C1260,204 1560,246 1860,224 L1860,300 L0,300Z" fill="#863422" opacity=".55"/>'
        f'<rect x="0" y="{GY}" width="1860" height="60" fill="#a8462a"/><rect x="0" y="{GY}" width="1860" height="5" fill="#ffc080"/>{lineup}</svg>')

def grid(items, cls='g4'):
    return f'<div class="{cls}">' + ''.join(card(*it) if len(it) == 5 else card(*it, False) for it in items) + '</div>'

html = f'''<title>Gecko Art Kit</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700&display=swap" rel="stylesheet">
<style>
/* VOICE occasion: a character and props sheet, quiet page around bright art
   IDEA a model sheet from an animation studio: the cast to scale on one ground, then each piece on its own card
   PICTURE the line-up of every creature to scale at dusk
   COLOUR white sheet (night in dark); era skies on the cards carry the colour
   TYPE Outfit 700 headings, Outfit 500 text
   LAYOUT line-up full width under a modest title; cards 4-up, 2-up on phones */
:root{{color-scheme:light dark;--bg:light-dark(#ffffff,#100e1f);--ink:light-dark(#17142b,#f2f0fa);--mute:light-dark(#66637a,#a9a6c0);--line:light-dark(#e8e6f0,#2a2744)}}
:root[data-theme=light]{{color-scheme:light}}
:root[data-theme=dark]{{color-scheme:dark}}
*{{box-sizing:border-box;min-width:0}}
body{{background:var(--bg);color:var(--ink);font:500 16px/1.5 Outfit,system-ui,sans-serif;margin:0;overflow-x:clip}}
.band{{padding-block:clamp(18px,3vw,36px);padding-left:max(5vw,16px,env(safe-area-inset-left,0px));padding-right:max(5vw,16px,env(safe-area-inset-right,0px))}}
.in{{max-width:1240px;margin:0 auto}}
h1{{font:700 clamp(32px,4.4vw,50px)/1.05 Outfit,sans-serif;letter-spacing:-.02em;margin:0 0 8px}}
h2{{font:700 clamp(22px,2.4vw,30px)/1.1 Outfit,sans-serif;margin:0 0 4px}}
.lede{{max-width:72ch;margin:0;font-size:17px}}
.note{{color:var(--mute);font-size:14px;margin:0 0 14px;max-width:80ch}}
.hero{{margin-top:16px;border-radius:16px;overflow:hidden;line-height:0}}
.hero svg{{width:100%;height:auto;min-height:220px;display:block}}
.g4{{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px 14px}}
.g5{{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:18px 14px}}
@media(max-width:900px){{.g4,.g5{{grid-template-columns:repeat(2,minmax(0,1fr))}}}}
.cd{{margin:0}}
.art{{aspect-ratio:4/3;border-radius:12px;overflow:hidden}}
.art svg{{width:100%;height:100%;display:block}}
figcaption b{{display:block;font-weight:700;font-size:15px;margin-top:8px}}
figcaption span{{display:block;font-size:13.5px;color:var(--mute);line-height:1.4}}
figcaption code{{display:block;font:500 12.5px/1.4 ui-monospace,monospace;color:var(--mute);margin-top:2px;overflow-wrap:anywhere}}
</style>
<div class="band"><div class="in">
<h1>The gecko and its world</h1>
<p class="lede">Master art for Origins: the gecko in four poses, the eight persona creatures, the era creatures, flora for every era, fossils and props. Flat fills, no outlines, lit from above, one eye for everyone.</p>
<div class="hero">{hero}</div>
<p class="note" style="margin-top:8px">The cast to scale on one ground. Rules for drawing more are in docs/CHARACTER.md.</p>
</div></div>
<div class="band"><div class="in"><h2>The gecko</h2><p class="note">Lime green, three spots, a curled tail, one big eye. Poses reuse the master's parts.</p><div class="g5">{''.join(card(*g) for g in GECKO)}</div></div></div>
<div class="band"><div class="in"><h2>Personas</h2><p class="note">The species reveal at stop 09. Each one is a badge of honour, never a roast.</p>{grid(PERSONAS)}</div></div>
<div class="band"><div class="in"><h2>Era creatures</h2><p class="note">Ecosystem tokens drawn as animals, sized by market cap or by your position.</p>{grid(ERA_CREATURES)}</div></div>
<div class="band"><div class="in"><h2>Flora and foreground</h2><p class="note">Big shapes to crop into the bottom corners of a frame. Each era has at least one.</p>{grid(FLORA)}</div></div>
<div class="band"><div class="in"><h2>Fossils and props</h2><p class="note">Fossils sit in the deep bands of the ground; the renderer adds glows and cast shadows.</p>{grid(PROPS)}</div></div>
'''
open(OUT, 'w').write(html)
print('ok', len(html))
