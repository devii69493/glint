#!/usr/bin/env python3
"""Glint viral advert (9:16): beat-cut montage of every wallpaper, with an original synthesized beat."""
import os, subprocess, sys, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

WP = '/home/claude/glint-repo/assets/wallpapers'
SH = '/home/claude/glint-repo/assets/shaders'
T = '/tmp/ads/viral'; OUT = '/tmp/ads/out'
os.makedirs(T, exist_ok=True); os.makedirs(OUT, exist_ok=True)
W, H, FPS = 1080, 1920, 30
BEAT = 0.5  # 120 BPM
ACCENT = (94, 230, 200)
F = '/usr/share/fonts/opentype/inter/InterDisplay-'
font = lambda w, s: ImageFont.truetype(F + w + '.otf', s)


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        print(' '.join(cmd)[:400]); print(r.stderr[-1500:]); sys.exit(1)


def caption(lines, path, y=0.15, size=92):
    """TikTok-style caption: heavy white text with a black outline. lines: [(text, colour)]."""
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i, (text, col) in enumerate(lines):
        f = font('Black' if os.path.exists(F + 'Black.otf') else 'ExtraBold', size)
        # wrap if too wide
        tw = d.textlength(text, font=f)
        s = size
        while tw > W * 0.9:
            s -= 4; f = font('ExtraBold', s); tw = d.textlength(text, font=f)
        d.text(((W - tw) / 2, y * H + i * size * 1.12), text, font=f, fill=col, stroke_width=max(6, s // 11), stroke_fill=(0, 0, 0, 255))
    im.save(path)


def tag(text, path, y=0.64):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    f = font('Bold', 44); tw = d.textlength(text, font=f)
    x0 = (W - tw) / 2 - 30; y0 = y * H
    d.rounded_rectangle([x0, y0, x0 + tw + 60, y0 + 78], radius=39, fill=(8, 10, 14, 190), outline=(255, 255, 255, 60), width=2)
    d.text((x0 + 30, y0 + 12), text, font=f, fill=(255, 255, 255, 255))
    im.save(path)


def seg(out, src, dur, overlays=(), ss=0.0, punch=1.14, still=False, flash=False, blur=0):
    """One shot: cover-crop, quick punch-out zoom, optional overlays (png, start) and a white flash in."""
    n = max(1, round(dur * FPS))
    inp = (['-loop', '1', '-t', str(dur + 0.5), '-i', src] if still else ['-stream_loop', '-1', '-ss', str(ss), '-i', src])
    # zoom eases from `punch` to 1.0 over the first ~40% of the shot, then holds a slow drift
    z = f"if(lt(on,{n*0.4:.0f}),{punch}-({punch}-1.02)*(1-pow(1-on/{n*0.4:.1f},3)),1.02-0.02*(on-{n*0.4:.0f})/{n})"
    chain = (f"[0:v]scale=w='if(gt(a,{W}/{H}),-2,{W*1.3:.0f})':h='if(gt(a,{W}/{H}),{H*1.3:.0f},-2)',crop={W*1.3:.0f}:{H*1.3:.0f},setsar=1,"
             f"zoompan=z='{z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={W}x{H}:fps={FPS}")
    if blur:
        chain += f',gblur=sigma={blur}'
    chain += f',trim=end_frame={n},setpts=PTS-STARTPTS,format=yuv420p[b]'
    last = 'b'
    for i, (png, at) in enumerate(overlays):
        inp += ['-loop', '1', '-t', str(dur), '-i', png]
        chain += f';[{i+1}:v]format=rgba,fade=t=in:st={at}:d=0.12:alpha=1[o{i}];[{last}][o{i}]overlay=0:0[l{i}]'
        last = f'l{i}'
    if flash:
        chain += f";[{last}]fade=t=in:st=0:d=0.18:color=white[v]"
    else:
        chain += f';[{last}]null[v]'
    run(['ffmpeg', '-v', 'error', '-y', *inp, '-filter_complex', chain, '-map', '[v]', '-frames:v', str(n),
         '-r', str(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', out])


def before_frame(path):
    """A dull stock-looking desktop, portrait crop of the horizontal 'before' shot."""
    b = Image.open('/tmp/ads/tmp/ba/before.png').convert('RGB')
    h = b.height; w = int(h * W / H)
    b = b.crop((b.width - w, 0, b.width, h)).resize((W, H))
    b.save(path)


# ---------------- music: an original 120 BPM beat ----------------
def music(path, total):
    sr = 44100; n = int(sr * total); t = np.arange(n) / sr
    out = np.zeros(n)
    def add(sig, at):
        i = int(at * sr); j = min(n, i + len(sig)); out[i:j] += sig[:j - i]
    def env(d, a=0.002, r=None):
        k = np.arange(int(sr * d)) / sr
        e = np.minimum(1, k / a) * np.exp(-k / (r or d / 4)); return k, e
    k, e = env(0.45, r=0.12)
    kick = np.sin(2 * np.pi * (48 * k + 90 * (1 - np.exp(-k * 30)) / 30)) * e
    k, e = env(0.25, r=0.06)
    snare = (np.random.uniform(-1, 1, len(k)) * 0.6 + np.sin(2 * np.pi * 190 * k) * 0.4) * e
    k, e = env(0.06, r=0.015)
    hat = np.random.uniform(-1, 1, len(k)) * e
    hat = np.diff(hat, prepend=0)
    drop = 1.5  # hook ends here: the beat drops on the first wallpaper
    # hook: filtered riser
    rk = np.arange(int(sr * drop)) / sr
    riser = np.random.uniform(-1, 1, len(rk)) * (rk / drop) ** 2 * 0.25
    riser = np.convolve(riser, np.ones(8) / 8, mode='same') + np.sin(2 * np.pi * (200 + 600 * (rk / drop) ** 2) * rk) * (rk / drop) ** 3 * 0.25
    add(riser, 0)
    bassline = [55.0, 55.0, 65.41, 49.0]  # A1 A1 C2 G1, one per bar
    b = drop
    while b < total - 1.6:
        beat = round((b - drop) / BEAT)
        add(kick * 0.95, b)
        if beat % 2 == 1:
            add(snare * 0.5, b)
        add(hat * 0.22, b + BEAT / 2)
        if beat % 4 == 0:
            f0 = bassline[(beat // 4) % 4]
            bk = np.arange(int(sr * BEAT * 4)) / sr
            saw = 2 * ((bk * f0) % 1) - 1
            bass = np.tanh(saw * 2.5) * np.exp(-((bk % BEAT) / 0.22)) * 0.35
            add(bass, b)
            # bright chord stab on the bar
            ck = np.arange(int(sr * 0.35)) / sr
            chord = sum(np.sin(2 * np.pi * f0 * 8 * m * ck) for m in (1, 1.26, 1.5)) * np.exp(-ck / 0.12) * 0.07
            add(chord, b)
        b += BEAT
    # outro: final hit and a soft pad tail
    add(kick, total - 1.6)
    pk = np.arange(int(sr * 1.6)) / sr
    add(sum(np.sin(2 * np.pi * 220 * m * pk) for m in (1, 1.26, 1.5)) * np.exp(-pk / 0.7) * 0.08, total - 1.6)
    # sidechain-ish pump and master
    out = np.tanh(out * 1.3) * 0.85
    fade = np.ones(n); fade[-int(sr * 0.3):] = np.linspace(1, 0, int(sr * 0.3)); out *= fade
    pcm = (out * 32767).astype(np.int16)
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())


if __name__ == '__main__':
    parts = []
    def P(name): p = f'{T}/{name}.mp4'; parts.append(p); return p

    # 1) hook on a dull desktop (0 - 1.5s)
    before_frame(f'{T}/before.png')
    caption([('POV: your Mac', (255, 255, 255, 255)), ('desktop is boring', (255, 255, 255, 255))], f'{T}/c_hook.png', y=0.36, size=104)
    seg(P('hook'), f'{T}/before.png', 1.5, [(f'{T}/c_hook.png', 0.0)], still=True, punch=1.0)

    # 2) the drop: Neon Rain + widgets (1.5 - 3.5s)
    wl = Image.open('/tmp/ads/widgets-v.png').convert('RGBA').resize((W, H)); wl.save(f'{T}/widgets.png')
    caption([('until you install', (255, 255, 255, 255)), ('Glint', ACCENT + (255,))], f'{T}/c_drop.png', y=0.26, size=104)
    seg(P('drop'), f'{WP}/neon-rain.mp4', 2.0, [(f'{T}/widgets.png', 0.5), (f'{T}/c_drop.png', 0.0)], ss=0.5, flash=True, punch=1.22)

    # 3) cinematic montage, one wallpaper per beat (3.5 - 9.5s)
    reel = ['diya-stepwell', 'aurora-cabin', 'rainy-study', 'black-dragon', 'sakura-shrine', 'ringworld',
            'kelp-cathedral', 'frost-throne', 'sky-islands', 'forge-of-ash', 'starlit-oasis', 'cloud-monastery']
    caption([('18 LIVE wallpapers', (255, 255, 255, 255))], f'{T}/c_live.png', y=0.24, size=96)
    names = {x: x.replace('-', ' ').title() for x in reel}
    for i, n in enumerate(reel):
        tag(names[n], f'{T}/t_{n}.png')
        seg(P(f'r{i}'), f'{WP}/{n}.mp4', BEAT, [(f'{T}/c_live.png', 0.0), (f'{T}/t_{n}.png', 0.0)], ss=1.0, flash=(i == 0))

    # 4) shaders, two per beat (9.5 - 11.5s)
    caption([('+ 8 drawn live by code', (255, 255, 255, 255))], f'{T}/c_code.png', y=0.3, size=90)
    for i, n in enumerate(['synthwave', 'horizon', 'aurora', 'matrix', 'nebula', 'sea', 'silk', 'lava']):
        seg(P(f's{i}'), f'{SH}/{n}.jpg', BEAT / 2, [(f'{T}/c_code.png', 0.0)], still=True, punch=1.12)

    # 5) widgets (11.5 - 14s)
    caption([('+ 28 widgets', (255, 255, 255, 255)), ('that actually look good', ACCENT + (255,))], f'{T}/c_wid.png', y=0.6, size=92)
    seg(P('wid'), f'{WP}/aurora-cabin.mp4', 2.5, [(f'{T}/widgets.png', 0.0), (f'{T}/c_wid.png', 0.0)], ss=2.0, flash=True, punch=1.1)

    # 6) end card (14 - 17s)
    end = Image.new('RGBA', (W, H), (0, 0, 0, 120)); d = ImageDraw.Draw(end)
    cx, cy = W / 2, H * 0.31
    d.arc([cx - 90, cy - 90, cx + 90, cy + 90], 135, 405, fill=ACCENT + (255,), width=26)
    d.ellipse([cx - 18, cy - 18, cx + 18, cy + 18], fill=(255, 255, 255, 255))
    for text, w_, s, col, y in [('Glint', 'Bold', 170, (255, 255, 255, 255), 0.39), ('Live wallpapers for Mac', 'SemiBold', 58, (255, 255, 255, 220), 0.5),
                                ('Free download', 'ExtraBold', 70, ACCENT + (255,), 0.575), ('glint-mac.netlify.app', 'Medium', 50, (255, 255, 255, 230), 0.64)]:
        f = font(w_, s); tw = d.textlength(text, font=f); d.text(((W - tw) / 2, y * H), text, font=f, fill=col)
    end.save(f'{T}/end.png')
    seg(P('end'), f'{WP}/starlit-oasis.mp4', 3.0, [(f'{T}/end.png', 0.0)], ss=1.0, blur=14, flash=True, punch=1.06)

    total = 1.5 + 2.0 + 12 * BEAT + 8 * BEAT / 2 + 2.5 + 3.0
    lst = f'{T}/list.txt'
    open(lst, 'w').write(''.join(f"file '{p}'\n" for p in parts))
    run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', f'{T}/video.mp4'])
    music(f'{T}/beat.wav', total)
    run(['ffmpeg', '-v', 'error', '-y', '-i', f'{T}/video.mp4', '-i', f'{T}/beat.wav', '-c:v', 'copy', '-c:a', 'aac', '-ac', '2', '-ar', '48000', '-b:a', '192k',
         '-shortest', '-movflags', '+faststart', f'{OUT}/Glint-ad-viral-vertical.mp4'])
    print('built', total)
