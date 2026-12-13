#!/usr/bin/env python3
"""Builds Glint adverts from the wallpaper footage: vertical (9:16), horizontal (16:9) and still posters."""
import math
import os
import subprocess
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

WP = '/home/claude/glint-repo/assets/wallpapers'
OUT = '/tmp/ads/out'
TMP = '/tmp/ads/tmp'
os.makedirs(OUT, exist_ok=True)
os.makedirs(TMP, exist_ok=True)

F = '/usr/share/fonts/opentype/inter/InterDisplay-'
def font(weight, size):
    return ImageFont.truetype(F + weight + '.otf', size)

ACCENT = (94, 230, 200)
FPS = 30

MONTAGE = [
    ('forge-of-ash', 'Forge of Ash'),
    ('frost-throne', 'Frost Throne'),
    ('drowned-cathedral', 'Drowned Cathedral'),
    ('bone-dunes', 'Bone Dunes'),
    ('sky-bastion', 'Sky Bastion'),
    ('wisp-hollow', 'Wisp Hollow'),
]


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print(' '.join(cmd)); print(r.stderr[-2000:]); sys.exit(1)


def text_layer(W, H, lines, path, shade=True):
    """lines: list of (text, weight, size, colour, y_center_fraction). Centred, with a soft shadow."""
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    if shade:
        # soft vignette band behind the text for legibility
        band = Image.new('L', (W, H), 0)
        bd = ImageDraw.Draw(band)
        ys = [l[4] for l in lines]
        top = int(min(ys) * H) - int(H * 0.09); bot = int(max(ys) * H) + int(H * 0.09)
        bd.rectangle([0, top, W, bot], fill=150)
        band = band.filter(ImageFilter.GaussianBlur(H * 0.05))
        im.paste((0, 0, 0, 255), (0, 0), band)
    shadow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow); d = ImageDraw.Draw(im)
    for text, weight, size, col, yf in lines:
        f = font(weight, size)
        w = d.textlength(text, font=f)
        x = (W - w) / 2; y = yf * H - size * 0.6
        sd.text((x, y + size * 0.04), text, font=f, fill=(0, 0, 0, 200))
    shadow = shadow.filter(ImageFilter.GaussianBlur(max(2, lines[0][2] * 0.05)))
    im = Image.alpha_composite(im, shadow); d = ImageDraw.Draw(im)
    for text, weight, size, col, yf in lines:
        f = font(weight, size)
        w = d.textlength(text, font=f)
        d.text(((W - w) / 2, yf * H - size * 0.6), text, font=f, fill=col)
    im.save(path)


def label_layer(W, H, text, path):
    """Wallpaper name chip near the bottom."""
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    s = int(min(W, H) * 0.045)
    f = font('SemiBold', s); small = font('Medium', int(s * 0.62))
    tw = max(d.textlength(text, font=f), d.textlength('LIVE 4K WALLPAPER', font=small))
    padx, pady = s * 0.9, s * 0.6
    bw, bh = tw + padx * 2, s * 1.0 + s * 0.62 + pady * 2.4
    x0 = (W - bw) / 2; y0 = H * 0.86 - bh / 2
    d.rounded_rectangle([x0, y0, x0 + bw, y0 + bh], radius=s * 0.7, fill=(10, 12, 16, 170), outline=(255, 255, 255, 50), width=2)
    d.text((W / 2 - d.textlength('LIVE 4K WALLPAPER', font=small) / 2, y0 + pady), 'LIVE 4K WALLPAPER', font=small, fill=ACCENT + (255,))
    d.text((W / 2 - d.textlength(text, font=f) / 2, y0 + pady + s * 0.62 + s * 0.25), text, font=f, fill=(255, 255, 255, 255))
    im.save(path)


def logo(d, cx, cy, r, width):
    d.arc([cx - r, cy - r, cx + r, cy + r], 135, 405, fill=ACCENT + (255,), width=width)
    for ang in (135, 45):
        x = cx + r * math.cos(math.radians(ang)) - width / 2 + width / 2
        y = cy + r * math.sin(math.radians(ang))
    d.ellipse([cx - width * 0.7, cy - width * 0.7, cx + width * 0.7, cy + width * 0.7], fill=(255, 255, 255, 255))


def endcard_layer(W, H, path, cta='Coming soon to Mac'):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 120))
    d = ImageDraw.Draw(im)
    u = min(W, H)
    cy = H * 0.42
    logo(d, W / 2, cy - u * 0.16, u * 0.075, int(u * 0.018))
    f = font('Bold', int(u * 0.14))
    w = d.textlength('Glint', font=f)
    d.text(((W - w) / 2, cy - u * 0.07), 'Glint', font=f, fill=(255, 255, 255, 255))
    f2 = font('Medium', int(u * 0.045))
    t2 = 'Live wallpapers and widgets for your Mac'
    d.text(((W - d.textlength(t2, font=f2)) / 2, cy + u * 0.11), t2, font=f2, fill=(255, 255, 255, 210))
    f3 = font('SemiBold', int(u * 0.042))
    tw = d.textlength(cta, font=f3)
    bx, by = (W - tw) / 2 - u * 0.05, cy + u * 0.22
    d.rounded_rectangle([bx, by, bx + tw + u * 0.1, by + u * 0.085], radius=u * 0.0425, fill=ACCENT + (255,))
    d.text(((W - tw) / 2, by + u * 0.018), cta, font=f3, fill=(11, 13, 16, 255))
    im.save(path)


def seg(out, src, dur, W, H, overlays=(), ss=0.0, fade_in=0.25, blur=0, black=False, zoom=True):
    """Render one segment. overlays: list of (png, fade_in_at) applied on top."""
    inputs = []
    if black:
        inputs += ['-f', 'lavfi', '-i', f'color=c=0x1b1d22:s={W}x{H}:r={FPS}:d={dur}']
        chain = '[0:v]format=yuv420p[bg]'
    else:
        inputs += ['-stream_loop', '-1', '-ss', str(ss), '-i', src]
        z = (f",zoompan=z='1+0.035*on/({dur}*{FPS})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={W}x{H}:fps={FPS}" if zoom else f',scale={W}:{H},fps={FPS}')
        # cover-crop to the target frame at 1.25x so the slow push-in has room
        chain = (f'[0:v]scale=w=\'if(gt(a,{W}/{H}),-2,{int(W*1.25)})\':h=\'if(gt(a,{W}/{H}),{int(H*1.25)},-2)\','
                 f'crop={int(W*1.25)}:{int(H*1.25)}{z},setsar=1')
        if blur:
            chain += f',gblur=sigma={blur}'
        chain += f',trim=duration={dur},setpts=PTS-STARTPTS,format=yuv420p[bg]'
    last = 'bg'
    for i, (png, at) in enumerate(overlays):
        inputs += ['-loop', '1', '-t', str(dur), '-i', png]
        idx = i + 1
        chain += f';[{idx}:v]format=rgba,fade=t=in:st={at}:d=0.35:alpha=1[o{i}];[{last}][o{i}]overlay=0:0:format=auto[l{i}]'
        last = f'l{i}'
    chain += f';[{last}]fade=t=in:st=0:d={fade_in}[v]'
    run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex', chain, '-map', '[v]', '-t', str(dur),
         '-r', str(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', out])


def concat(parts, out):
    lst = out + '.txt'
    with open(lst, 'w') as fh:
        for p in parts:
            fh.write(f"file '{p}'\n")
    run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', '-movflags', '+faststart', out])


def build(kind):
    W, H = (1080, 1920) if kind == 'vertical' else (1920, 1080)
    t = f'{TMP}/{kind}'
    os.makedirs(t, exist_ok=True)
    big = int(min(W, H) * (0.092 if kind == 'vertical' else 0.085))
    text_layer(W, H, [("Your Mac's desktop", 'Bold', big, (255, 255, 255, 255), 0.45),
                      ('is boring.', 'Bold', big, (255, 255, 255, 140), 0.45 + big * 1.25 / H)], f'{t}/t1.png', shade=False)
    text_layer(W, H, [('Make it alive.', 'ExtraBold', int(big * 1.15), (255, 255, 255, 255), 0.5)], f'{t}/t2.png')
    text_layer(W, H, [('Live 4K wallpapers', 'Bold', big, (255, 255, 255, 255), 0.70 if kind == 'vertical' else 0.62),
                      ('+ desktop widgets', 'Bold', big, ACCENT + (255,), (0.70 if kind == 'vertical' else 0.62) + big * 1.25 / H)], f'{t}/t3.png')
    endcard_layer(W, H, f'{t}/end.png')
    widgets = f'/tmp/ads/widgets-{"v" if kind == "vertical" else "h"}.png'
    wl = Image.open(widgets).convert('RGBA').resize((W, H)); wl.save(f'{t}/widgets.png')

    parts = []
    p = f'{t}/s1.mp4'; seg(p, None, 2.4, W, H, [(f'{t}/t1.png', 0.15)], black=True); parts.append(p)
    p = f'{t}/s2.mp4'; seg(p, f'{WP}/stone-sentinel.mp4', 2.6, W, H, [(f'{t}/t2.png', 0.5)], fade_in=0.6); parts.append(p)
    for i, (name, title) in enumerate(MONTAGE):
        label_layer(W, H, title, f'{t}/lab{i}.png')
        p = f'{t}/m{i}.mp4'; seg(p, f'{WP}/{name}.mp4', 1.6, W, H, [(f'{t}/lab{i}.png', 0.1)], ss=1.5, fade_in=0.15); parts.append(p)
    p = f'{t}/s4.mp4'; seg(p, f'{WP}/frost-throne.mp4', 4.0, W, H, [(f'{t}/widgets.png', 0.2), (f'{t}/t3.png', 1.3)], ss=3, fade_in=0.2, zoom=False); parts.append(p)
    p = f'{t}/s5.mp4'; seg(p, f'{WP}/forge-of-ash.mp4', 3.2, W, H, [(f'{t}/end.png', 0.1)], ss=2, blur=20, fade_in=0.3, zoom=False); parts.append(p)
    out = f'{OUT}/Glint-ad-{kind}.mp4'
    concat(parts, out)
    print('built', out)


def posters():
    W, H = 1080, 1350
    for name, title, head, sub in [
        ('stone-sentinel', 'Stone Sentinel', 'Your desktop, alive.', 'Live 4K wallpapers for Mac'),
        ('forge-of-ash', 'Forge of Ash', 'Stop staring at a still wallpaper.', 'Glint brings it to life'),
        ('frost-throne', 'Frost Throne', 'Widgets meet live wallpapers.', 'Glint for Mac'),
    ]:
        src = f'{TMP}/p-{name}.png'
        run(['ffmpeg', '-v', 'error', '-y', '-ss', '3', '-i', f'{WP}/{name}.mp4', '-frames:v', '1',
             '-vf', f"scale=-2:{H},crop={W}:{H}", src])
        im = Image.open(src).convert('RGBA')
        g = Image.new('RGBA', (W, H), (0, 0, 0, 0)); gd = ImageDraw.Draw(g)
        for y in range(H):
            a = int(max(0, (y - H * 0.42) / (H * 0.58)) ** 1.3 * 240)
            gd.line([(0, y), (W, y)], fill=(5, 6, 9, a))
        im = Image.alpha_composite(im, g)
        if name == 'frost-throne':
            wl = Image.open('/tmp/ads/widgets-v.png').convert('RGBA').resize((W, int(W * 1920 / 1080)))
            im = Image.alpha_composite(im, wl.crop((0, 120, W, 120 + H)))
        d = ImageDraw.Draw(im)
        f = font('ExtraBold', 74)
        words = head.split(); lines = []; cur = ''
        for wd in words:
            nxt = (cur + ' ' + wd).strip()
            if d.textlength(nxt, font=f) > W - 140: lines.append(cur); cur = wd
            else: cur = nxt
        lines.append(cur)
        y = H - 250 - (len(lines) - 1) * 84
        logo(d, 96, y - 52, 26, 8)
        d.text((140, y - 82), 'Glint', font=font('Bold', 48), fill=(255, 255, 255, 255))
        for ln in lines:
            d.text((70, y), ln, font=f, fill=(255, 255, 255, 255)); y += 84
        d.text((72, H - 120), sub, font=font('Medium', 40), fill=ACCENT + (255,))
        im.convert('RGB').save(f'{OUT}/Glint-poster-{name}.jpg', quality=92)
        print('poster', name)


if __name__ == '__main__':
    what = sys.argv[1:] or ['vertical', 'horizontal', 'posters']
    for w in what:
        posters() if w == 'posters' else build(w)
