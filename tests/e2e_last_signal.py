"""Play the Breakwater entry points, objective UI and debrief on a served production build."""
import argparse
import os
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('url', help='Production build URL, including its base path')
url = parser.parse_args().url.rstrip('/') + '/'

# The simulation test covers combat. Advance cleared waves here to exercise the real
# browser transitions without turning this test into a fifteen-minute aim benchmark.
def reach_signal(page, kind):
    page.evaluate("""kind => {
      const h = window.__overrun, ov = h.ov, run = ov.rounds;
      for (let i = 0; i < 4200 && run.signal?.kind !== kind; i++) {
        h.killMobs();
        ov.update(ov.g, .1);
      }
      if (run.signal?.kind !== kind) throw Error('Missing ' + kind + ' objective');
    }""", kind)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=[
        '--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle',
        '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for mobile, map_id in [(False, 'morro'), (True, 'tropical')]:
        context = browser.new_context(
            viewport={'width': 780 if mobile else 1280, 'height': 360 if mobile else 720},
            is_mobile=mobile, has_touch=mobile, device_scale_factor=1)
        page = context.new_page()
        page.set_default_timeout(60000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' and
                ('[frame]' in msg.text or 'possess failed' in msg.text) else None)
        page.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
        if mobile:
            page.goto(url + '?fpq=low')
            page.evaluate("__lobby.onSolo({ map: 'tropical', rounds: true, minutes: 0, bots: 0, time: '' })")  # t302: off the menu
        else:
            page.goto(url + '?fpq=low')
            page.click('#menu-survival')
            page.select_option('#ov-map', map_id)
            page.evaluate("(map) => __lobby.onSolo({ map, rounds: true, minutes: 0, bots: 0, time: '' })", map_id)  # t302: off the menu
        page.get_by_role('heading', name='Last Signal').wait_for()
        assert page.locator('.mission-brief img').evaluate('(img) => img.complete && img.naturalWidth > 0')
        assert not page.locator('.mission-brief').evaluate('e => e.scrollWidth > e.clientWidth')
        deploy = page.get_by_role('button', name='Deploy as rifleman')
        deploy.tap() if mobile else deploy.click()
        page.wait_for_function("window.__possess?.cur?.scene.getObjectByName('rescue-tiltrotor')")
        page.get_by_text('Choose your weapon', exact=True).wait_for()
        assert page.evaluate('window.__game.g.map.id') == map_id
        assert page.locator('#ps-begin').bounding_box()['height'] >= 44
        if mobile:
            page.locator('#ps-pause').tap()
            sound = page.locator('#ps-sound')
            old_volume = sound.inner_text()
            sound.tap()
            assert sound.inner_text() != old_volume
            page.locator('#ps-resume').tap()
            page.locator('#ps-begin').tap()
        else:
            initial = page.evaluate('window.__overrun.ov.me.unit.y')
            page.keyboard.down('w')
            page.wait_for_timeout(450)
            page.keyboard.up('w')
            assert abs(page.evaluate('window.__overrun.ov.me.unit.y') - initial) > .1
            page.evaluate("""() => {
              const h=window.__overrun, run=h.ov.rounds, rack=run.racks[0], controller=window.__pad;
              h.teleport(rack.x,rack.y);
              const buttons=Array(17).fill(0);
              controller.pad.fake={axes:[0,0,0,0],buttons}; controller.tick(.016);
              buttons[11]=1; controller.tick(.016); buttons[11]=0; controller.tick(.016);
              if (run.weapon !== 'sniper_monkey') throw Error('Right stick did not swap at the rack');
              buttons[14]=1; controller.tick(.016); buttons[14]=0; controller.tick(.016);
              controller.pad.fake=null;
            }""")
        page.wait_for_function('!window.__overrun.ov.rounds.exploring')
        reach_signal(page, 'supply')
        page.get_by_text('Link up for supplies', exact=True).wait_for()
        page.evaluate("""() => { const h=window.__overrun, s=h.ov.rounds.signal;
          h.teleport(s.x,s.y); h.ov.update(h.ov.g,1); h.ov.noSpawn=true; }""")
        page.wait_for_function("document.querySelector('.ps-mission progress')?.value > 0")
        page.evaluate("""() => { const ov=window.__overrun.ov; ov.noSpawn=false; ov.update(ov.g,4); }""")
        assert page.evaluate('window.__overrun.ov.rounds.supplied')
        reach_signal(page, 'rescue')
        page.get_by_text('Reach the rescue beacon', exact=True).wait_for()
        assert page.evaluate("window.__possess.cur.scene.getObjectByName('field-radio').visible")
        if mobile:
            page.evaluate("""() => {
              const h=window.__overrun, ov=h.ov, s=ov.rounds.signal;
              h.teleport(s.x,s.y);
              for(let i=0;i<121;i++){h.killMobs();ov.update(ov.g,.1);}
              ov.noSpawn=true;
            }""")
            page.locator('.ps-mission strong', has_text='Rescue inbound').wait_for()
            page.evaluate("() => { const ov=window.__overrun.ov; ov.noSpawn=false; ov.update(ov.g,4); }")
            page.get_by_role('heading', name='Extraction complete').wait_for()
        else:
            page.evaluate("() => {const h=window.__overrun;h.killUnit();h.ov.update(h.ov.g,.1)}")
            page.get_by_role('heading', name='Signal lost').wait_for()
        assert 'Linked' in page.locator('.mission-stats').inner_text()
        assert not errors, errors
        page.get_by_role('button', name='Replay mission').click()
        page.get_by_role('heading', name='Last Signal').wait_for()
        assert page.evaluate('window.__game.g.map.id') == map_id
        page.get_by_role('button', name='Main menu', exact=True).click()
        page.wait_for_selector('#menu-survival')
        print('PASS', map_id, 'touch' if mobile else 'desktop', 'briefing, 3D, controls, relay, extraction, debrief, replay and main menu', flush=True)
        context.close()
    browser.close()
