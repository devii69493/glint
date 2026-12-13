#!/usr/bin/env python3
"""Two more Glint adverts: 'Pick your world' (vertical) and 'Before / After' (horizontal)."""
import os, sys
sys.argv = ['x']
exec(open('/tmp/ads/make_ads.py').read().split("if __name__ == '__main__':")[0])
from PIL import Image, ImageDraw, ImageFilter

CTA = 'Free to try  ·  Pro ₹499 one-time'
ALL = [('stone-sentinel', 'Stone Sentinel'), ('forge-of-ash', 'Forge of Ash'), ('frost-throne', 'Frost Throne'),
       ('drowned-cathedral', 'Drowned Cathedral'), ('bone-dunes', 'Bone Dunes'), ('wisp-hollow', 'Wisp Hollow'),
       ('sky-bastion', 'Sky Bastion'), ('black-dragon', 'Black Dragon')]


def chip(W, H, text, path, x_frac, y_frac, accent=False):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    s = int(min(W, H) * 0.05); f = font('ExtraBold', s)
    tw = d.textlength(text, font=f); pad = s * 0.7
    x0 = W * x_frac - (tw + pad * 2) / 2; y0 = H * y_frac
    d.rounded_rectangle([x0, y0, x0 + tw + pad * 2, y0 + s * 1.6], radius=s * 0.8,
                        fill=(ACCENT + (255,)) if accent else (12, 14, 18, 200))
    d.text((x0 + pad, y0 + s * 0.22), text, font=f, fill=(11, 13, 16, 255) if accent else (255, 255, 255, 255))
    im.save(path)


def pick_your_world():
    W, H = 1080, 1920; t = f'{TMP}/pyw'; os.makedirs(t, exist_ok=True)
    big = int(W * 0.095)
    text_layer(W, H, [('Pick your world.', 'ExtraBold', big, (255, 255, 255, 255), 0.16)], f'{t}/head.png')
    endcard_layer(W, H, f'{t}/end.png', cta=CTA)
    parts = []
    for i, (name, title) in enumerate(ALL):
        label_layer(W, H, title, f'{t}/lab{i}.png')
        ov = [(f'{t}/head.png', 0.0), (f'{t}/lab{i}.png', 0.05)]
        p = f'{t}/m{i}.mp4'
        seg(p, f'{WP}/{name}.mp4', 1.25, W, H, ov, ss=1.0, fade_in=0.08 if i else 0.4); parts.append(p)
    p = f'{t}/end.mp4'; seg(p, f'{WP}/sky-bastion.mp4', 3.4, W, H, [(f'{t}/end.png', 0.1)], ss=2, blur=20, fade_in=0.3, zoom=False); parts.append(p)
    concat(parts, f'{OUT}/Glint-ad-pick-your-world-vertical.mp4'); print('built pick-your-world')


def before_after():
    W, H = 1920, 1080; t = f'{TMP}/ba'; os.makedirs(t, exist_ok=True)
    # A plain, generic "before" desktop: flat gradient, a menu bar, a couple of file icons.
    bg = Image.new('RGB', (W, H)); d = ImageDraw.Draw(bg)
    for y in range(H):
        k = y / H; d.line([(0, y), (W, y)], fill=(int(58 + 20 * k), int(66 + 18 * k), int(84 + 14 * k)))
    d.rectangle([0, 0, W, 34], fill=(232, 233, 236))
    mf = font('Medium', 18)
    x = 24
    for w in ['Finder', 'File', 'Edit', 'View', 'Go', 'Window', 'Help']:
        d.text((x, 7), w, font=font('SemiBold', 18) if w == 'Finder' else mf, fill=(25, 25, 28)); x += d.textlength(w, font=mf) + 26
    d.text((W - 200, 7), 'Sun 9:41 PM', font=mf, fill=(25, 25, 28))
    for i, n in enumerate(['Screenshot.png', 'Notes.txt', 'Untitled']):
        y0 = 80 + i * 130
        d.rounded_rectangle([W - 130, y0, W - 60, y0 + 84], radius=8, fill=(225, 228, 235))
        tw = d.textlength(n, font=font('Medium', 16)); d.text((W - 95 - tw / 2, y0 + 92), n, font=font('Medium', 16), fill=(240, 240, 240))
    bg.save(f'{t}/before.png')
    chip(W, H, 'BEFORE', f'{t}/c_before.png', 0.5, 0.82)
    chip(W, H, 'AFTER', f'{t}/c_after.png', 0.5, 0.82, accent=True)
    text_layer(W, H, [('Same Mac. New desktop.', 'ExtraBold', int(H * 0.085), (255, 255, 255, 255), 0.5)], f'{t}/head.png')
    endcard_layer(W, H, f'{t}/end.png', cta=CTA)
    wl = Image.open('/tmp/ads/widgets-h.png').convert('RGBA').resize((W, H)); wl.save(f'{t}/widgets.png')

    # Before: static desktop, 2.6s
    run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-t', '2.6', '-i', f'{t}/before.png', '-loop', '1', '-t', '2.6', '-i', f'{t}/c_before.png',
         '-filter_complex', f'[0:v]scale={W}:{H},fps={FPS},format=yuv420p[a];[1:v]format=rgba,fade=t=in:st=0.3:d=0.3:alpha=1[c];[a][c]overlay=0:0,fade=t=in:st=0:d=0.3[v]',
         '-map', '[v]', '-t', '2.6', '-r', str(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', f'{t}/b.mp4'])
    # After shots
    seg(f'{t}/a1.mp4', f'{WP}/frost-throne.mp4', 3.6, W, H, [(f'{t}/widgets.png', 0.0), (f'{t}/c_after.png', 0.3)], ss=2, fade_in=0.01, zoom=False)
    # Wipe from before to after
    run(['ffmpeg', '-v', 'error', '-y', '-i', f'{t}/b.mp4', '-i', f'{t}/a1.mp4', '-filter_complex',
         '[0:v][1:v]xfade=transition=wiperight:duration=0.7:offset=1.9,format=yuv420p[v]', '-map', '[v]',
         '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-r', str(FPS), f'{t}/ba.mp4'])
    seg(f'{t}/a2.mp4', f'{WP}/forge-of-ash.mp4', 2.0, W, H, [(f'{t}/widgets.png', 0.0)], ss=1, fade_in=0.15, zoom=False)
    seg(f'{t}/a3.mp4', f'{WP}/drowned-cathedral.mp4', 2.0, W, H, [(f'{t}/widgets.png', 0.0)], ss=1, fade_in=0.15, zoom=False)
    seg(f'{t}/a4.mp4', f'{WP}/wisp-hollow.mp4', 2.6, W, H, [(f'{t}/widgets.png', 0.0), (f'{t}/head.png', 0.3)], ss=1, fade_in=0.15, zoom=False)
    seg(f'{t}/end.mp4', f'{WP}/stone-sentinel.mp4', 3.4, W, H, [(f'{t}/end.png', 0.1)], ss=2, blur=20, fade_in=0.3, zoom=False)
    concat([f'{t}/ba.mp4', f'{t}/a2.mp4', f'{t}/a3.mp4', f'{t}/a4.mp4', f'{t}/end.mp4'], f'{OUT}/Glint-ad-before-after-horizontal.mp4')
    print('built before-after')


pick_your_world()
before_after()
