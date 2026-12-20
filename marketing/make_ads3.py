#!/usr/bin/env python3
"""Three more vertical Glint adverts: Pick your vibe, Before/After wipe, Study desk."""
import os
from PIL import Image, ImageDraw
src = open(os.path.join(os.path.dirname(__file__), 'make_viral.py')).read().split("if __name__ == '__main__':")[0]
exec(src)

T3 = '/tmp/ads/three'; os.makedirs(T3, exist_ok=True)


def endcard(path, line='Free download', sub='Live wallpapers for Mac'):
    end = Image.new('RGBA', (W, H), (0, 0, 0, 120)); d = ImageDraw.Draw(end)
    cx, cy = W / 2, H * 0.31
    d.arc([cx - 90, cy - 90, cx + 90, cy + 90], 135, 405, fill=ACCENT + (255,), width=26)
    d.ellipse([cx - 18, cy - 18, cx + 18, cy + 18], fill=(255, 255, 255, 255))
    for text, w_, s, col, y in [('Glint', 'Bold', 170, (255, 255, 255, 255), 0.39), (sub, 'SemiBold', 58, (255, 255, 255, 220), 0.5),
                                (line, 'ExtraBold', 70, ACCENT + (255,), 0.575), ('glint-mac.netlify.app', 'Medium', 50, (255, 255, 255, 230), 0.64)]:
        f = font(w_, s); tw = d.textlength(text, font=f); d.text(((W - tw) / 2, y * H), text, font=f, fill=col)
    end.save(path)


def number_badge(n, label, path):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    r = 110; cx, cy = W / 2, H * 0.44
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(0, 0, 0, 150), outline=(255, 255, 255, 230), width=8)
    f = font('ExtraBold', 150); tw = d.textlength(str(n), font=f)
    d.text((cx - tw / 2, cy - 98), str(n), font=f, fill=(255, 255, 255, 255))
    f2 = font('ExtraBold', 76); tw = d.textlength(label, font=f2)
    d.text(((W - tw) / 2, cy + r + 30), label, font=f2, fill=(255, 255, 255, 255), stroke_width=7, stroke_fill=(0, 0, 0, 255))
    im.save(path)


def finish(parts, out, total, tmp):
    lst = f'{tmp}/list.txt'; open(lst, 'w').write(''.join(f"file '{p}'\n" for p in parts))
    run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', f'{tmp}/video.mp4'])
    music(f'{tmp}/beat.wav', total)
    run(['ffmpeg', '-v', 'error', '-y', '-i', f'{tmp}/video.mp4', '-i', f'{tmp}/beat.wav', '-c:v', 'copy', '-c:a', 'aac', '-ac', '2', '-ar', '48000',
         '-b:a', '192k', '-shortest', '-movflags', '+faststart', f'{OUT}/{out}'])
    print('built', out, total)


def vibe():
    t = f'{T3}/vibe'; os.makedirs(t, exist_ok=True); parts = []
    P = lambda n: (parts.append(f'{t}/{n}.mp4') or f'{t}/{n}.mp4')
    caption([('Pick your Mac', (255, 255, 255, 255)), ('wallpaper vibe', ACCENT + (255,))], f'{t}/hook.png', y=0.3, size=110)
    seg(P('hook'), f'{WP}/black-dragon.mp4', 1.5, [(f'{t}/hook.png', 0)], ss=1, blur=18, punch=1.05)
    picks = [('black-dragon', 'The Gamer'), ('rainy-study', 'The Night Owl'), ('diya-stepwell', 'Desi at Heart'), ('ringworld', 'The Dreamer')]
    for i, (wp, label) in enumerate(picks):
        number_badge(i + 1, label, f'{t}/n{i}.png')
        seg(P(f'p{i}'), f'{WP}/{wp}.mp4', 2.0, [(f'{t}/n{i}.png', 0)], ss=1.0, flash=True, punch=1.16)
    caption([('Comment your number', (255, 255, 255, 255)), ('1, 2, 3 or 4?', ACCENT + (255,))], f'{t}/ask.png', y=0.36, size=100)
    # quick 2x2 recap grid
    grid = f'{t}/grid.mp4'
    run(['ffmpeg', '-v', 'error', '-y', *sum([['-stream_loop', '-1', '-ss', '1', '-i', f'{WP}/{w}.mp4'] for w, _ in picks], []),
         '-filter_complex', ';'.join(f"[{i}:v]scale=-2:{H//2},crop={W//2}:{H//2},setsar=1,fps={FPS}[g{i}]" for i in range(4)) +
         f";[g0][g1]hstack[top];[g2][g3]hstack[bot];[top][bot]vstack,format=yuv420p[v]", '-map', '[v]', '-t', '2.5',
         '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', f'{t}/grid_raw.mp4'])
    seg(P('grid'), f'{t}/grid_raw.mp4', 2.5, [(f'{t}/ask.png', 0)], flash=True, punch=1.0)
    endcard(f'{t}/end.png', line='All 18 free to try')
    seg(P('end'), f'{WP}/starlit-oasis.mp4', 2.5, [(f'{t}/end.png', 0)], ss=1, blur=14, flash=True, punch=1.05)
    finish(parts, 'Glint-ad-pick-your-vibe.mp4', 1.5 + 8 + 2.5 + 2.5, t)


def before_after():
    t = f'{T3}/ba'; os.makedirs(t, exist_ok=True); parts = []
    P = lambda n: (parts.append(f'{t}/{n}.mp4') or f'{t}/{n}.mp4')
    before_frame(f'{t}/before.png')
    caption([('my Mac before', (255, 255, 255, 255))], f'{t}/cb.png', y=0.3, size=110)
    seg(P('before'), f'{t}/before.png', 1.75, [(f'{t}/cb.png', 0)], still=True, punch=1.0)
    caption([('and after', ACCENT + (255,))], f'{t}/ca.png', y=0.3, size=120)
    wl = Image.open('/tmp/ads/widgets-v.png').convert('RGBA').resize((W, H)); wl.save(f'{t}/widgets.png')
    seg(f'{t}/after_raw.mp4', f'{WP}/neon-rain.mp4', 4.0, [(f'{t}/widgets.png', 0), (f'{t}/ca.png', 0.6)], ss=0.5, punch=1.0)
    # wipe from the dull desktop to the live one, on the drop
    run(['ffmpeg', '-v', 'error', '-y', '-i', parts[0], '-i', f'{t}/after_raw.mp4', '-filter_complex',
         f'[0:v][1:v]xfade=transition=wipeleft:duration=0.5:offset=1.25,format=yuv420p[v]', '-map', '[v]',
         '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', f'{t}/wipe.mp4'])
    parts = [f'{t}/wipe.mp4']
    for i, wp in enumerate(['diya-stepwell', 'aurora-cabin', 'sakura-shrine', 'black-dragon']):
        seg(P(f'q{i}'), f'{WP}/{wp}.mp4', BEAT * 2, [(f'{t}/widgets.png', 0)], ss=1.2, punch=1.12, flash=(i == 0))
    endcard(f'{t}/end.png')
    seg(P('end'), f'{WP}/aurora-cabin.mp4', 2.75, [(f'{t}/end.png', 0)], ss=1, blur=14, flash=True, punch=1.05)
    finish(parts, 'Glint-ad-before-after-vertical.mp4', 5.25 + 4 + 2.75, t)


def study():
    t = f'{T3}/study'; os.makedirs(t, exist_ok=True); parts = []
    P = lambda n: (parts.append(f'{t}/{n}.mp4') or f'{t}/{n}.mp4')
    wl = Image.open('/tmp/ads/widgets-study.png').convert('RGBA').resize((W, H)); wl.save(f'{t}/widgets.png')
    caption([('POV: exam season', (255, 255, 255, 255)), ('but your Mac is cozy', ACCENT + (255,))], f'{t}/hook.png', y=0.36, size=96)
    seg(P('hook'), f'{WP}/rainy-study.mp4', 1.5, [(f'{t}/hook.png', 0)], ss=0.2, punch=1.04)
    caption([('a focus timer', (255, 255, 255, 255))], f'{t}/c1.png', y=0.5, size=96)
    caption([('your to-do list', (255, 255, 255, 255))], f'{t}/c2.png', y=0.62, size=96)
    caption([('how much of the year', (255, 255, 255, 255)), ('is already gone', (255, 120, 120, 255))], f'{t}/c3.png', y=0.33, size=90)
    seg(P('w1'), f'{WP}/rainy-study.mp4', 2.0, [(f'{t}/widgets.png', 0), (f'{t}/c1.png', 0.1)], ss=2.2, flash=True, punch=1.08)
    seg(P('w2'), f'{WP}/rainy-study.mp4', 2.0, [(f'{t}/widgets.png', 0), (f'{t}/c2.png', 0.1)], ss=4.2, punch=1.06)
    seg(P('w3'), f'{WP}/rainy-study.mp4', 2.0, [(f'{t}/widgets.png', 0), (f'{t}/c3.png', 0.1)], ss=1.0, punch=1.06)
    caption([('pick your study vibe', (255, 255, 255, 255))], f'{t}/c4.png', y=0.24, size=92)
    for i, wp in enumerate(['cloud-monastery', 'kelp-cathedral', 'aurora-cabin', 'sakura-shrine']):
        seg(P(f'v{i}'), f'{WP}/{wp}.mp4', BEAT * 2, [(f'{t}/widgets.png', 0), (f'{t}/c4.png', 0)], ss=1.0, punch=1.12, flash=(i == 0))
    endcard(f'{t}/end.png', sub='Study setup for your Mac')
    seg(P('end'), f'{WP}/rainy-study.mp4', 2.5, [(f'{t}/end.png', 0)], ss=1, blur=14, flash=True, punch=1.05)
    finish(parts, 'Glint-ad-study-desk.mp4', 1.5 + 6 + 4 + 2.5, t)


if __name__ == '__main__':
    vibe(); before_after(); study()
