// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const header=readFileSync(new URL('./SongSourceLinks.h',import.meta.url),'utf8');
const source=header.match(/R"TIHULUJS\(([\s\S]*?)\)TIHULUJS"/)[1]
  .replace('__TIHULU_PREFIX__',JSON.stringify('http://127.0.0.1:49152/session/'))
  .replace('__TIHULU_TOKEN__',JSON.stringify('per-view-token'));

function fixture(href='http://127.0.0.1:49152/session/camera/index.html',top=true) {
  const callbacks=new Map(),reports=[];
  const window={__JUCE__:{backend:{emitEvent:(...args)=>reports.push(args)}}};
  window.top=top?window:{};
  const document={addEventListener:(type,fn)=>callbacks.set(type,fn)};
  vm.runInNewContext(source,{window,document,location:{href},URL});
  const click=(url,{trusted=true,type='click',button=0,prevented=false,download=false}={})=>{
    let stopped=false;
    const anchor={href:url,hasAttribute:name=>name==='download'&&download};
    callbacks.get(type)?.({type,isTrusted:trusted,button,defaultPrevented:prevented,
      target:{closest:()=>anchor},preventDefault:()=>{stopped=true;}});
    return stopped;
  };
  return {callbacks,reports,click};
}

test('a trusted source click keeps the local editor and emits its per-view HTTPS request',()=>{
  const page=fixture();
  assert.equal(page.click('https://github.com/Tihulu/Tihulu-Web-Studio/issues/new?title=Song'),true);
  assert.equal(page.click('https://akorlar.com/zombie',{type:'auxclick',button:1}),true);
  assert.equal(page.reports.length,2);
  assert.equal(page.reports[0][0],'tihuluSongSource');
  assert.equal(page.reports[0][1].token,'per-view-token');
  assert.equal(page.reports[1][1].url,'https://akorlar.com/zombie');
});

test('programmatic clicks, foreign documents and unsafe schemes cannot request an external browser',()=>{
  const page=fixture();
  for(const [url,options] of [
    ['https://akorlar.com/',{trusted:false}],['https://akorlar.com/',{prevented:true}],
    ['https://akorlar.com/',{button:2}],['https://akorlar.com/',{download:true}],
    ['http://akorlar.com/',{}],['javascript:alert(1)',{}],['file:///tmp/song',{}],
    ['https://user:secret@akorlar.com/',{}],['https://akorlar.com:8443/',{}]
  ])assert.equal(page.click(url,options),false);
  assert.equal(page.reports.length,0);
  assert.equal(fixture('https://example.com/').callbacks.size,0);
  assert.equal(fixture(undefined,false).callbacks.size,0);
});
