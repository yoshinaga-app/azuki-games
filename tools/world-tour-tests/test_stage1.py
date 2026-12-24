# あずきの世界一周 ステージ1 自動テスト
# 使い方: python3 test_stage1.py [game.jsのあるフォルダへのパス]
#   省略時は ../../apps/web/public/games/azuki-world-tour を使う
# 決めた仕様が守られているかを、ヘッドレスブラウザで実際に遊んで確認する。
# 感覚（音・手触り・見た目）の確認は対象外。それは実機確認の担当。
import asyncio, json, sys, os
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
GAME_DIR = sys.argv[1] if len(sys.argv) > 1 else os.path.normpath(
    os.path.join(HERE, '..', '..', 'apps', 'web', 'public', 'games', 'azuki-world-tour'))
URL = 'file://' + os.path.join(GAME_DIR, 'index.html')
CHROME = '/opt/hatch/bin/hatch-chromium-sandbox'

results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(('PASS' if ok else 'FAIL'), name, detail)

async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        page = await browser.new_page(viewport={'width': 844, 'height': 390})
        errors = []
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append(str(e)))
        await page.goto(URL)
        await page.wait_for_timeout(3200)
        await page.click('#btnStart'); await page.wait_for_timeout(300)
        await page.click('.stage-card'); await page.wait_for_timeout(1900)
        check('起動してエラーがない', len(errors) == 0, json.dumps(errors, ensure_ascii=False)[:200])
        total = await page.evaluate("document.getElementById('boneCount').textContent")
        check('クッキー総数が62（配置56＋モグラ5＋金1）', total.strip().endswith('/62'), total)

        # モグラ1: 近づくと出る → 吠えると必ずクッキーを落とす → 取れる
        await page.keyboard.down('ArrowRight')
        for _ in range(50):
            if await page.evaluate("WT.P.x") > 830: break
            await page.wait_for_timeout(100)
        await page.keyboard.up('ArrowRight')
        await page.wait_for_timeout(700)
        pop = await page.evaluate("WT.moles[0].pop")
        check('モグラが近づくと顔を出す', pop > 0.9, f'pop={pop:.2f}')
        await page.keyboard.press('KeyB')
        await page.wait_for_timeout(900)
        pop_after = await page.evaluate("WT.moles[0].pop")
        check('吠えた後はモグラが完全に沈む（頭が残らない）', pop_after == 0, f'pop={pop_after}')
        drop = await page.evaluate("WT.cookies.filter(c=>c.drop).map(c=>({landed:c.landed, gold:c.gold}))")
        check('吠えるとクッキーが落ちて地面に着く', len(drop) == 1 and drop[0]['landed'] and not drop[0]['gold'], str(drop))
        await page.keyboard.down('ArrowRight'); await page.wait_for_timeout(700); await page.keyboard.up('ArrowRight')
        cnt = await page.evaluate("document.getElementById('boneCount').textContent")
        got = int(cnt.split('/')[0].strip().split()[-1]) if '/' in cnt else 0
        check('落としたクッキーを取れる', got >= 3, cnt)

        # 金のモグラ（高台）: 吠えると金の骨を落とす
        await page.evaluate("WT.P.x = 5505; WT.P.y = 252 - WT.P.h; WT.P.vy = 0;")
        await page.wait_for_timeout(900)
        await page.keyboard.press('KeyB')
        await page.wait_for_timeout(1000)
        gd = await page.evaluate("WT.cookies.filter(c=>c.drop&&c.gold).length")
        check('金のモグラが金の骨を落とす', gd == 1, f'gold drops={gd}')

        # 池の飛び石: ジャンプで渡り切れる（ライフ無傷）
        await page.evaluate("WT.P.x = 6760; WT.P.vy = 0; WT.P.vx = 305;")
        await page.keyboard.down('ArrowRight')
        marks = [7000, 7260, 7520, 7780, 8040, 8300]
        import time; t0 = time.time()
        while time.time() - t0 < 9:
            st = await page.evaluate("({x: WT.P.x, lives: document.querySelectorAll('#hudLives img').length})")
            if marks and st['x'] >= marks[0]:
                await page.keyboard.press('Space'); marks.pop(0)
            if st['x'] > 8450: break
            await page.wait_for_timeout(110)
        await page.keyboard.up('ArrowRight')
        st = await page.evaluate("({x: Math.round(WT.P.x), lives: document.querySelectorAll('#hudLives img').length})")
        check('池をライフ無傷で渡れる', st['x'] > 8450 and st['lives'] == 3, str(st))

        # 橋の上: 接地が細かく切り替わらない（姿勢チラつき防止）
        await page.evaluate("WT.P.x = 3700; WT.P.y = 200; WT.P.vy = 0;")
        await page.wait_for_timeout(500)
        await page.keyboard.down('ArrowRight')
        samples = []
        for _ in range(80):
            samples.append(await page.evaluate("({x: Math.round(WT.P.x), g: WT.P.onGround})"))
            await page.wait_for_timeout(33)
            if samples[-1]['x'] > 4750: break
        await page.keyboard.up('ArrowRight')
        flips = sum(1 for a, b in zip(samples, samples[1:]) if a['g'] != b['g'])
        check('橋の上で接地がチラつかない', flips <= 2, f'flips={flips}')

        # ゴール到達でクリアになる
        await page.evaluate("WT.P.x = 11750; WT.P.vy = 0;")
        await page.keyboard.down('ArrowRight')
        await page.wait_for_timeout(1600)
        await page.keyboard.up('ArrowRight')
        state = await page.evaluate("WT.state")
        check('ゴールでクリア画面になる', state == 'clear', state)
        check('最後までエラーがない', len(errors) == 0, json.dumps(errors, ensure_ascii=False)[:200])
        await browser.close()

    ng = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(ng)}/{len(results)} passed")
    sys.exit(1 if ng else 0)

asyncio.run(main())
