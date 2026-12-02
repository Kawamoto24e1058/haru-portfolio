"""Zen Kaku Gothic New を、このサイトで使う文字だけに絞って woff2 にする。

使い方:
  1. fonts-src/ に ZenKakuGothicNew-Regular.ttf と -Bold.ttf を置く
     （https://github.com/googlefonts/zen-kakugothic 、SIL OFL 1.1）
  2. pip install fonttools brotli
  3. npm run font

文言を変えたら、もう一度実行する（新しい文字が豆腐にならないように）。
"""
import pathlib, re, subprocess, sys

root = pathlib.Path(__file__).resolve().parent.parent
files = [root / 'index.html', *root.glob('src/**/*.ts'), *root.glob('src/**/*.json')]
chars = set()
for f in files:
    chars |= set(f.read_text(encoding='utf-8'))
# 英数字と記号は丸ごと入れておく（データの差し替えに備える）
chars |= {chr(c) for c in range(0x20, 0x7F)}
chars |= set('　、。・「」『』（）［］〜ー…→↗↓：！？％')
chars = {c for c in chars if c.isprintable() and c not in '\n\r\t'}
text = ''.join(sorted(chars))
(root / 'scripts' / '.glyphs.txt').write_text(text, encoding='utf-8')

out = root / 'public' / 'fonts'
out.mkdir(parents=True, exist_ok=True)
for weight, name in [('400', 'Regular'), ('700', 'Bold')]:
    src = root / 'fonts-src' / f'ZenKakuGothicNew-{name}.ttf'
    if not src.exists():
        sys.exit(f'{src} がありません')
    dst = out / f'zkgn-{weight}.woff2'
    subprocess.run([sys.executable, '-m', 'fontTools.subset', str(src),
                    f'--text-file={root / "scripts" / ".glyphs.txt"}',
                    f'--output-file={dst}', '--flavor=woff2',
                    '--layout-features=kern,palt,vert', '--no-hinting', '--desubroutinize'], check=True)
    print(dst.name, dst.stat().st_size, 'bytes', len(chars), 'chars')
