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
