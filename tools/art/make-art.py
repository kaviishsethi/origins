# How the first Origins master SVGs were drawn (1 Dec 2026). The SVGs in web/src/art are now the source of
# truth and may be edited by hand, so this refuses to overwrite a file unless --force is given.
# Usage: python3 -I tools/art/make-art.py web/src/art [--force]
import math, os, sys

OUT = sys.argv[1]
FORCE = '--force' in sys.argv
INK = '#15122a'

def n(v):
    s = f'{v:.1f}'
    return s[:-2] if s.endswith('.0') else s

def write(path, viewbox, title, body):
    full = os.path.join(OUT, path)
    if os.path.exists(full) and not FORCE:
        print('kept', path)
        return
    with open(full, 'w') as fh:
        fh.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{viewbox}">\n<title>{title}</title>\n{body.strip()}\n</svg>\n')

def eye(cx, cy, r, look=1.0):
    return (f'<circle cx="{n(cx)}" cy="{n(cy)}" r="{n(r)}" fill="#fff"/>'
            f'<circle cx="{n(cx + r*.24*look)}" cy="{n(cy)}" r="{n(r*.59)}" fill="{INK}"/>'
            f'<circle cx="{n(cx - r*.02)}" cy="{n(cy - r*.29)}" r="{n(r*.23)}" fill="#fff"/>')

# ---------------------------------------------------------------- the gecko (master: v2 storyboard, approved)
G = dict(base='#7cc63a', shade='#4f9a26', deep='#3d7a1f', light='#c4f07a', spot='#5aa82c', tail='#62b030', tail_light='#9ade55', blush='#ff9a8a', mouth='#2f6a16')
FAR_LEGS = f'''<g stroke="{G['deep']}" stroke-width="7" stroke-linecap="round" fill="none"><path d="M-20,-14 Q-28,-6 -32,0"/><path d="M28,-14 Q34,-6 40,0"/></g>
<g fill="{G['deep']}"><circle cx="-34" cy="0" r="3.5"/><circle cx="-29" cy="1" r="3.5"/><circle cx="38" cy="0" r="3.5"/><circle cx="43" cy="1" r="3.5"/></g>'''
TAIL = f'''<path d="M-34,-24 C-62,-26 -92,-20 -104,-34 C-114,-46 -100,-60 -88,-52 C-96,-50 -100,-42 -94,-36 C-84,-26 -62,-14 -32,-12Z" fill="{G['tail']}"/>
<path d="M-40,-22 C-64,-22 -88,-18 -100,-33" fill="none" stroke="{G['tail_light']}" stroke-width="3" stroke-linecap="round" opacity=".8"/>'''
BODY = f'''<path d="M-42,-20 C-42,-40 -10,-46 18,-42 C38,-39 50,-30 48,-20 C46,-11 30,-8 12,-8 L-28,-8 C-38,-8 -42,-13 -42,-20Z" fill="{G['base']}"/>
<path d="M-41,-16 C-30,-12 0,-11 46,-19 C44,-11 30,-8 12,-8 L-28,-8 C-36,-8 -40,-11 -41,-16Z" fill="{G['shade']}"/>
<path d="M-34,-33 C-16,-42 14,-43 34,-36" fill="none" stroke="{G['light']}" stroke-width="4" stroke-linecap="round"/>
<g fill="{G['spot']}"><ellipse cx="-22" cy="-29" rx="5" ry="3"/><ellipse cx="-4" cy="-32" rx="5.5" ry="3"/><ellipse cx="15" cy="-31" rx="5" ry="3"/></g>'''
HEAD = f'''<path d="M34,-34 C40,-50 72,-52 78,-38 C82,-28 70,-22 54,-22 C42,-22 32,-26 34,-34Z" fill="{G['base']}"/>
<path d="M36,-28 C46,-24 66,-23 79,-34 C78,-26 68,-22 54,-22 C44,-22 37,-24 36,-28Z" fill="{G['shade']}"/>
<path d="M42,-44 C52,-50 66,-50 74,-44" fill="none" stroke="{G['light']}" stroke-width="3.5" stroke-linecap="round"/>
<ellipse cx="54" cy="-28" rx="4.5" ry="2.5" fill="{G['blush']}" opacity=".55"/>'''
EYE = f'''<circle cx="60" cy="-38" r="8.5" fill="#fff"/><circle cx="62" cy="-38" r="5" fill="{INK}"/><circle cx="60" cy="-40.5" r="2" fill="#fff"/>
<path d="M51,-45 Q60,-50 69,-45" fill="none" stroke="{G['shade']}" stroke-width="2.5" stroke-linecap="round"/>'''
EYE_HAPPY = f'<path d="M52,-37 Q60,-46 68,-37" fill="none" stroke="{INK}" stroke-width="3.5" stroke-linecap="round"/>'
EYE_WIDE = f'''<circle cx="60" cy="-39" r="10.5" fill="#fff"/><circle cx="62" cy="-39" r="3.2" fill="{INK}"/><circle cx="60.5" cy="-41.5" r="1.4" fill="#fff"/>
<path d="M49,-52 Q58,-58 69,-53" fill="none" stroke="{G['shade']}" stroke-width="2.5" stroke-linecap="round"/>'''
MOUTH = f'<path d="M67,-28 Q72,-28 76,-31" stroke="{G["mouth"]}" stroke-width="2" fill="none" stroke-linecap="round"/>'
MOUTH_SMILE = f'<path d="M63,-29 Q70,-24 77,-31" stroke="{G["mouth"]}" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
MOUTH_O = f'<ellipse cx="73" cy="-28" rx="2.6" ry="3.3" fill="{G["mouth"]}"/>'
TOES = lambda pts, c: f'<g fill="{c}">' + ''.join(f'<circle cx="{n(x)}" cy="{n(y)}" r="4"/>' for x, y in pts) + '</g>'
NEAR_BACK_LEG = f'<path d="M-26,-14 Q-36,-6 -40,0" stroke="{G["base"]}" stroke-width="8" stroke-linecap="round" fill="none"/>' + TOES([(-44, 0), (-38, 1.5), (-32, .5)], G['base'])
NEAR_FRONT_LEG = f'<path d="M22,-13 Q30,-6 32,0" stroke="{G["base"]}" stroke-width="8" stroke-linecap="round" fill="none"/>' + TOES([(30, .5), (36, 1.5), (42, 0)], G['base'])

walk = FAR_LEGS + TAIL + BODY + HEAD + EYE + MOUTH + NEAR_BACK_LEG + NEAR_FRONT_LEG
write('gecko/walk.svg', '-118 -62 204 68', 'Gecko, walk (master)', walk)

raised = (f'<path d="M22,-14 Q36,-16 46,-24" stroke="{G["base"]}" stroke-width="8" stroke-linecap="round" fill="none"/>'
          + TOES([(48, -30), (51, -25), (50, -19)], G['base']))
cheer = (FAR_LEGS + f'<g transform="rotate(-10 -34 -20)">{TAIL}</g>' + BODY + f'<g transform="rotate(-14 40 -30)">{HEAD}{EYE_HAPPY}{MOUTH_SMILE}</g>' + NEAR_BACK_LEG + raised)
write('gecko/cheer.svg', '-118 -76 204 82', 'Gecko, cheer (summit, best trade; the flag is a separate prop)', cheer)

alarm = '<g stroke="#ffd23a" stroke-width="3.5" stroke-linecap="round"><path d="M48,-62 L42,-72"/><path d="M60,-66 L60,-78"/><path d="M72,-62 L78,-72"/></g>'
startled = (FAR_LEGS + f'<g transform="rotate(14 -34 -20)">{TAIL}</g>' + BODY + HEAD + EYE_WIDE + MOUTH_O + NEAR_BACK_LEG + NEAR_FRONT_LEG + alarm)
write('gecko/startled.svg', '-118 -82 204 88', 'Gecko, startled (asteroid, worst trade)', startled)

SHELL, SHELL_SHADE, SPECK = '#fff3df', '#f0d2a2', '#f5b878'
hatch = (f'<ellipse cx="-4" cy="-50" rx="20" ry="11" fill="{G["base"]}"/>'
         f'<path d="M-34,-46 L-24,-56 L-14,-46 L-4,-58 L6,-46 L16,-56 L26,-46 L34,-50 C36,-20 22,0 0,0 C-22,0 -36,-20 -34,-46Z" fill="{SHELL}"/>'
         f'<path d="M20,-50 C30,-34 28,-10 8,-1 C24,-4 35,-20 34,-48Z" fill="{SHELL_SHADE}"/>'
         f'<g fill="{SPECK}"><circle cx="-14" cy="-24" r="4"/><circle cx="6" cy="-14" r="3"/><circle cx="-22" cy="-8" r="2.6"/><circle cx="14" cy="-34" r="2.6"/></g>'
         f'<ellipse cx="-18" cy="-30" rx="5" ry="10" fill="#fff" opacity=".8"/>'
         f'<g stroke="{G["base"]}" stroke-width="7" stroke-linecap="round" fill="none"><path d="M-14,-58 Q-22,-52 -24,-47"/><path d="M14,-58 Q21,-52 22,-48"/></g>'
         + TOES([(-27, -46), (-22, -44), (-17, -45)], G['base']) + TOES([(18, -46), (23, -44), (28, -46)], G['base'])
         + f'<g transform="translate(-54,-36)">{HEAD}{EYE}{MOUTH_SMILE}</g>'
         + f'<g transform="rotate(-16 0 -86)"><path d="M-18,-84 C-14,-104 16,-104 22,-84 L14,-90 L6,-82 L-2,-91 L-10,-82Z" fill="{SHELL}"/><path d="M12,-100 C20,-96 22,-90 22,-84 L14,-90Z" fill="{SHELL_SHADE}"/></g>')
write('gecko/hatch.svg', '-40 -112 80 114', 'Gecko, hatching (stop 01)', hatch)

write('gecko/mark.svg', '31 -54 53 35', 'Gecko head mark (brand row, favicon)', HEAD + EYE + MOUTH)

# ---------------------------------------------------------------- personas
helmet = ('<path d="M40,-46 C40,-68 76,-70 78,-48Z" fill="#ead6a4"/>'
          '<path d="M64,-66 C74,-62 78,-54 78,-48 L68,-48 C70,-54 69,-60 64,-66Z" fill="#c9ae72"/>'
          '<path d="M46,-58 C50,-64 57,-66 63,-65" stroke="#fff6d8" stroke-width="3" stroke-linecap="round" fill="none"/>'
          '<path d="M41,-50.5 L77.5,-50.5" stroke="#8a5a2a" stroke-width="4"/>'
          '<ellipse cx="59" cy="-46.5" rx="27" ry="4.5" fill="#b8975c"/>')
bone_small = ('<g transform="translate(88,-29) rotate(-8)"><rect x="-14" y="-2.6" width="28" height="5.2" rx="2.6" fill="#f6ead0"/>'
              '<g fill="#f6ead0"><circle cx="-15" cy="-3.6" r="4"/><circle cx="-15" cy="3.6" r="4"/><circle cx="15" cy="-3.6" r="4"/><circle cx="15" cy="3.6" r="4"/></g>'
              '<path d="M-12,2 L12,2" stroke="#d8c49a" stroke-width="1.6"/></g>')
write('creatures/fossil-collector.svg', '-118 -72 226 78', 'Fossil Collector: archaeologist gecko',
      FAR_LEGS + TAIL + BODY + HEAD + EYE + helmet + bone_small + NEAR_BACK_LEG + NEAR_FRONT_LEG)

C = dict(base='#3d5fb0', shade='#2a4288', light='#6f8fe0', fin='#5a7ad0', spot='#c8d8ff')
spots = ''.join(f'<ellipse cx="{x}" cy="{y}" rx="{a}" ry="{b}" fill="{C["spot"]}"/>' for x, y, a, b in
                [(-50, -8, 5, 3), (-30, 4, 6, 3.5), (-10, -12, 4, 2.5), (8, 6, 5, 3), (24, -10, 4, 2.5), (-62, 8, 4, 2.5), (-36, -18, 3.5, 2), (-4, 14, 3.5, 2)])
write('creatures/ancient-one.svg', '-138 -60 222 106', 'Ancient One: coelacanth (swimmer, origin at body centre)', f'''
<path d="M-80,0 C-96,-26 -112,-34 -126,-30 C-118,-14 -112,-6 -108,0 C-112,6 -118,14 -126,30 C-112,34 -96,26 -80,0Z" fill="{C['base']}"/>
<path d="M-108,0 C-116,-7 -128,-7 -136,0 C-128,7 -116,7 -108,0Z" fill="{C['light']}"/>
<path d="M-20,-26 C-26,-44 -40,-52 -52,-48 C-46,-38 -38,-30 -30,-24Z" fill="{C['shade']}"/>
<path d="M10,-31 C6,-50 -6,-58 -16,-54 C-10,-44 -4,-36 2,-30Z" fill="{C['fin']}"/>
<path d="M70,0 C60,-28 10,-36 -30,-28 C-60,-22 -78,-10 -84,0 C-78,10 -60,22 -30,26 C10,30 60,26 70,0Z" fill="{C['base']}"/>
<path d="M68,6 C52,22 10,30 -30,26 C-60,22 -78,10 -84,0 C-60,10 -10,16 68,6Z" fill="{C['shade']}"/>
<path d="M58,-14 C40,-26 0,-32 -30,-26" fill="none" stroke="{C['light']}" stroke-width="4" stroke-linecap="round"/>
{spots}
<path d="M40,-18 C34,-6 34,6 40,16" fill="none" stroke="{C['shade']}" stroke-width="3" stroke-linecap="round"/>
<path d="M12,14 C6,30 -8,42 -20,40 C-16,28 -6,18 6,13Z" fill="{C['fin']}"/>
<path d="M-38,22 C-44,36 -56,44 -64,40 C-58,30 -52,24 -46,20Z" fill="{C['fin']}"/>
{eye(52, -6, 7.5)}
<path d="M68,5 Q62,9 57,7" fill="none" stroke="{C['shade']}" stroke-width="2.5" stroke-linecap="round"/>''')

R = dict(base='#8a4a2a', shade='#5e2e1a', deep='#4a2414', mid='#a85a32', light='#e8a070', sheen='#ffd8bc')
write('creatures/survivor.svg', '-78 -80 206 84', 'Survivor: cockroach', f'''
<g stroke="{R['deep']}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M20,-14 L34,-6 L42,0"/><path d="M-10,-13 L-12,-5 L-18,0"/><path d="M-38,-13 L-50,-7 L-60,0"/></g>
<g stroke="{R['shade']}" stroke-width="2.6" stroke-linecap="round" fill="none"><path d="M74,-28 C88,-58 108,-64 124,-56"/><path d="M70,-29 C76,-60 92,-74 110,-76"/></g>
<path d="M-58,-18 L-72,-24 M-58,-15 L-74,-14" stroke="{R['shade']}" stroke-width="3" stroke-linecap="round"/>
<path d="M-60,-20 C-60,-48 20,-56 46,-36 C56,-28 52,-14 38,-12 L-50,-12 C-58,-12 -60,-16 -60,-20Z" fill="{R['base']}"/>
<path d="M-59,-17 C-30,-13 20,-13 49,-22 C48,-14 42,-12 38,-12 L-50,-12 C-56,-12 -59,-14 -59,-17Z" fill="{R['shade']}"/>
<path d="M46,-34 C14,-34 -24,-28 -58,-22" fill="none" stroke="{R['shade']}" stroke-width="2.5" stroke-linecap="round"/>
<path d="M-42,-38 C-22,-47 8,-48 26,-42" fill="none" stroke="{R['sheen']}" stroke-width="5" stroke-linecap="round" opacity=".6"/>
<ellipse cx="-24" cy="-30" rx="10" ry="3" fill="{R['sheen']}" opacity=".35"/>
<path d="M38,-40 C48,-50 68,-46 72,-32 C74,-22 62,-16 46,-16 C40,-24 36,-32 38,-40Z" fill="{R['mid']}"/>
<path d="M44,-42 C52,-47 62,-45 67,-39" stroke="{R['light']}" stroke-width="3" stroke-linecap="round" fill="none"/>
<circle cx="72" cy="-20" r="11" fill="{R['shade']}"/>
{eye(75, -23, 5.5)}
<g stroke="#6a3420" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M30,-13 L46,-6 L54,0"/><path d="M0,-12 L4,-5 L-2,0"/><path d="M-30,-12 L-42,-6 L-54,0"/></g>''')

P = dict(base='#ff8a3a', shade='#c85a20', deep='#9a3a14', thigh='#e0702a', light='#ffc07a', crest='#2fb8a0')
write('creatures/hatchling-hunter.svg', '-122 -120 226 124', 'Hatchling Hunter: egg-thief raptor', f'''
<path d="M-8,-42 L-16,-20 L-8,0 L4,0" fill="none" stroke="{P['deep']}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M-26,-58 C-58,-64 -90,-68 -114,-62 C-92,-54 -60,-46 -22,-42Z" fill="{P['base']}"/>
<path d="M-104,-64 L-120,-72 L-110,-62 L-122,-58 L-106,-58Z" fill="{P['crest']}"/>
<g stroke="{P['shade']}" stroke-width="4" stroke-linecap="round"><path d="M-50,-61 L-46,-50"/><path d="M-70,-63 L-66,-54"/><path d="M-88,-64 L-85,-57"/></g>
<path d="M-30,-56 C-20,-76 20,-78 36,-64 C44,-56 36,-42 20,-40 L-20,-40 C-34,-40 -38,-48 -30,-56Z" fill="{P['base']}"/>
<path d="M-33,-48 C-10,-42 20,-44 40,-54 C38,-44 30,-40 20,-40 L-20,-40 C-28,-40 -33,-43 -33,-48Z" fill="{P['shade']}"/>
<path d="M-22,-64 C-6,-74 16,-74 30,-66" stroke="{P['light']}" stroke-width="4" stroke-linecap="round" fill="none"/>
<g stroke="{P['shade']}" stroke-width="4" stroke-linecap="round"><path d="M-10,-71 L-6,-62"/><path d="M6,-72 L9,-63"/><path d="M20,-69 L22,-61"/></g>
<path d="M26,-62 C34,-78 42,-90 52,-94 L62,-84 C52,-78 46,-68 40,-56Z" fill="{P['base']}"/>
<path d="M52,-100 L40,-108 L52,-104 L44,-116 L58,-106 L56,-118 L64,-106Z" fill="{P['crest']}"/>
<path d="M48,-96 C56,-108 82,-104 90,-92 C93,-86 84,-80 68,-80 C58,-80 48,-86 48,-96Z" fill="{P['base']}"/>
<path d="M50,-88 C60,-84 78,-84 91,-90 C90,-84 82,-80 68,-80 C58,-80 52,-84 50,-88Z" fill="{P['shade']}"/>
<path d="M56,-100 C64,-105 76,-104 84,-98" stroke="{P['light']}" stroke-width="3" stroke-linecap="round" fill="none"/>
{eye(70, -93, 6.5)}
<path d="M62,-98.5 C66,-102 74,-102 78,-98.5 L78,-96 L62,-96Z" fill="{P['base']}"/>
<path d="M80,-86 Q85,-85 89,-89" stroke="{P['deep']}" stroke-width="2" fill="none" stroke-linecap="round"/>
<ellipse cx="6" cy="-46" rx="16" ry="12" fill="{P['thigh']}"/>
<path d="M8,-40 L0,-18 L10,0 L24,0" fill="none" stroke="{P['shade']}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M32,-54 L42,-46" stroke="{P['shade']}" stroke-width="5" stroke-linecap="round"/>
<ellipse cx="48" cy="-42" rx="9" ry="11" fill="{SHELL}"/><path d="M52,-51 C57,-46 57,-38 52,-33 C55,-38 55,-46 52,-51Z" fill="{SHELL_SHADE}"/>
<g fill="{SPECK}"><circle cx="47" cy="-39" r="2"/><circle cx="44" cy="-46" r="1.6"/></g>
<path d="M41,-47 L46,-50 M41,-45 L45,-41" stroke="{P['shade']}" stroke-width="3" stroke-linecap="round"/>''')

F = dict(base='#e0497a', shade='#a82a58', deep='#7a1a40', tail='#c83a68', light='#ff8ab0', belly='#ffd27a', spike='#ffb347')
write('creatures/fire-starter.svg', '-118 -80 262 86', 'Fire Starter: fire-breather', f'''
<g stroke="{F['deep']}" stroke-width="8" stroke-linecap="round" fill="none"><path d="M-20,-14 Q-28,-6 -32,0"/><path d="M28,-14 Q34,-6 40,0"/></g>
<path d="M-34,-24 C-62,-26 -88,-22 -100,-30 L-112,-42 L-104,-26 L-116,-18 L-98,-20 C-84,-14 -60,-12 -32,-12Z" fill="{F['tail']}"/>
<g fill="{F['spike']}"><path d="M-32,-38 L-26,-52 L-18,-42Z"/><path d="M-14,-44 L-6,-60 L1,-46Z"/><path d="M4,-46 L12,-60 L19,-46Z"/><path d="M22,-44 L29,-55 L35,-41Z"/></g>
<path d="M-40,-22 C-40,-46 -8,-52 20,-48 C40,-44 52,-32 50,-20 C48,-10 32,-8 14,-8 L-28,-8 C-38,-8 -40,-14 -40,-22Z" fill="{F['base']}"/>
<path d="M-37,-15 C-12,-10 22,-11 49,-18 C46,-10 32,-8 14,-8 L-28,-8 C-34,-8 -37,-11 -37,-15Z" fill="{F['belly']}"/>
<path d="M-30,-36 C-12,-46 14,-48 34,-40" stroke="{F['light']}" stroke-width="4" stroke-linecap="round" fill="none"/>
<path d="M44,-50 L36,-66 L52,-54Z" fill="{F['belly']}"/><path d="M56,-54 L54,-72 L64,-56Z" fill="{F['belly']}"/>
<path d="M34,-38 C40,-56 72,-58 80,-44 C84,-34 72,-26 56,-26 C44,-26 32,-30 34,-38Z" fill="{F['base']}"/>
<path d="M36,-32 C46,-28 66,-27 81,-38 C80,-30 70,-26 56,-26 C44,-26 37,-28 36,-32Z" fill="{F['shade']}"/>
{eye(62, -42, 7.5)}
<path d="M53,-51 L70,-47" stroke="{F['shade']}" stroke-width="3" stroke-linecap="round"/>
<path d="M80,-38 C94,-50 108,-46 120,-56 C116,-42 128,-38 140,-44 C136,-28 118,-22 100,-26 C92,-28 86,-32 80,-34Z" fill="#ff6a1a"/>
<path d="M84,-36 C96,-44 106,-40 114,-46 C112,-36 120,-34 128,-36 C122,-28 110,-26 98,-28 C92,-30 88,-32 84,-34Z" fill="#ffd23a"/>
<g stroke="{F['base']}" stroke-width="9" stroke-linecap="round" fill="none"><path d="M-26,-14 Q-36,-6 -40,0"/><path d="M22,-13 Q30,-6 32,0"/></g>
<g fill="{F['belly']}"><path d="M-46,0 L-42,-5 L-38,0Z"/><path d="M-38,1 L-34,-4 L-30,1Z"/><path d="M28,1 L32,-4 L36,1Z"/><path d="M36,0 L40,-5 L44,0Z"/></g>''')

S = dict(base='#5fb3a0', shade='#3a8a7a', mid='#4a9a8a', light='#a8e6d2', nail='#d8f4ea')
write('creatures/grazer.svg', '-176 -198 324 202', 'Grazer: herd sauropod (also the Jurassic giants)', f'''
<g fill="{S['shade']}"><rect x="-40" y="-46" width="22" height="46" rx="10"/><rect x="40" y="-46" width="22" height="46" rx="10"/></g>
<path d="M-66,-64 C-100,-62 -140,-44 -172,-38 C-140,-30 -100,-40 -62,-44Z" fill="{S['base']}"/>
<path d="M-70,-58 C-104,-52 -140,-38 -172,-38 C-140,-30 -100,-40 -62,-44Z" fill="{S['shade']}"/>
<path d="M46,-92 C66,-132 88,-172 110,-180 L124,-166 C104,-156 86,-122 76,-72Z" fill="{S['base']}"/>
<path d="M76,-72 C86,-120 102,-152 122,-164 L124,-166 C106,-150 94,-116 86,-70Z" fill="{S['shade']}"/>
<path d="M58,-104 C70,-130 86,-160 104,-174" stroke="{S['light']}" stroke-width="4" stroke-linecap="round" fill="none"/>
<path d="M-72,-62 C-72,-112 28,-124 60,-94 C80,-74 72,-40 40,-36 L-52,-36 C-68,-36 -72,-48 -72,-62Z" fill="{S['base']}"/>
<path d="M-71,-54 C-40,-44 20,-42 74,-58 C72,-44 60,-36 40,-36 L-52,-36 C-64,-36 -70,-44 -71,-54Z" fill="{S['shade']}"/>
<path d="M-56,-90 C-30,-110 20,-114 50,-98" stroke="{S['light']}" stroke-width="6" stroke-linecap="round" fill="none"/>
<g fill="{S['mid']}"><ellipse cx="-40" cy="-86" rx="9" ry="5"/><ellipse cx="-14" cy="-94" rx="10" ry="5"/><ellipse cx="12" cy="-94" rx="9" ry="5"/><ellipse cx="34" cy="-86" rx="8" ry="4"/></g>
<path d="M104,-182 C110,-194 136,-192 142,-180 C144,-172 134,-166 120,-166 C110,-166 102,-172 104,-182Z" fill="{S['base']}"/>
<path d="M105,-175 C114,-170 132,-170 143,-178 C142,-170 134,-166 120,-166 C110,-166 106,-170 105,-175Z" fill="{S['shade']}"/>
<path d="M119,-181 Q125,-188 131,-181" stroke="{INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<ellipse cx="116" cy="-174" rx="4" ry="2" fill="#ff9a8a" opacity=".55"/>
<path d="M133,-173 Q137,-172 140,-176" stroke="#2a6a5a" stroke-width="2" fill="none" stroke-linecap="round"/>
<g fill="{S['base']}"><rect x="-56" y="-50" width="26" height="50" rx="12"/><rect x="22" y="-50" width="26" height="50" rx="12"/></g>
<g fill="{S['mid']}"><rect x="-38" y="-44" width="8" height="42" rx="4"/><rect x="40" y="-44" width="8" height="42" rx="4"/></g>
<g fill="{S['nail']}"><ellipse cx="-50" cy="-3" rx="4" ry="2.5"/><ellipse cx="-41" cy="-3" rx="4" ry="2.5"/><ellipse cx="28" cy="-3" rx="4" ry="2.5"/><ellipse cx="37" cy="-3" rx="4" ry="2.5"/></g>''')

T = dict(shell='#a88a4a', shade='#8a6a34', rim='#6a4e26', plate='#c8a860', plate_shade='#a08046', light='#f0dc9a', skin='#9ab86a', skin_shade='#6a8a42', mouth='#4a6a2a')
write('creatures/shellback.svg', '-74 -80 180 84', 'Shellback: tortoise', f'''
<g fill="{T['skin_shade']}"><ellipse cx="-24" cy="-8" rx="10" ry="9"/><ellipse cx="50" cy="-8" rx="10" ry="9"/></g>
<path d="M-58,-18 L-70,-12 L-56,-12Z" fill="{T['skin']}"/>
<path d="M50,-24 C62,-30 70,-42 82,-42 C96,-42 102,-30 98,-22 C94,-16 74,-14 58,-16Z" fill="{T['skin']}"/>
<path d="M56,-18 C70,-18 88,-18 99,-24 C98,-18 92,-15 74,-14 C66,-14 60,-15 56,-18Z" fill="{T['skin_shade']}"/>
{eye(86, -32, 6)}
<path d="M79.5,-34 C83,-38.5 89,-39.5 92.5,-35 L92.5,-32.5 L79.5,-32.5Z" fill="{T['skin']}"/>
<path d="M92,-23 Q96,-22 99,-25" stroke="{T['mouth']}" stroke-width="2" fill="none" stroke-linecap="round"/>
<path d="M-60,-18 C-60,-74 64,-78 64,-18Z" fill="{T['shell']}"/>
<path d="M30,-66 C52,-56 64,-40 64,-18 L40,-18 C44,-36 40,-54 30,-66Z" fill="{T['shade']}"/>
<path d="M-14,-66 L14,-68 L26,-50 L12,-36 L-12,-36 L-24,-50Z" fill="{T['plate']}"/>
<path d="M-52,-24 L-44,-50 L-30,-52 L-18,-34 L-26,-24Z" fill="{T['plate']}"/>
<path d="M18,-34 L32,-52 L44,-48 L54,-26 L50,-24 L26,-24Z" fill="{T['plate_shade']}"/>
<path d="M-40,-56 L-26,-66 L-20,-56 L-30,-50Z" fill="{T['plate']}"/>
<path d="M-42,-44 C-26,-56 0,-60 22,-56" stroke="{T['light']}" stroke-width="5" stroke-linecap="round" fill="none" opacity=".9"/>
<path d="M-66,-18 L68,-18 C68,-10 -66,-10 -66,-18Z" fill="{T['rim']}"/>
<g fill="{T['skin']}"><ellipse cx="-38" cy="-6" rx="13" ry="10"/><ellipse cx="36" cy="-6" rx="13" ry="10"/></g>
<g fill="{T['skin_shade']}"><circle cx="-46" cy="-1" r="2.6"/><circle cx="-38" cy="0" r="2.6"/><circle cx="-30" cy="-1" r="2.6"/><circle cx="28" cy="-1" r="2.6"/><circle cx="36" cy="0" r="2.6"/><circle cx="44" cy="-1" r="2.6"/></g>''')

M = dict(base='#ffc145', shade='#d8902a', deep='#a86a1a', wing='#e8f6ff')
write('creatures/mayfly.svg', '-162 -98 200 124', 'Mayfly (flier, origin at thorax)', f'''
<g stroke="{M['shade']}" stroke-width="1.8" fill="none" stroke-linecap="round"><path d="M-80,-26 C-110,-46 -130,-60 -156,-74"/><path d="M-80,-26 C-112,-40 -134,-46 -158,-50"/><path d="M-80,-26 C-110,-32 -132,-30 -154,-24"/></g>
<path d="M-6,-6 C-24,-34 -18,-56 -4,-58 C2,-40 4,-22 0,-6Z" fill="{M['wing']}" opacity=".6"/>
<path d="M-10,-6 C-38,-8 -62,-14 -82,-30 L-78,-22 C-60,-4 -36,6 -10,6Z" fill="{M['base']}"/>
<path d="M-78,-22 C-60,-4 -36,6 -10,6 L-10,2 C-34,2 -56,-6 -76,-24Z" fill="{M['shade']}"/>
<g stroke="{M['shade']}" stroke-width="2"><path d="M-24,-8 L-26,5"/><path d="M-38,-10 L-41,2"/><path d="M-52,-14 L-55,-3"/><path d="M-64,-19 L-67,-10"/></g>
<g stroke="{M['deep']}" stroke-width="2" fill="none" stroke-linecap="round"><path d="M4,6 L0,18 L-4,22"/><path d="M10,6 L14,18 L18,22"/><path d="M-4,4 L-12,16"/></g>
<ellipse cx="0" cy="0" rx="16" ry="10" fill="{M['base']}"/>
<path d="M-16,0 C-12,8 12,8 16,0 C12,10 -12,10 -16,0Z" fill="{M['shade']}"/>
<circle cx="18" cy="-3" r="9" fill="{M['base']}"/>
{eye(22, -5, 6)}
<path d="M24,-10 L32,-20 M21,-11 L26,-22" stroke="{M['deep']}" stroke-width="1.6" stroke-linecap="round"/>
<path d="M-2,-8 C-10,-62 22,-94 42,-88 C36,-60 22,-30 6,-8Z" fill="{M['wing']}" opacity=".72"/>
<g stroke="#ffffff" stroke-width="1.5" fill="none" opacity=".9"><path d="M2,-10 C8,-40 22,-70 38,-86"/><path d="M2,-10 C4,-40 12,-66 24,-82"/><path d="M4,-10 C14,-34 24,-50 34,-62"/></g>''')

# ---------------------------------------------------------------- era creatures
J = dict(base='#ff7ad0', shade='#d84aa8', spot='#ffb0e8')
tent = ''.join(f'<path d="M{v},2 q{10 if k % 2 else -10},26 0,50 t0,46" fill="none" stroke="{J["base"]}" stroke-opacity=".75" stroke-width="4.5" stroke-linecap="round"/>' for k, v in enumerate([-26, -12, 2, 16, 28]))
write('creatures/jellyfish.svg', '-52 -44 104 150', 'Jellyfish (Cambrian; swimmer, origin at bell centre)', f'''
{tent}
<path d="M-42,2 C-42,-46 42,-46 42,2 Q28,10 14,3 Q0,10 -14,3 Q-28,10 -42,2Z" fill="{J['base']}" opacity=".95"/>
<path d="M-42,2 C-38,-8 -26,-6 -14,-3 C2,1 28,-8 42,2 Q28,10 14,3 Q0,10 -14,3 Q-28,10 -42,2Z" fill="{J['shade']}"/>
<path d="M-28,-8 C-28,-32 4,-38 16,-28 C0,-30 -18,-24 -28,-8Z" fill="#fff" opacity=".55"/>
<g fill="{J['spot']}"><circle cx="24" cy="-20" r="3"/><circle cx="30" cy="-10" r="2.2"/><circle cx="-30" cy="-18" r="2"/></g>
{eye(-9, -12, 5)}{eye(9, -12, 5)}''')

TR = dict(base='#b07a4a', shade='#7a4a2a', head='#c89060', light='#e8c090')
legs = ''.join(f'<path d="M{x},-4 L{x-3},0"/>' for x in range(-44, 44, 8))
segs = ''.join(f'<path d="M{x},-5 C{x+2},-16 {x+5},-22 {x+9},-26"/>' for x in (-42, -30, -18, -6, 6))
write('creatures/trilobite.svg', '-64 -40 138 44', 'Trilobite (Cambrian)', f'''
<g stroke="{TR['shade']}" stroke-width="3" stroke-linecap="round">{legs}</g>
<path d="M52,-10 C60,-16 64,-22 72,-26" stroke="{TR['shade']}" stroke-width="2" fill="none" stroke-linecap="round"/>
<path d="M-54,-4 L-62,-9 L-56,-2Z" fill="{TR['shade']}"/>
<path d="M-54,-2 C-56,-26 30,-38 52,-12 C56,-6 54,-2 50,-2Z" fill="{TR['base']}"/>
<path d="M-54,-2 C-54,-8 0,-12 54,-8 C55,-4 53,-2 50,-2Z" fill="{TR['shade']}"/>
<g stroke="{TR['shade']}" stroke-width="2.5" fill="none" stroke-linecap="round">{segs}</g>
<path d="M22,-28 C40,-30 54,-18 54,-8 L30,-8 C28,-16 25,-22 22,-28Z" fill="{TR['head']}"/>
<path d="M-40,-14 C-20,-28 6,-32 24,-28" stroke="{TR['light']}" stroke-width="4" stroke-linecap="round" fill="none"/>
{eye(40, -19, 5)}''')

MM = dict(base='#c88a5a', shade='#9a6038', light='#f0c090', ear='#f0a890', deep='#7a4a2a')
write('creatures/shrew.svg', '-74 -50 130 54', 'Shrew (Paleocene survivor; tokens still alive)', f'''
<g fill="{MM['shade']}"><rect x="-14" y="-8" width="6" height="8" rx="3"/><rect x="16" y="-8" width="6" height="8" rx="3"/></g>
<path d="M-26,-16 C-44,-14 -58,-28 -70,-24" fill="none" stroke="{MM['base']}" stroke-width="5" stroke-linecap="round"/>
<ellipse cx="0" cy="-18" rx="30" ry="16" fill="{MM['base']}"/>
<path d="M-28,-12 C-10,-4 14,-4 30,-14 C26,-4 12,-2 0,-2 C-14,-2 -26,-6 -28,-12Z" fill="{MM['shade']}"/>
<path d="M-18,-30 C-6,-35 10,-35 20,-30" stroke="{MM['light']}" stroke-width="3.5" stroke-linecap="round" fill="none"/>
<circle cx="19" cy="-38" r="7" fill="{MM['shade']}"/>
<circle cx="26" cy="-26" r="13" fill="{MM['base']}"/>
<ellipse cx="39" cy="-22" rx="9" ry="5.5" fill="{MM['base']}"/>
<path d="M26,-16 C32,-14 40,-15 47,-19 C44,-15 36,-13 28,-13Z" fill="{MM['shade']}"/>
<circle cx="47" cy="-23" r="2.6" fill="{INK}"/>
<circle cx="24" cy="-40" r="7" fill="{MM['base']}"/><circle cx="24" cy="-40" r="4" fill="{MM['ear']}"/>
{eye(31, -29, 4.5)}
<path d="M42,-20 L54,-18 M42,-22 L54,-25" stroke="{MM['deep']}" stroke-width="1.2" stroke-linecap="round"/>
<g fill="{MM['base']}"><rect x="-20" y="-8" width="7" height="8" rx="3.5"/><rect x="10" y="-8" width="7" height="8" rx="3.5"/></g>''')

# ---------------------------------------------------------------- flora and foreground
def blade(x, h, lean, w, c):
    return (f'<path d="M{n(x-w)},4 C{n(x-w*.6)},{n(-h*.5)} {n(x+lean*.5)},{n(-h*.85)} {n(x+lean)},{n(-h)} '
            f'C{n(x+lean*.4)},{n(-h*.75)} {n(x+w*.4)},{n(-h*.45)} {n(x+w)},4Z" fill="{c}"/>')

def tube(x, h, w, c, band, hole, rot):
    s = f'<g transform="rotate({rot} {n(x)} 0)"><rect x="{n(x-w/2)}" y="{n(-h)}" width="{n(w)}" height="{n(h+8)}" rx="{n(w*.32)}" fill="{c}"/>'
    for v in (.3, .62):
        s += f'<rect x="{n(x-w/2)}" y="{n(-h+h*v)}" width="{n(w)}" height="{n(h*.12)}" fill="{band}"/>'
    s += f'<path d="M{n(x+w*.2)},{n(-h+w*.2)} L{n(x+w/2)},{n(-h+w*.3)} L{n(x+w/2)},4 L{n(x+w*.2)},4Z" fill="#15122a" opacity=".16"/>'
    s += f'<rect x="{n(x-w*.38)}" y="{n(-h+w*.35)}" width="{n(w*.13)}" height="{n(h*.75)}" rx="{n(w*.065)}" fill="#fff" opacity=".25"/>'
    s += f'<ellipse cx="{n(x)}" cy="{n(-h)}" rx="{n(w/2)}" ry="{n(w*.22)}" fill="{band}"/><ellipse cx="{n(x)}" cy="{n(-h+2)}" rx="{n(w*.32)}" ry="{n(w*.13)}" fill="{hole}"/></g>'
    return s

kelp = ''.join(blade(x, h, l, w, c) for x, h, l, w, c in [(-34, 300, -40, 13, '#0e4e5a'), (-8, 250, 30, 11, '#167070'), (22, 320, 10, 14, '#0e4e5a'), (44, 210, 46, 10, '#167070')])
sponges = (kelp
           + tube(-64, 150, 60, '#ff8a2a', '#ffe04a', '#4a1a0a', -10)
           + tube(-6, 250, 56, '#7a3ad8', '#38d6c4', '#1a0a3a', 4)
           + tube(50, 180, 66, '#e0497a', '#ffb347', '#3a0a2a', 9)
           + tube(100, 100, 46, '#2fb8a0', '#a8f06a', '#0a3a30', 14)
           + '<circle cx="-104" cy="6" r="56" fill="#5a2ab0"/><circle cx="-94" cy="-6" r="38" fill="#6e3ad0"/>'
           + ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#3a1a80"/>' for x, y, r in [(-120, -20, 6), (-100, -34, 5), (-84, -14, 7), (-110, -2, 5), (-76, -30, 4)])
           + '<path d="M-130,-30 C-120,-46 -100,-50 -86,-44" stroke="#a878ff" stroke-width="5" stroke-linecap="round" fill="none"/>')
write('flora/reef.svg', '-160 -300 300 304', 'Reef: tube sponges, coral, kelp (First life, Cambrian)', sponges)

def bez(p0, p1, p2, t):
    return ((1-t)**2*p0[0] + 2*(1-t)*t*p1[0] + t*t*p2[0], (1-t)**2*p0[1] + 2*(1-t)*t*p1[1] + t*t*p2[1])

def frond(p0, p1, p2, count, leaf, cols, rachis, width=4):
    out = f'<path d="M{n(p0[0])},{n(p0[1])} Q{n(p1[0])},{n(p1[1])} {n(p2[0])},{n(p2[1])}" stroke="{rachis}" stroke-width="{width}" fill="none" stroke-linecap="round"/>'
    for i in range(1, count + 1):
        t = i / (count + 1)
        x, y = bez(p0, p1, p2, t)
        x2, y2 = bez(p0, p1, p2, min(1, t + .01))
        ang = math.degrees(math.atan2(y2 - y, x2 - x))
        ln = leaf * (1 - t * .65)
        for side, col in ((-1, cols[0]), (1, cols[1])):
            a = ang + side * 62
            cx, cy = x + math.cos(math.radians(a)) * ln / 2, y + math.sin(math.radians(a)) * ln / 2
            out += f'<ellipse cx="{n(cx)}" cy="{n(cy)}" rx="{n(ln/2)}" ry="{n(ln*.2)}" fill="{col}" transform="rotate({n(a)} {n(cx)} {n(cy)})"/>'
    return out

fern = ''
for ang, ln, col in [(-62, 150, ('#2a5a1e', '#3f7a26')), (58, 140, ('#3f7a26', '#2a5a1e')), (-30, 175, ('#3f7a26', '#6aa83a')), (28, 170, ('#6aa83a', '#3f7a26')), (0, 185, ('#3f7a26', '#6aa83a'))]:
    a = math.radians(ang)
    tip = (math.sin(a) * ln * 1.05, -math.cos(a) * ln * .8)
    ctrl = (math.sin(a) * ln * .35, -ln * .95)
    fern += frond((0, 0), ctrl, tip, 13, 30, col, '#2a5a1e')
write('flora/fern.svg', '-170 -180 340 184', 'Fern (Devonian, Paleocene)', fern)

trunk = '<path d="M-16,4 C-14,-40 -12,-80 -10,-118 L12,-118 C14,-80 16,-40 18,4Z" fill="#8a6a3a"/>'
trunk += '<path d="M6,-118 L12,-118 C14,-80 16,-40 18,4 L8,4 C8,-40 8,-80 6,-118Z" fill="#6a4e26"/>'
for row in range(9):
    y = -10 - row * 12
    for x in (-10, 0, 10):
        trunk += f'<path d="M{x-5},{y} L{x},{y-6} L{x+5},{y} L{x},{y+6}Z" fill="#6a4e26" opacity=".55"/>'
crown = ''
for ang in (-100, -76, -52, -26, 0, 26, 52, 76, 100):
    a = math.radians(ang)
    ln = 130 - abs(ang) * .25
    tip = (math.sin(a) * ln, -118 - math.cos(a) * ln * .75 + (abs(ang) > 60) * 30)
    ctrl = (math.sin(a) * ln * .5, -118 - ln * .7)
    crown += frond((0, -118), ctrl, tip, 12, 22, ('#2e6a1e', '#4a8a2a') if ang < 0 else ('#4a8a2a', '#7ab83a'), '#2e5a1a', 3)
write('flora/cycad.svg', '-140 -250 280 254', 'Cycad (Jurassic)', trunk + crown)

tree = ('<path d="M-14,4 C-12,-100 -10,-220 -6,-320 L8,-320 C12,-220 14,-100 18,4Z" fill="#7a4a2a"/>'
        '<path d="M3,-320 L8,-320 C12,-220 14,-100 18,4 L7,4 C7,-100 5,-220 3,-320Z" fill="#5a3418"/>'
        '<g stroke="#7a4a2a" stroke-width="8" stroke-linecap="round" fill="none"><path d="M-6,-220 C-36,-232 -66,-244 -86,-262"/><path d="M6,-250 C36,-262 62,-276 84,-296"/><path d="M-2,-290 C-20,-302 -36,-318 -44,-336"/></g>')
for cx, cy, s in [(-88, -270, 1.7), (86, -304, 1.8), (-44, -344, 1.6), (18, -362, 2.1), (-4, -300, 1.5)]:
    for dx, dy, r, c in [(6, 8, 30, '#5a7a20'), (-14, 4, 24, '#5a7a20'), (0, 0, 30, '#9ab83a'), (-18, -4, 22, '#9ab83a'), (18, -2, 22, '#9ab83a'), (-8, -12, 16, '#d8e86a'), (8, -16, 12, '#d8e86a')]:
        tree += f'<circle cx="{n(cx+dx*s)}" cy="{n(cy+dy*s)}" r="{n(r*s)}" fill="{c}"/>'
write('flora/conifer.svg', '-160 -440 320 444', 'Conifer tree (Jurassic, Paleocene, Holocene)', tree)

grass = ''
import random
random.seed(4)
for k in range(16):
    x = -70 + k * 9 + random.uniform(-4, 4)
    grass += blade(x, random.uniform(70, 160), random.uniform(-50, 50), random.uniform(5, 9), ['#1c3a1a', '#2a5222', '#3e7a2a'][k % 3])
grass += ''.join(blade(x, h, l, 4, '#8ac24a') for x, h, l in [(-30, 90, -24), (10, 110, 20), (40, 80, 30)])
write('flora/grass.svg', '-120 -170 240 174', 'Grass tuft (Stone Age, Holocene)', grass)

def shard(x, h, w, lean):
    return (f'<path d="M{n(x-w)},4 L{n(x+lean)},{n(-h)} L{n(x+w)},4Z" fill="#9fd0ee"/>'
            f'<path d="M{n(x+lean)},{n(-h)} L{n(x+w)},4 L{n(x+w*.15)},4Z" fill="#6aa4d0"/>'
            f'<path d="M{n(x-w*.55)},{n(-h*.12)} L{n(x+lean*.8)},{n(-h*.9)}" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".75"/>')
ice = (shard(-70, 150, 34, -12) + shard(-20, 240, 46, 8) + shard(34, 180, 40, 14) + shard(80, 110, 30, 10) + shard(-104, 90, 26, -16)
       + '<path d="M-130,4 C-120,-20 -80,-24 -40,-14 C0,-24 60,-24 120,-12 C128,-6 130,0 130,4Z" fill="#eaf6ff"/>'
       + '<path d="M-120,-8 C-90,-18 -60,-18 -40,-12" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>')
write('flora/ice.svg', '-134 -250 268 254', 'Ice crystals (Ice Age, Today)', ice)

lava = ('<path d="M-150,4 C-150,-16 -136,-28 -120,-26 C-106,-24 -100,-10 -100,4Z" fill="#3a1230"/>'
        '<path d="M-120,4 C-124,-60 -90,-112 -40,-118 C10,-122 40,-80 44,4Z" fill="#2a0c24"/>'
        '<path d="M-104,-60 C-96,-96 -64,-114 -36,-114 C-6,-114 20,-96 30,-72 C6,-88 -40,-92 -104,-60Z" fill="#4a1a3a"/>'
        '<path d="M30,4 C30,-40 60,-74 96,-72 C130,-70 146,-40 146,4Z" fill="#331028"/>'
        '<path d="M42,-40 C52,-62 76,-72 98,-70 C120,-68 134,-52 138,-36 C110,-52 70,-52 42,-40Z" fill="#521e40"/>')
for d in ('M-92,-40 C-70,-52 -60,-30 -40,-44 S-10,-30 10,-52', 'M50,-20 C66,-30 80,-14 96,-28 S124,-20 136,-30', 'M-60,-8 C-50,-16 -36,-6 -24,-14'):
    lava += f'<path d="{d}" fill="none" stroke="#ff6a2a" stroke-opacity=".35" stroke-width="12" stroke-linecap="round"/><path d="{d}" fill="none" stroke="#ffb347" stroke-width="3.5" stroke-linecap="round"/>'
lava += ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#ffb347"/>' for x, y, r in [(-20, -140, 2.5), (8, -158, 2), (-46, -150, 1.8), (70, -96, 2.2), (96, -112, 1.6)])
write('flora/lava-rocks.svg', '-154 -164 304 168', 'Lava rocks (Hadean, Asteroid)', lava)

# First Cities: the spot SOL ETFs as an exchange hall, Firedancer as a tower with a flame crown.
city = ('<path d="M-160,4 L-160,-20 L-10,-20 L-10,4Z" fill="#3a4aa0"/><path d="M-152,-20 L-152,-30 L-18,-30 L-18,-20Z" fill="#5a6ad0"/>'
        '<path d="M-150,-30 L-150,-130 L-20,-130 L-20,-30Z" fill="#2a3a8a"/>')
for k in range(5):
    x = -144 + k * 26
    city += f'<rect x="{x}" y="-126" width="14" height="96" fill="#8a9ae8"/><rect x="{x+9}" y="-126" width="5" height="96" fill="#5a6ad0"/><rect x="{x+2}" y="-126" width="3" height="96" fill="#c0caff" opacity=".7"/>'
    if k < 4:
        city += f'<rect x="{x+16}" y="-110" width="8" height="40" fill="#ffd98a" opacity=".85"/>'
city += ('<path d="M-160,-130 L-85,-170 L-10,-130Z" fill="#8a9ae8"/><path d="M-85,-170 L-10,-130 L-60,-130Z" fill="#5a6ad0"/><path d="M-148,-134 L-85,-164 L-60,-152" stroke="#c0caff" stroke-width="3" fill="none"/>'
         '<path d="M-100,-148 L-70,-148" stroke="#ffd98a" stroke-width="4"/>'
         '<rect x="20" y="-300" width="90" height="304" fill="#1e2a78"/><rect x="80" y="-300" width="30" height="304" fill="#151e5a"/>'
         '<rect x="24" y="-300" width="6" height="304" fill="#5a78ff" opacity=".6"/>')
random.seed(9)
for row in range(22):
    for col in range(4):
        if random.random() > .45:
            city += f'<rect x="{34+col*18}" y="{-288+row*13}" width="9" height="7" fill="#ffd98a" opacity="{random.uniform(.6, 1):.2f}"/>'
city += ('<path d="M18,-300 L112,-300 L104,-312 L26,-312Z" fill="#5a78ff"/>'
         '<path d="M50,-312 C40,-332 58,-346 56,-368 C70,-352 84,-340 78,-320 C86,-326 88,-314 80,-312Z" fill="#ff6a1a"/>'
         '<path d="M56,-312 C52,-326 62,-334 62,-348 C70,-336 78,-328 74,-312Z" fill="#ffd23a"/>'
         '<rect x="120" y="-90" width="44" height="94" fill="#2a3a8a"/><rect x="120" y="-90" width="44" height="8" fill="#5a6ad0"/>'
         '<rect x="130" y="-70" width="8" height="10" fill="#ffd98a"/><rect x="146" y="-50" width="8" height="10" fill="#ffd98a"/>')
write('flora/first-cities.svg', '-166 -372 336 376', 'First Cities: spot SOL ETF hall and Firedancer tower', city)

# ---------------------------------------------------------------- fossils and props
write('props/bone.svg', '-76 -18 152 36', 'Bone (fossil; origin at centre)', '''
<rect x="-56" y="-6" width="112" height="12" rx="6" fill="#fff0d0"/>
<g fill="#fff0d0"><circle cx="-60" cy="-8" r="9"/><circle cx="-60" cy="8" r="9"/><circle cx="60" cy="-8" r="9"/><circle cx="60" cy="8" r="9"/></g>
<path d="M-52,3 L52,3" stroke="#e0c89a" stroke-width="3" stroke-linecap="round"/>
<g fill="#e0c89a"><circle cx="-63" cy="11" r="4"/><circle cx="57" cy="11" r="4"/></g>''')

sp = []
for k in range(0, 330):
    th = k * .045
    r = 3 + 2.6 * th
    sp.append(f'{n(math.cos(th)*r)},{n(math.sin(th)*r)}')
ribs = ''
for k in range(26):
    th = 9.5 + k * .19
    r1, r2 = 3 + 2.6 * (th - 2 * math.pi), 3 + 2.6 * th
    ribs += f'<path d="M{n(math.cos(th)*r1)},{n(math.sin(th)*r1)} L{n(math.cos(th)*r2*.97)},{n(math.sin(th)*r2*.97)}"/>'
write('props/ammonite.svg', '-42 -42 84 84', 'Ammonite (fossil; origin at centre)', f'''
<circle r="39" fill="#e8c898"/>
<path d="M39,0 A39,39 0 0 1 -28,27 A34,34 0 0 0 30,8Z" fill="#c8a070"/>
<g stroke="#d4b07c" stroke-width="2.4" stroke-linecap="round">{ribs}</g>
<polyline points="{' '.join(sp)}" fill="none" stroke="#a8804e" stroke-width="3" stroke-linecap="round"/>
<path d="M-26,-22 C-16,-32 0,-36 14,-34" stroke="#fff6dc" stroke-width="4" stroke-linecap="round" fill="none"/>''')

write('props/egg.svg', '-32 -76 64 78', 'Egg', f'''
<ellipse cx="0" cy="-37" rx="28" ry="36" fill="{SHELL}"/>
<path d="M10,-71 C30,-57 30,-17 8,-2 C22,-15 24,-51 10,-71Z" fill="{SHELL_SHADE}"/>
<ellipse cx="-9" cy="-51" rx="8" ry="13" fill="#fff" opacity=".9"/>
<g fill="{SPECK}"><circle cx="8" cy="-29" r="5"/><circle cx="-5" cy="-17" r="3.5"/><circle cx="14" cy="-47" r="3"/><circle cx="-14" cy="-31" r="2.4"/></g>''')

write('props/flag.svg', '-8 -190 128 194', 'Summit flag (Solana gradient)', '''
<defs><linearGradient id="gg-solg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#9945ff"/><stop offset="1" stop-color="#14f195"/></linearGradient></defs>
<path d="M0,0 L0,-180" stroke="#4a2a18" stroke-width="7" stroke-linecap="round"/>
<path d="M2,0 L2,-178" stroke="#7a4a2a" stroke-width="2" stroke-linecap="round"/>
<circle cx="0" cy="-182" r="6" fill="#ffd23a"/>
<path d="M3,-176 C30,-164 56,-186 116,-166 L116,-118 C58,-138 30,-116 3,-128Z" fill="url(#gg-solg)"/>
<path d="M60,-174 C80,-174 96,-170 116,-166 L116,-118 C98,-124 80,-128 60,-128Z" fill="#15122a" opacity=".14"/>
<path d="M6,-170 C30,-160 50,-176 100,-166" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".55"/>''')

print('wrote', sum(len(f) for _, _, f in os.walk(OUT)), 'files')
