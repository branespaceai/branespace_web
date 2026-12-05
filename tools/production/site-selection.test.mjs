/** No Cloudflare requests. Immutable version and release-file receipt boundaries. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { activateSiteDownloads } from './activate-site-downloads.mjs';
import { activeSiteMap, readActiveSite, siteSelection } from './site-selection.mjs';
import { productionConfig } from './config.mjs';
import { APPLICATION_ACCOUNT } from '../../apps/site/scripts/stage-application-object.mjs';
import { MAX_DOWNLOAD_PATHS } from '../../apps/site/src/worker/downloads.ts';

const sha = str => createHash('sha256').update(str).digest('hex');
const base = '{"schemaVersion":1,"files":[]}';
const old = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', versionId = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const oldDeployment = 'cccccccc-cccc-4ccc-cccc-cccccccccccc', nextDeployment='dddddddd-dddd-4ddd-dddd-dddddddddddd';
const revision='a'.repeat(40), account=APPLICATION_ACCOUNT;
const text = JSON.stringify({schemaVersion:1,installRelease:'0.1.0/1',baseSha256:sha(base),mapSha256:'2'.repeat(64)})+'\n';
const approved = sha(text), selected = JSON.parse(text);
const storeReceipt = { ...selected, selectionSha256:approved, bucket:'branespace-app-releases',
  downloadMapBinding:'sha256:'+selected.mapSha256, aptValidUntil: null, verifiedPaths:30, verifiedObjects:29, deployed:false };
const values = { SITE_MODE:'live',APPLICATION_RELEASE_CHANNEL:'production',APPLICATION_INSTALL_RELEASE:'0.1.0/1',
  APPLICATION_DOWNLOADS:'sha256:'+selected.mapSha256 };
const candidate = { id:versionId, annotations:{'workers/tag':revision}, resources:{bindings:[
  ...Object.entries(values).map(([name,text])=>({type:'plain_text',name,text})),
  {type:'r2_bucket',name:'APPLICATION_RELEASES',bucket_name:'branespace-app-releases'}]} };

test('release receipts accept a full combined download map within its published path limit', () => {
  const receipt = count => JSON.stringify({ ...storeReceipt, verifiedPaths: count, verifiedObjects: count + 1 });
  for (const count of [1, 256, 320, 321, MAX_DOWNLOAD_PATHS]) {
    assert.deepEqual(siteSelection(approved, text, receipt(count)), selected);
  }
  for (const count of [0, 1.5, MAX_DOWNLOAD_PATHS + 1]) {
    assert.throws(() => siteSelection(approved, text, receipt(count)), /store receipt/);
  }
});

test('approval and store receipt bind the same prior map, immutable bytes, pointer and production bucket', () => {
  assert.deepEqual(siteSelection(approved,text,JSON.stringify(storeReceipt)),selected);
  for(const [key,value] of Object.entries({mapSha256:'3'.repeat(64),verifiedObjects:95,bucket:'branespace-app-releases-staging',
    installRelease:'0.1.1/1',selectionSha256:'4'.repeat(64),aptValidUntil: Date.now() - 1,deployed:true})) {
    assert.throws(()=>siteSelection(approved,text,JSON.stringify({...storeReceipt,[key]:value})));
  }
  assert.throws(()=>siteSelection(sha('different'),text,JSON.stringify(storeReceipt)));
});

test('active version API resolves absence, legacy JSON and immutable production map', async () => {
  const response = body => new Response(JSON.stringify({success:true,result:body}));
  const fetcher = async (url,opts) => {
    assert.equal(opts.redirect,'error'); assert.equal(opts.headers.Authorization,'Bearer fixture');
    assert.ok(url.startsWith('https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/branespace-site/'));
    if (url.endsWith('/deployments')) return response({deployments:[{id:nextDeployment,versions:[{version_id:versionId,percentage:100}]}]});
    assert.ok(url.endsWith('/versions/'+versionId)); return response(candidate);
  };
  assert.equal((await readActiveSite(account,'fixture',fetcher)).mapSha256,selected.mapSha256);
  assert.equal(activeSiteMap({resources:{bindings:[]}},account),sha(base));
  assert.equal(activeSiteMap({resources:{bindings:[{name:'APPLICATION_DOWNLOADS',type:'plain_text',text:base}]}},account),sha(base));
  assert.throws(()=>activeSiteMap({resources:{bindings:[{name:'APPLICATION_DOWNLOADS',type:'plain_text',text:'sha256:'+selected.mapSha256}]}},account));
});

for (const mode of ['success','source-tag-drift','concurrent-map','catalog-expires-during-upload','lost-activation']) {
  test('versioned native activation: '+mode, async t => {
    const dir=await mkdtemp(join(tmpdir(),'native-activation-'));
    t.after(()=>rm(dir,{recursive:true,force:true}));
    const cfg=join(dir,'site.json'),receipt=join(dir,'receipt.jsonl');
    await writeFile(cfg,JSON.stringify(await productionConfig('site',{CLOUDFLARE_ACCOUNT_ID:account})));
    const options={config:cfg,receipt,selectionText:text,storeReceiptText:JSON.stringify(storeReceipt),approved,revision,token:'fixture'};
    let now = Date.now();
    if (mode === 'catalog-expires-during-upload') {
      t.mock.method(Date, 'now', () => now);
      options.storeReceiptText = JSON.stringify({ ...storeReceipt, aptValidUntil: now + 60000 });
    }
    let active=false, uploaded=false, attempted=0;
    async function readActive() {
      if (active) return {versionId,deployment:nextDeployment,mapSha256:selected.mapSha256,version:candidate};
      return {versionId:old,deployment:oldDeployment,mapSha256:uploaded && mode==='concurrent-map'?'3'.repeat(64):selected.baseSha256};
    }
    async function readVersion() {
      if (mode === 'catalog-expires-during-upload') now += 120000;
      return mode==='source-tag-drift'?{...candidate,annotations:{'workers/tag':'f'.repeat(40)}}:candidate;
    }
    async function run(args,output) {
      if(args[1]==='upload') {
        assert.ok(!uploaded); uploaded=true;
        assert.ok(args.includes('APPLICATION_DOWNLOADS:sha256:'+selected.mapSha256));
        await writeFile(output,JSON.stringify({type:'version-upload',version:1,worker_name:'branespace-site',version_id:versionId})+'\n');
      } else {
        assert.equal(args[1],'deploy'); assert.ok(args.includes(versionId+'@100%')); attempted++;active=true;
        if(mode==='lost-activation') throw Error('fixture lost acknowledgement');
      }
    }
    const start=()=>activateSiteDownloads(options,{readActive,readVersion,run});
    if(mode==='success') assert.equal((await start()).state,'active_version_verified');
    else await assert.rejects(start);
    if(mode!=='lost-activation' && mode!=='success') assert.equal(attempted,0);
    else assert.equal(attempted,1);
    const rows=(await readFile(receipt,'utf8')).trim().split('\n').map(line=>JSON.parse(line));
    assert.equal(rows.at(-1).state,{success:'active_version_verified','lost-activation':'activation_intent',
      'concurrent-map':'uploaded','catalog-expires-during-upload':'uploaded','source-tag-drift':'uploaded'}[mode]);
    await assert.rejects(start);
    assert.ok(attempted<=1);
  });
}

test('independent revisions require one original protected selection and a matching full store receipt', () => {
  const revisions={macos:2,windows:1};
  const source={...selected,schemaVersion:2,desktopRevisions:revisions};
  const document=JSON.stringify(source)+'\n', approved=sha(document);
  const completed={...storeReceipt,schemaVersion:2,selectionSha256:approved,desktopRevisions:revisions};
  assert.deepEqual(siteSelection(approved,document,JSON.stringify(completed)),source);
  for(const changed of [{macos:1,windows:2},undefined,{macos:2},{macos:0,windows:1},{macos:2,windows:'1'},
    {macos:2,windows:1,linux:3},{macos:2,windows:10000}]) {
    assert.throws(()=>siteSelection(approved,document,JSON.stringify({...completed,desktopRevisions:changed})));
    const wrong=JSON.stringify({...source,desktopRevisions:changed});
    if (JSON.stringify(changed) !== JSON.stringify({macos:1,windows:2})) {
      assert.throws(()=>siteSelection(sha(wrong),wrong,JSON.stringify({...completed,desktopRevisions:changed,selectionSha256:sha(wrong)})));
    }
  }
  assert.throws(()=>siteSelection(approved,document,JSON.stringify({...completed,schemaVersion:1})));
  assert.throws(()=>siteSelection(sha(text),text,JSON.stringify({...storeReceipt,desktopRevisions:revisions})));
  const withArm = { ...revisions, windowsArm64: 4 };
  const armSource = { ...source, desktopRevisions:withArm }, armText = JSON.stringify(armSource);
  const armReceipt = { ...completed, selectionSha256:sha(armText), desktopRevisions:withArm };
  assert.deepEqual(siteSelection(sha(armText),armText,JSON.stringify(armReceipt)),armSource);
  for (const changed of [revisions, {...withArm,windowsArm64:3}, {...withArm,windowsArm64:'4'}]) {
    assert.throws(()=>siteSelection(sha(armText),armText,JSON.stringify({...armReceipt,desktopRevisions:changed})));
  }
  assert.throws(()=>siteSelection(approved,document,JSON.stringify({...completed,desktopRevisions:withArm})));
});

test('activation binds both selected revisions, carries them through a legacy Linux update, and refuses candidate drift', async t=>{
  const dir=await mkdtemp(join(tmpdir(),'native-desktop-activation-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const config=join(dir,'site.json');await writeFile(config,JSON.stringify(await productionConfig('site',{CLOUDFLARE_ACCOUNT_ID:account})));
  const binding='0.1.0/1;macos=2;windows=1';
  const storedSource={...selected,schemaVersion:2,desktopRevisions:{macos:2,windows:1}};
  const armSource={...storedSource,desktopRevisions:{macos:2,windows:1,windowsArm64:4}};
  const withArm=binding+';windows-arm64=4', priorArm='0.1.0/1;macos=1;windows=1;windows-arm64=4';
  for (const [name,source,prior,actual,success,expected=binding] of [
    ['mac',storedSource,'0.1.0/1',binding,true],
    ['linux',selected,binding,binding,true],
    ['change',storedSource,'0.1.0/1','0.1.0/1;macos=1;windows=2',false],
    ['legacy-base',{...selected,installRelease:'0.1.0/2'},binding,'0.1.0/2',false],
    ['new-arm',armSource,binding,withArm,true,withArm],
    ['carry-legacy-arm',selected,withArm,withArm,true,withArm],
    ['carry-held-arm',storedSource,priorArm,withArm,true,withArm],
    ['explicit-arm-advance',armSource,binding+';windows-arm64=3',withArm,true,withArm],
    ['arm-version',{...storedSource,installRelease:'0.1.1/1'},withArm,binding,false],
    ['lost-arm',armSource,binding,binding,false,withArm],
    ['changed-held-arm',storedSource,priorArm,binding+';windows-arm64=3',false,withArm],
  ]) {
    const selectedText=JSON.stringify(source)+'\n',selectionSha=sha(selectedText), receipt=join(dir,name);
    const store={...storeReceipt,...source,selectionSha256:selectionSha};let active=false,issued=false,uploaded=false;
    const workerWith=text=>({...candidate,resources:{bindings:candidate.resources.bindings.map(row=>row.name==='APPLICATION_INSTALL_RELEASE'?{...row,text}:row)}});
    const result=activateSiteDownloads({config,receipt,selectionText:selectedText,storeReceiptText:JSON.stringify(store),approved:selectionSha,revision,token:'fixture'}, {
      readActive:async()=>active?{deployment:nextDeployment,versionId,mapSha256:source.mapSha256,version:workerWith(actual)}:
        {deployment:oldDeployment,versionId:old,mapSha256:source.baseSha256,version:workerWith(prior)},
      readVersion:async()=>workerWith(actual),
      run:async(args,output)=>{ if(args[1]==='upload'){
        uploaded=true; assert.ok(args.includes('APPLICATION_INSTALL_RELEASE:'+expected));await writeFile(output,JSON.stringify({type:'version-upload',version:1,worker_name:'branespace-site',version_id:versionId})+'\n');
      }else{issued=true;active=true;} },
    });
    if(success)assert.equal((await result).state,'active_version_verified');else await assert.rejects(result);
    assert.equal(issued,success);
    if(name==='legacy-base' || name==='arm-version') assert.equal(uploaded,false);
  }
});
