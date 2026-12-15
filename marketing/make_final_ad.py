#!/usr/bin/env python3
"""Glint final advert, 9:16 with voiceover (Holden) and an original score. Cuts land on the narration."""
import os, subprocess, sys, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont

WP = '/home/claude/glint-repo/assets/wallpapers'; SH = '/home/claude/glint-repo/assets/shaders'
AUD = '/tmp/inbox'; T = '/tmp/ads/final'; OUT = '/tmp/ads/out'
os.makedirs(T, exist_ok=True); os.makedirs(OUT, exist_ok=True)
W, H, FPS = 1080, 1920, 30
ACC = (94, 230, 200)
WHITE = (255, 255, 255)
FD = '/usr/share/fonts/opentype/inter/InterDisplay-'
def font(w, s): return ImageFont.truetype(FD + w + '.otf', s)
ENC = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-r', str(FPS)]
VO_OFFSET = 0.6


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        print(' '.join(map(str, cmd))[:600]); print(r.stderr[-2000:]); sys.exit(1)


def finish(tmp, out):
    os.replace(tmp, out)


# ---------------- graphics ----------------
def headline(path, lines, y, size=96, sub=None, sub_y=None):
    """Big centred headline. lines: list of lists of (text, colour) runs. Soft shadow for legibility."""
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    f = font('Bold', size)
    yy = y
    for runs in lines:
        tw = sum(d.textlength(t, font=f) for t, _ in runs)
        x = (W - tw) / 2
        for t, c in runs:
            d.text((x, yy), t, font=f, fill=c + (255,)); x += d.textlength(t, font=f)
        yy += size * 1.1
    if sub:
        fs = font('Medium', 44); tw = d.textlength(sub, font=fs)
        d.text(((W - tw) / 2, sub_y or yy + 24), sub, font=fs, fill=(255, 255, 255, 210))
    sh = Image.new('RGBA', (W, H), (0, 0, 0, 0)); sh.putalpha(im.getchannel('A').filter(ImageFilter.GaussianBlur(18)).point(lambda a: int(a * 0.55)))
    out = Image.alpha_composite(sh, im); out.save(path)


def chip(path, text, x, y):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    f = font('SemiBold', 42); tw = d.textlength(text, font=f)
    d.rounded_rectangle([x, y, x + tw + 64, y + 76], radius=38, fill=(12, 14, 20, 200), outline=ACC + (200,), width=3)
    d.ellipse([x + 22, y + 32, x + 34, y + 44], fill=ACC + (255,))
    d.text((x + 46, y + 13), text, font=f, fill=(255, 255, 255, 255))
    im.save(path)
    return tw + 64


def label(path, text, y=1500):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    f = font('Medium', 38); tw = d.textlength(text, font=f)
    d.text(((W - tw) / 2, y), text, font=f, fill=(255, 255, 255, 200))
    im.save(path)


def shade(path):
    """Bottom-half darkening so captions stay readable over bright wallpapers."""
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); px = im.load()
    for yy in range(H):
        a = int(max(0, min(1, (yy - 900) / 700)) ** 1.4 * 200) if yy > 900 else 0
        a = max(a, int(max(0, 1 - yy / 260) * 90))
        for xx in range(0, W, 1):
            pass
        ImageDraw.Draw(im).line([(0, yy), (W, yy)], fill=(4, 6, 10, a))
    im.save(path)


SCR = (60, 520, 1020, 1120)  # MacBook screen rect inside the mockup (960 x 600, 16:10)


def macbook(path):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    x0, y0, x1, y1 = SCR
    # drop shadow
    sh = Image.new('RGBA', (W, H), (0, 0, 0, 0)); ds = ImageDraw.Draw(sh)
    ds.rounded_rectangle([x0 - 40, y0 - 10, x1 + 40, y1 + 90], radius=40, fill=(0, 0, 0, 170))
    sh = sh.filter(ImageFilter.GaussianBlur(40)); im.alpha_composite(sh)
    d = ImageDraw.Draw(im)
    # lid: aluminium edge, black bezel with a hole for the screen
    d.rounded_rectangle([x0 - 26, y0 - 26, x1 + 26, y1 + 26], radius=34, fill=(176, 180, 188, 255))
    d.rounded_rectangle([x0 - 22, y0 - 22, x1 + 22, y1 + 22], radius=30, fill=(10, 10, 12, 255))
    d.rounded_rectangle([x0 + 440, y0 - 22, x1 - 440, y0 + 6], radius=10, fill=(10, 10, 12, 255))  # notch
    hole = Image.new('L', (W, H), 0); ImageDraw.Draw(hole).rounded_rectangle([x0, y0, x1, y1], radius=10, fill=255)
    a = im.getchannel('A'); a.paste(0, mask=hole); im.putalpha(a)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([x0 + 440, y0 - 22, x1 - 440, y0 + 8], radius=10, fill=(10, 10, 12, 255))
    # base
    d.polygon([(x0 - 90, y1 + 26), (x1 + 90, y1 + 26), (x1 + 70, y1 + 62), (x0 - 70, y1 + 62)], fill=(150, 154, 162, 255))
    d.rectangle([x0 - 90, y1 + 24, x1 + 90, y1 + 34], fill=(200, 204, 212, 255))
    d.rounded_rectangle([W / 2 - 90, y1 + 24, W / 2 + 90, y1 + 36], radius=6, fill=(128, 132, 140, 255))
    im.save(path)


def logo_frames(n, path_fmt):
    """The Glint mark drawing itself, then the wordmark rising in. One PNG per frame."""
    for i in range(n):
        t = i / (n - 1)
        im = Image.new('RGB', (W, H), (5, 6, 9)); d = ImageDraw.Draw(im)
        # radial glow
        g = Image.new('L', (W, H), 0); ImageDraw.Draw(g).ellipse([W / 2 - 420, 620, W / 2 + 420, 1460], fill=int(70 * min(1, t * 2)))
        g = g.filter(ImageFilter.GaussianBlur(120)); im.paste(Image.new('RGB', (W, H), ACC), mask=g)
        d = ImageDraw.Draw(im)
        cx, cy, r = W / 2, 860, 120
        e = 1 - (1 - min(1, t / 0.55)) ** 3
        d.arc([cx - r, cy - r, cx + r, cy + r], 135, 135 + 270 * e, fill=ACC, width=34)
        if t > 0.35:
            k = min(1, (t - 0.35) / 0.2); rr = 24 * k
            d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=WHITE)
        if t > 0.45:
            k = 1 - (1 - min(1, (t - 0.45) / 0.4)) ** 3
            f = font('Bold', 190); tw = d.textlength('Glint', font=f)
            layer = Image.new('RGBA', (W, H), (0, 0, 0, 0)); ImageDraw.Draw(layer).text(((W - tw) / 2, 1030 + 50 * (1 - k)), 'Glint', font=f, fill=WHITE + (int(255 * k),))
            im = Image.alpha_composite(im.convert('RGBA'), layer).convert('RGB')
        im.save(path_fmt % i, quality=95)


# ---------------- scene building ----------------
def cover(src, w, h, extra=''):
    return f"scale=w='if(gt(a,{w}/{h}),-2,{w})':h='if(gt(a,{w}/{h}),{h},-2)',crop={w}:{h},setsar=1{extra}"


def overlays_chain(base, ovs, first_input):
    """ovs: list of (png, start, end). Slide up 36px + fade in, fade out at end."""
    chain = ''; last = base
    for i, (png, st, en) in enumerate(ovs):
        k = first_input + i
        fo = f',fade=t=out:st={en - 0.3:.2f}:d=0.3:alpha=1' if en else ''
        chain += (f';[{k}:v]format=rgba,fade=t=in:st={st:.2f}:d=0.35:alpha=1{fo}[o{i}]'
                  f";[{last}][o{i}]overlay=x=0:y='if(lt(t,{st:.2f}),36,36*pow(1-min(1,(t-{st:.2f})/0.5),3))':eval=frame[l{i}]")
        last = f'l{i}'
    return chain, last


def scene_fullbleed(out, clips, dur, ovs, ss=1.0, push=0.05, flash_in=False, fade_out=False, xf=0.6):
    """Full-screen wallpapers (videos or stills), crossfaded, with a slow push-in, plus timed overlays."""
    n = len(clips); seg = (dur + xf * (n - 1)) / n
    inp = []; chain = ''
    for i, c in enumerate(clips):
        if c.endswith('.jpg') or c.endswith('.png'):
            inp += ['-loop', '1', '-framerate', str(FPS), '-t', f'{seg:.3f}', '-i', c]
        else:
            inp += ['-stream_loop', '-1', '-ss', str(ss), '-t', f'{seg:.3f}', '-i', c]
        z = f"scale=w='{W*1.12:.0f}*(1+{push}*t/{seg:.2f})':h=-2:eval=frame,crop={W}:{H}" if push else ''
        chain += (';' if chain else '') + f"[{i}:v]{cover(c, int(W*1.12), int(H*1.12))},fps={FPS},{z or 'null'},trim=duration={seg:.3f},setpts=PTS-STARTPTS[c{i}]"
    last = 'c0'
    for i in range(1, n):
        off = seg * i - xf * i
        chain += f';[{last}][c{i}]xfade=transition=fade:duration={xf}:offset={off:.3f}[x{i}]'; last = f'x{i}'
    chain += f';[{last}]trim=duration={dur:.3f}[b]'
    inp += ['-loop', '1', '-t', f'{dur:.3f}', '-i', f'{T}/shade.png']
    chain += f';[{n}:v]format=rgba[sh];[b][sh]overlay=0:0[bs]'
    ov_inputs = []
    for png, st, en in ovs: ov_inputs += ['-loop', '1', '-t', f'{dur:.3f}', '-i', png]
    c2, last = overlays_chain('bs', ovs, n + 1)
    chain += c2
    post = []
    if flash_in: post.append('fade=t=in:st=0:d=0.25:color=white')
    if fade_out: post.append(f'fade=t=out:st={dur-0.25:.2f}:d=0.25')
    chain += f";[{last}]{','.join(post) or 'null'},format=yuv420p[v]"
    tmp = out + '.tmp.mp4'
    run(['ffmpeg', '-v', 'error', '-y', *inp, *ov_inputs, '-filter_complex', chain, '-map', '[v]', '-t', f'{dur:.3f}', *ENC, tmp]); finish(tmp, out)


def scene_mockup(out, screens, dur, ovs, bg, ss=1.0, desat=None, push=0.04, xf=0.35):
    """MacBook mockup on a blurred backdrop. screens: list of (file, seconds) shown in order on the laptop screen."""
    x0, y0, x1, y1 = SCR; sw, sh_ = x1 - x0, y1 - y0
    inp = []; chain = ''
    # backdrop
    if bg.endswith('.png') or bg.endswith('.jpg'): inp += ['-loop', '1', '-framerate', str(FPS), '-t', f'{dur:.3f}', '-i', bg]
    else: inp += ['-stream_loop', '-1', '-ss', str(ss), '-t', f'{dur:.3f}', '-i', bg]
    chain += f"[0:v]{cover(bg, W, H)},fps={FPS},gblur=sigma=40,eq=brightness=-0.22:saturation=0.8[bg]"
    k = 1; last = None
    for j, (f_, secs) in enumerate(screens):
        if f_.endswith('.png') or f_.endswith('.jpg'): inp += ['-loop', '1', '-framerate', str(FPS), '-t', f'{secs:.3f}', '-i', f_]
        else: inp += ['-stream_loop', '-1', '-ss', str(ss), '-t', f'{secs:.3f}', '-i', f_]
        extra = ''
        if desat and j == 0: extra = f",hue=s='max(0,1-{desat}*t)'"
        chain += f";[{k}:v]{cover(f_, sw, sh_)},fps={FPS}{extra},trim=duration={secs:.3f},setpts=PTS-STARTPTS[s{j}]"
        if last is None: last = f's{j}'; acc = secs
        else:
            chain += f';[{last}][s{j}]xfade=transition=fade:duration={xf}:offset={acc - xf:.3f}[sx{j}]'; last = f'sx{j}'; acc += secs - xf
        k += 1
    inp += ['-loop', '1', '-t', f'{dur:.3f}', '-i', f'{T}/macbook.png']
    chain += f';[bg][{last}]overlay={x0}:{y0}[m1];[{k}:v]format=rgba[mb];[m1][mb]overlay=0:0[m2]'
    k += 1
    if push: chain += f";[m2]scale=w='{W}*(1+{push}*t/{dur:.2f})':h=-2:eval=frame,crop={W}:{H}[m3]"
    else: chain += ';[m2]null[m3]'
    ov_inputs = []
    for png, st, en in ovs: ov_inputs += ['-loop', '1', '-t', f'{dur:.3f}', '-i', png]
    c2, lastv = overlays_chain('m3', ovs, k); chain += c2
    chain += f';[{lastv}]format=yuv420p[v]'
    tmp = out + '.tmp.mp4'
    run(['ffmpeg', '-v', 'error', '-y', *inp, *ov_inputs, '-filter_complex', chain, '-map', '[v]', '-t', f'{dur:.3f}', *ENC, tmp]); finish(tmp, out)


def endcard(out, dur):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    cx, cy, r = W / 2, 640, 92
    d.arc([cx - r, cy - r, cx + r, cy + r], 135, 405, fill=ACC + (255,), width=28)
    d.ellipse([cx - 19, cy - 19, cx + 19, cy + 19], fill=WHITE + (255,))
    for text, w_, s, col, y in [('Glint', 'Bold', 170, WHITE, 770), ('Live wallpapers & widgets for Mac', 'Medium', 46, (225, 230, 238), 975)]:
        f = font(w_, s); tw = d.textlength(text, font=f); d.text(((W - tw) / 2, y), text, font=f, fill=col + (255,))
    f = font('Bold', 52); t = 'Download free'; tw = d.textlength(t, font=f)
    bx0, by0 = (W - tw) / 2 - 60, 1090
    d.rounded_rectangle([bx0, by0, bx0 + tw + 120, by0 + 112], radius=56, fill=ACC + (255,))
    d.text((bx0 + 60, by0 + 26), t, font=f, fill=(6, 20, 16, 255))
    f = font('Medium', 44); t = 'glint-mac.netlify.app'; tw = d.textlength(t, font=f)
    d.text(((W - tw) / 2, 1250), t, font=f, fill=(255, 255, 255, 230))
    f = font('Medium', 34); t = 'Link in bio'; tw = d.textlength(t, font=f)
    d.text(((W - tw) / 2, 1320), t, font=f, fill=(255, 255, 255, 150))
    im.save(f'{T}/end.png')
    scene_fullbleed(out, [f'{WP}/starlit-oasis.mp4'], dur, [(f'{T}/end.png', 0.15, None)], ss=0.5, push=0.03, flash_in=False)


if __name__ == '__main__':
    shade(f'{T}/shade.png'); macbook(f'{T}/macbook.png')
    S = []
    def P(n): p = f'{T}/{n}.mp4'; S.append(p); return p
    # S1 + S2: the boring desktop, then it drains of colour while we push in
    headline(f'{T}/h1.png', [[('Your Mac has a', WHITE)], [('stunning', ACC), (' screen.', WHITE)]], 1260)
    headline(f'{T}/h2.png', [[('So why does your', WHITE)], [('desktop look like ', WHITE), ('this?', (255, 140, 120))]], 1260, size=88)
    scene_mockup(P('s1'), [('/tmp/ads/tmp/ba/before.png', 3.3)], 3.3, [(f'{T}/h1.png', 0.55, 3.3)], f'{WP}/neon-rain.mp4', push=0.03)
    scene_mockup(P('s2'), [('/tmp/ads/tmp/ba/before.png', 3.4)], 3.4, [(f'{T}/h2.png', 0.05, None)], '/tmp/ads/tmp/ba/before.png', desat=0.35, push=0.08)
    # S3: the reveal
    n = int(1.3 * FPS); logo_frames(n, f'{T}/logo_%03d.jpg')
    tmp = f'{T}/s3.mp4.tmp.mp4'
    run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(FPS), '-i', f'{T}/logo_%03d.jpg', '-vf', 'fade=t=out:st=1.15:d=0.15:color=white,format=yuv420p', *ENC, tmp]); finish(tmp, P('s3'))
    # S4: cinematic wallpapers
    headline(f'{T}/h4.png', [[('18 cinematic', WHITE)], [('live wallpapers', ACC)]], 1240, sub='Moving right behind your icons')
    scene_fullbleed(P('s4'), [f'{WP}/neon-rain.mp4', f'{WP}/aurora-cabin.mp4', f'{WP}/sakura-shrine.mp4', f'{WP}/black-dragon.mp4'], 4.7,
                    [(f'{T}/h4.png', 0.2, None)], flash_in=True, xf=0.5)
    # S5: shaders, then the sharpness punch-in
    headline(f'{T}/h5a.png', [[('+ 8 drawn live', WHITE)], [('by code', ACC)]], 1240)
    headline(f'{T}/h5b.png', [[('Razor sharp.', WHITE)], [('At any size.', ACC)]], 1240)
    scene_fullbleed(P('s5'), [f'{T}/sh-horizon.png', f'{T}/sh-synthwave.png'], 4.9,
                    [(f'{T}/h5a.png', 0.1, 2.45), (f'{T}/h5b.png', 2.5, None)], push=0.12, xf=0.45)
    # S6: widgets, with chips landing on each word
    wl = Image.open('/tmp/ads/widgets-study.png').convert('RGBA').resize((W, H)); wl.paste((0, 0, 0, 0), (0, 1150, W, H)); wl.save(f'{T}/widgets.png')
    headline(f'{T}/h6.png', [[('Widgets for', WHITE)], [('everything', ACC)]], 1180, size=92)
    xs = 84; chips = []
    for i, (word, at) in enumerate([('Time', 0.75), ('Weather', 1.55), ('System', 2.35), ('Focus', 3.25)]):
        p = f'{T}/chip{i}.png'
        wdt = chip(p, word, xs, 1430); chips.append((p, at, None)); xs += wdt + 18
    scene_fullbleed(P('s6'), [f'{WP}/rainy-study.mp4'], 4.8, [(f'{T}/widgets.png', 0.0, None), (f'{T}/h6.png', 0.2, None)] + chips, ss=0.3, push=0.04)
    # S7: scenes, one click
    headline(f'{T}/h7.png', [[('New look.', WHITE)], [('One click.', ACC)]], 1260)
    scene_mockup(P('s7'), [('/tmp/t3/panel-scenes.png', 1.2), (f'{WP}/diya-stepwell.mp4', 0.85), (f'{WP}/frost-throne.mp4', 0.85), (f'{WP}/ringworld.mp4', 0.9)], 3.1,
                 [(f'{T}/h7.png', 0.2, None)], f'{WP}/ringworld.mp4', push=0.03, xf=0.2)
    # S8: end card
    endcard(P('s8'), 5.5)

    total = 3.3 + 3.4 + 1.3 + 4.7 + 4.9 + 4.8 + 3.1 + 5.5
    open(f'{T}/list.txt', 'w').write(''.join(f"file '{p}'\n" for p in S))
    run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{T}/list.txt', '-c', 'copy', f'{T}/video.mp4'])
    # sound: voice delayed, music ducked under it, mastered for Reels
    af = (f"[0:a]adelay={int(VO_OFFSET*1000)}|{int(VO_OFFSET*1000)},aresample=48000,highpass=f=70,acompressor=threshold=-20dB:ratio=3:attack=5:release=120,volume=1.6,asplit=2[vo][key];"
          f"[1:a]aresample=48000,atrim=0:{total},afade=t=in:d=0.4,afade=t=out:st={total-2.5}:d=2.5,volume=0.55[mu];"
          f"[mu][key]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=400[duck];"
          f"[vo][duck]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=9[a]")
    tmp = f'{OUT}/Glint-ad-final-vertical.tmp.mp4'
    run(['ffmpeg', '-v', 'error', '-y', '-i', f'{AUD}/vo-holden.mp3', '-i', f'{AUD}/music.mp3', '-i', f'{T}/video.mp4',
         '-filter_complex', af, '-map', '2:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ac', '2',
         '-t', f'{total}', '-movflags', '+faststart', tmp])
    finish(tmp, f'{OUT}/Glint-ad-final-vertical.mp4')
    print('built', total)
