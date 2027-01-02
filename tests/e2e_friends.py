"""t227 friends list: ask with the invite link, accept, see each other online, join a running match with one tap, invite, remove.
Each player has their own browser. Usage: python tests/e2e_friends.py [relay|rtc]   (rtc = real WebRTC; needs a PeerServer at
127.0.0.1:9333/b, e.g. `npx peer --host 127.0.0.1 --port 9333 --path /b`)"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
import mp_relay
RELAY, BASE = mp_relay.serve()
rtc = len(sys.argv) > 1 and sys.argv[1] == 'rtc'
OUT = os.environ.get('OUT', '/tmp'); fails, errors = [], []
def check(ok, msg):
    print(('  ok  ' if ok else '  FAIL ') + msg, flush=True)
    if not ok: fails.append(msg)
def until(pg, js, ms=30000, step=0.2):
    t = time.time()
    while time.time() - t < ms / 1000:
        try:
            v = pg.evaluate(js)
            if v: return v
        except Exception: pass
        time.sleep(step)
    return None
NET = "localStorage.setItem('bof.ice','[]');localStorage.setItem('bof.broker','" + json.dumps({'host': '127.0.0.1', 'port': 9333, 'path': '/b', 'secure': False}) + "')" if rtc else f"localStorage.setItem('bof.relay','{RELAY}');localStorage.setItem('bof.relayBatch','1')"
ROW = "(document.querySelector('#fr-list .fr-row:not(.ask) small')?.textContent ?? '')"
with sync_playwright() as p:
    bs = []
    def player(n, size, touch=False):
        b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-features=WebRtcHideLocalIpsWithMdns']); bs.append(b)
        c = b.new_context(viewport=size, has_touch=touch, is_mobile=touch); c.add_init_script("localStorage.setItem('bof.tutorialDone','1');" + NET)
        pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(f'[{n}] {e}')); return pg
    a, b = player('A', {'width': 1000, 'height': 640}), player('B', {'width': 390, 'height': 780}, True)
    a.goto(BASE); a.click('#menu-friends'); a.fill('#fr-name', 'Ana <b>x'); a.press('#fr-name', 'Tab'); code = a.evaluate("document.getElementById('fr-mine').textContent")
    check(len(code) == 6, f'a friend code ({code})'); a.fill('#fr-in', code); a.press('#fr-in', 'Enter'); check('your own' in a.evaluate("document.getElementById('fr-msg').textContent"), 'you cannot add yourself')
    a.fill('#fr-in', '12'); a.press('#fr-in', 'Enter'); check('6 letters' in a.evaluate("document.getElementById('fr-msg').textContent"), 'half a code: says what a code looks like')
    b.goto(BASE + f'?friend={code}'); check(bool(until(b, "document.getElementById('fr-msg')?.textContent === 'Request sent'")), 'the invite link opens the list and asks'); b.fill('#fr-name', 'Beto'); b.press('#fr-name', 'Tab')
    check('friend=' not in b.url, 'the link does not ask again on reload')
    check(bool(until(a, "document.querySelector('.fr-row.ask')")), 'the request arrives'); check('waiting' in b.evaluate(ROW).lower(), 'until then it is only asked, and shows nothing about them')
    check(not a.evaluate("!!document.getElementById('fr-ask')"), 'no pop-up on top of the open list')
    a.click('[data-do=yes]'); check(bool(until(a, ROW + ".includes('Online')")) and bool(until(b, ROW + ".includes('Online')")), 'accepted: both see each other online')
    check(b.evaluate("document.querySelector('#fr-list b').textContent") == 'Ana bx', 'the name, with nothing harmful in it'); check(bool(until(a, "document.querySelector('#fr-list b').textContent === 'Beto'")), 'a name changed later arrives too')
    b.reload(); check(bool(until(b, "document.getElementById('menu-friends').textContent.includes('1 online')")), 'after a reload: "1 online" on the menu button')
    b.screenshot(path=OUT + '/fr_menu.png'); b.tap('#menu-friends'); time.sleep(0.4); b.screenshot(path=OUT + '/fr_list.png')
    # invite into a room
    a.keyboard.press('Escape'); check(not a.evaluate("!!document.getElementById('friends-box')"), 'Esc closes it'); a.click('#menu-defense'); a.click('.mode-pick[data-mode="coop"]'); a.click('#mp-host'); room = until(a, "document.getElementById('room-code')?.textContent")
    check(bool(until(b, ROW + ".includes('In a room')")), 'B sees A in a room'); a.click('#menu-friends'); a.click('[data-do=invite]'); check(bool(until(b, "document.getElementById('fr-invite')?.textContent.includes('Co-Op')")), 'an invitation pops up at B'); a.screenshot(path=OUT + '/fr_host.png'); b.screenshot(path=OUT + '/fr_invite.png'); b.tap('#fr-invite button:last-child')
    # join mid game
    a.click('#fr-close'); a.click('#btn-mpstart'); until(a, "window.__game?.mp()?.net === 'host'"); a.evaluate('__game.g.waves.index = 4')
    check(bool(until(b, ROW + ".includes('wave 5') && " + ROW + ".includes('1/4')")), 'B sees the match: ' + b.evaluate(ROW)); b.screenshot(path=OUT + '/fr_play.png'); b.tap('[data-do=join]')
    check(bool(until(b, 'window.__game && __game.mp() && __game.mp().snaps > 3', 60000)) and b.evaluate('__game.mp().code') == room and b.evaluate('__game.g.waves.index') == 4, 'one tap: in the running match')
    check(bool(until(a, '__game.mp().players.length === 2')), 'and the host has them')
    # a stranger learns nothing; a third friend sees a guest's match too
    c = player('C', {'width': 844, 'height': 390}, True); c.goto(BASE); c.tap('#menu-friends'); c.fill('#fr-in', b.evaluate("JSON.parse(localStorage.getItem('bof.friends')).code")); c.press('#fr-in', 'Enter'); time.sleep(4)
    check('waiting' in c.evaluate(ROW).lower() and not c.evaluate("!!document.querySelector('.fr-row.on')"), 'somebody not accepted sees nothing'); check(len(b.evaluate("JSON.parse(localStorage.getItem('bof.friends')).asks")) == 1 and not b.evaluate("!!document.getElementById('friends-box')") and b.evaluate("!!document.getElementById('fr-ask')"), 'the request shows in the match too, without opening the list'); c.screenshot(path=OUT + '/fr_wide.png')
    b.goto(BASE); check(bool(until(b, "document.getElementById('menu-friends').textContent.includes('1 request')")), 'and is there afterwards'); check(bool(until(b, "document.getElementById('fr-ask')?.textContent.includes('wants to be your friend')")), 'and pops up on the menu'); b.screenshot(path=OUT + '/fr_ask.png')
    b.tap('#fr-ask button:last-child'); check(not b.evaluate("!!document.getElementById('fr-ask')") and '1 request' in b.evaluate("document.getElementById('menu-friends').textContent"), 'later: it goes away, the request stays')
    b.reload(); until(b, "document.getElementById('fr-ask')"); b.tap('#fr-ask .go'); check(not b.evaluate("!!document.getElementById('fr-ask')") and not b.evaluate("!!document.getElementById('friends-box')"), 'accepted with one tap on the menu'); b.tap('#menu-friends'); check(bool(until(c, "document.querySelector('.fr-row.on')")), 'accepted, C sees them')
    n = b.evaluate("document.querySelectorAll('.fr-row').length"); b.evaluate("[...document.querySelectorAll('.fr-row')].find(r => r.textContent.includes('Ana')).querySelector('.fr-del').id = 'x'"); b.tap('#x'); check(b.evaluate("document.querySelectorAll('.fr-row').length") == n, 'remove asks first'); b.tap('#x'); check(b.evaluate("document.querySelectorAll('.fr-row').length") == n - 1, 'removed')
    for x in bs: x.close()
check(not errors, f'no page errors {errors[:4]}'); print('FAILS:', len(fails)); raise SystemExit(1 if fails else 0)
