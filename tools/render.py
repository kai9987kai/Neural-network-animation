"""Offline, fixed-step MP4 output for the bundled HyperLab editor.

Requires Python 3.9+, Playwright Chromium and FFmpeg with libx264.
Renders each frame separately, so encoding can take longer than real time.
"""
import argparse
import base64
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SCENES = ['drift', 'orbit', 'helix', 'vortex', 'terrain', 'classic']
# Expose the clock in an ephemeral copy inside the renderer only.
DRIVER = """
boot();
state.running=false;
window.prepare=(args)=>{
  const cfg=validate(args.cfg || sceneConfig(args.name));
  cfg.modeSelect='canvas';cfg.quality='1';
  changeFocus(true);
  applyConfig(cfg,false);
  window.debt=0;
};
window.frame=(interval)=>{
  window.debt+=interval*num('playSpeed');
  let changed=false;
  while(window.debt+1e-8>=1){advance();window.debt-=1;changed=true;}
  if(changed)renderFrame(false);
  return canvas.toDataURL('image/jpeg',.985).split(',')[1];
};
"""

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument('--scene', choices=SCENES+['all'], default='drift')
    mode.add_argument('--config', type=Path, help='Exported HyperLab JSON')
    parser.add_argument('--width',type=int,default=1280)
    parser.add_argument('--height',type=int,default=720)
    parser.add_argument('--seconds',type=float,default=4, help='Duration of each scene')
    parser.add_argument('--fps',type=int,choices=[24,25,30,50,60],default=30)
    parser.add_argument('--out',type=Path,default=Path('HyperLab-Render.mp4'))
    parser.add_argument('--browser',help='Path to a Chromium executable')
    args=parser.parse_args()
    if args.out.exists(): parser.error('Output exists. Choose a new filename.')
    if args.out.suffix.lower()!='.mp4':parser.error('Choose an MP4 output path.')
    if not all(64<=d<=4096 and d%2==0 for d in (args.width,args.height)) or args.width*args.height>12582912:
        parser.error('Use even dimensions from 64 to 4096, up to 12 megapixels.')
    if not .5<=args.seconds<=3600: parser.error('Choose between 0.5 and 3600 seconds.')
    if not shutil.which('ffmpeg'):parser.error('Install FFmpeg with libx264 and add it to PATH.')
    cfg=None
    if args.config:
        data=json.loads(args.config.read_text(encoding='utf-8-sig'))
        if not isinstance(data,dict) or not data: parser.error('Expected a HyperLab JSON object.')
        cfg=data.get('config',data)
        if not isinstance(cfg,dict) or not cfg: parser.error('Empty configuration.')
    names=SCENES if args.scene=='all' else [args.scene]
    n=max(1,round(args.fps*args.seconds))
    html=(ROOT/'HyperLab.html').read_text(encoding='utf-8')
    if html.count('\nboot();\n')!=1: parser.error('Use the matching editor build.')
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
        executable=args.browser
        if not executable and not Path(pw.chromium.executable_path).is_file():
            executable=shutil.which('chromium') or shutil.which('google-chrome')
        browser=pw.chromium.launch(executable_path=executable,args=['--disable-gpu'])
        try:
            page=browser.new_page(offline=True,viewport={'width':args.width,'height':args.height},reduced_motion='reduce')
            page.set_content(html.replace('\nboot();\n',DRIVER))
            output=Path(tmp)/'movie.mp4'
            command=['ffmpeg','-nostdin','-v','error','-f','image2pipe','-framerate',str(args.fps),
                     '-c:v','mjpeg','-i','pipe:0','-an','-threads','3','-c:v','libx264','-crf','16',
                     '-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart',str(output)]
            with subprocess.Popen(command,stdin=subprocess.PIPE) as proc:
                try:
                    for name in names:
                        print('Rendering',args.config or name,'·',n,'frames',flush=True)
                        page.evaluate('a=>window.prepare(a)',{'name':name,'cfg':cfg})
                        for i in range(n):
                            raw=page.evaluate('dt=>window.frame(dt)',60/args.fps if i else 0)
                            proc.stdin.write(base64.b64decode(raw))
                finally:
                    proc.stdin.close()
                if proc.wait():raise RuntimeError('FFmpeg failed to encode the video.')
            with output.open('rb') as src,args.out.open('xb') as dest:shutil.copyfileobj(src,dest)
            print(args.out, args.width,'×',args.height,args.fps,'fps',n*len(names),'frames')
        finally:
            browser.close()
if __name__=='__main__':main()
