"""Exercise scene generation, time control, file exchange and layout offline."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse,base64,json,hashlib,shutil,tempfile

def verify(condition,message):
    if not condition:raise AssertionError(message)

def run(browser,source):
    context=browser.new_context(offline=True,reduced_motion='reduce',accept_downloads=True,
                                viewport={'width':1000,'height':700})
    errors=[];requests=[];results=[]
    context.on('page',lambda page:page.on('pageerror',lambda e:errors.append(str(e))))
    context.on('request',lambda req:requests.append(req.url) if req.url.startswith(('https:','http:')) else None)
    page=context.new_page()
    page.set_default_timeout(8000)
    page.goto(source.as_uri())
    def passed(desc):
        verify(not errors,errors)
        verify(not requests,requests)
        print('PASS ',desc,flush=True);results.append(desc)
    def pixels():
        raw=page.locator('#animationCanvas').evaluate('el=>el.toDataURL().split(",")[1]')
        return hashlib.sha256(base64.b64decode(raw)).hexdigest()
    def click(id):page.locator('#'+id).click()
    def settle():page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))')
    def value(id):return page.locator('#'+id).input_value()
    def read_config():
        click('openPresets')
        with page.expect_download() as pending:click('exportConfig')
        result=json.loads(pending.value.path().read_bytes())['config']
        page.keyboard.press('Escape')
        return result
    verify(page.locator('#stateReadout').text_content()=='Paused','Reduced motion should start paused')
    passed('Reduced motion starts paused')
    starts=set()
    for name in ['drift','helix','orbit','vortex','terrain','classic']:
        page.locator('[data-scene='+name+']').click()
        frame=pixels()
        starts.add(frame)
        verify(page.locator('#shapeHud').inner_text()!='0','No particles')
        click('step')
        next_frame=pixels()
        verify(frame!=next_frame,name+' did not move')
        page.mouse.move(280,260)
        page.keyboard.press('Home')
        verify(pixels()==frame,name+' restart differs with pointer mode None')
        click('step')
        verify(pixels()==next_frame,name+' frame step mismatch')
    verify(len(starts)==6,'Expected distinct scenes')
    passed('All six scenes are distinct, animate and reproduce restart and first step pixels')
    page.locator('[data-scene=drift]').click()
    old=pixels()
    page.locator('#paletteSelect').select_option('solar');settle()
    verify(old!=pixels(),'Palette did not affect field')
    page.keyboard.press('Control+z')
    verify(value('paletteSelect')=='prism','Keyboard undo failed')
    click('redo')
    verify(value('paletteSelect')=='solar','Redo failed')
    page.locator('#swatches input').first.evaluate("e=>{e.value='#78ff9f';e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))}")
    verify(value('paletteSelect')=='custom','Custom colour did not select custom palette')
    passed('Palette editing, undo and redo')
    click('motionTab')
    page.locator('#lfoTarget').select_option('time')
    page.locator('#rotation').press('End')
    page.locator('#zoom').press('ArrowRight')
    page.locator('#lfoPeriod').press('Home')
    page.locator('#playSpeed').select_option('.5')
    click('sceneTab')
    seed='A "seed" </script><b> & Ω ★'
    page.locator('#seedInput').fill(seed)
    page.locator('#seedInput').press('Tab')
    cfg=read_config()
    verify(cfg['custom'][0]=='#78ff9f' and cfg['rotation']=='180' and cfg['zoom']=='101','Motion/custom export failed')
    verify(cfg['seedInput']==seed and cfg['lfoTarget']=='time','Seed or modulation mismatch')
    click('shuffle')
    def load(obj):
        page.locator('#importFile').set_input_files({'name':'project.json','mimeType':'application/json','buffer':json.dumps(obj).encode()})
    load(cfg)
    page.wait_for_function("()=>document.getElementById('paletteSelect').value==='custom'")
    verify(read_config()==cfg,'Config round trip differs')
    passed('All v3 settings round-trip including custom colours, motion and Unicode seed')
    for bad in [{'networkSelect':'invalid'},dict(cfg,custom=['red']*7),{'unknown':1},dict(cfg,temperature='NaN')]:
        load(bad)
        page.wait_for_function("()=>document.getElementById('status').textContent.startsWith('Import failed')")
        verify(read_config()==cfg,'Invalid file changed settings')
        page.evaluate("document.getElementById('status').textContent=''")
    passed('Invalid settings, arbitrary JSON and malformed colours rejected atomically')
    with tempfile.TemporaryDirectory() as folder:
        click('openExport')
        with page.expect_download() as pending:click('savePlayer')
        target=Path(folder)/'clip.html';pending.value.save_as(target)
        page.keyboard.press('Escape')
        player=context.new_page()
        player.goto(target.as_uri())
        verify(player.locator('#seedInput').input_value()==seed,'Escaped player seed did not survive')
        verify(player.locator('#controls').is_hidden() and player.locator('#animationCanvas').is_visible(),'Player controls visible')
        verify(player.locator('#animationCanvas').evaluate("c=>[c.width,c.height]")==[1000,700],'Player does not fill viewport')
        verify(player.locator('#time').text_content()=='00:00.00','Player time did not start at zero')
        player.mouse.click(40,50)
        player.wait_for_function("document.querySelector('#time').textContent!=='00:00.00'")
        player.keyboard.press('Space')
        verify(player.locator('#stateReadout').text_content()=='Paused','Player failed to pause')
        player.close()
    passed('Exported player loads offline, renders full window, preserves escaped seed and responds to controls')
    click('focus')
    verify(page.locator('#controls').is_hidden(),'Focus mode did not engage')
    page.keyboard.press('Escape')
    verify(page.locator('#controls').is_visible(),'Escape did not restore UI')
    passed('Focus view and keyboard exit')
    for width,height in [(320,568),(390,844),(760,900),(768,1024),(844,390),(1024,768),(1366,768),(1440,900)]:
        page.set_viewport_size({'width':width,'height':height})
        for tab in ['motionTab','engineTab','sceneTab']:
            click(tab)
            overflow=page.evaluate("""()=>['topbar','transport','scrollArea','controls'].filter(id=>{
              const e=document.getElementById(id);return e.scrollWidth>e.clientWidth+1;})""")
            verify(not overflow,(width,height,tab,overflow))
    passed('Eight viewport sizes across all inspector tabs with no horizontal overflow')
    page.evaluate("""()=>{localStorage.setItem('hyperlab_presets',JSON.stringify([{name:{toString:'X'}}]));
                   localStorage.setItem('hyperlab_session','invalid');}""")
    page.reload();click('step')
    verify(page.locator('#shapeHud').inner_text()!='0','Malformed storage disrupted boot')
    page.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw new Error('Unavailable')}})")
    page.reload()
    click('openPresets')
    page.locator('#presetName').fill('In memory')
    click('savePreset')
    verify('In memory' in page.locator('#presetList').inner_text(),'In-memory preset failed')
    passed('Corrupt local data and blocked storage have usable fallbacks')
    context.close()
    print('Passed',len(results),'studio test groups.')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('html',nargs='?',type=Path,default=Path('HyperLab.html'))
    parser.add_argument('--browser')
    args=parser.parse_args()
    with sync_playwright() as pw:
        executable=args.browser
        if not executable and not Path(pw.chromium.executable_path).is_file():
            executable=shutil.which('chromium') or shutil.which('google-chrome')
        browser=pw.chromium.launch(executable_path=executable,args=['--disable-gpu'])
        try:
            print('Chromium',browser.version,'|',args.html.name,'| offline')
            run(browser,args.html.resolve(strict=True))
        finally:browser.close()
