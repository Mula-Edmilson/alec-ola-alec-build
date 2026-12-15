import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import {createPairRequest,approvePairRequest} from '../src/pairing.mjs';
const ownerProfile={deviceId:'12345678-1234-1234-1234-123456789abc',endpoint:'https://alec-cloud-intelligence.example.workers.dev/'};
const memoryKey=randomBytes(32).toString('hex');
test('pairing uses separately confirmed fingerprints, device-generated token and one-time response',()=>{
 const clock=()=>1000,receiver=createPairRequest({clock});
 const args={request:receiver.request,ownerProfile,memoryKey,authorize:()=>true,clock};
 assert.throws(()=>approvePairRequest({...args,confirmedFingerprint:'0'.repeat(64)}),/fingerprint/);
 assert.throws(()=>approvePairRequest({...args,confirmedFingerprint:receiver.fingerprint,authorize:()=>false}),/authorized/);
 const approved=approvePairRequest({...args,confirmedFingerprint:receiver.fingerprint});
 assert.ok(!JSON.stringify(approved).includes(memoryKey));
 assert.deepEqual(approved.enrollment.scopes,['memory:read']);
 assert.throws(()=>receiver.accept(approved.response,'0'.repeat(64)),/fingerprint/);
 const result=receiver.accept(approved.response,approved.fingerprint);
 assert.equal(result.memoryKey,memoryKey);
 assert.equal(createHash('sha256').update(result.token).digest('hex'),approved.enrollment.tokenDigest);
 assert.equal(result.recordId,'desktop-'+ownerProfile.deviceId);
 assert.throws(()=>receiver.accept(approved.response,approved.fingerprint),/consumed/);
});
test('expired or tampered requests are rejected',()=>{
 let now=1000;const clock=()=>now,receiver=createPairRequest({clock});
 const args={request:receiver.request,ownerProfile,memoryKey,authorize:()=>true,clock,confirmedFingerprint:receiver.fingerprint};
 assert.throws(()=>approvePairRequest({...args,request:{...receiver.request,tokenDigest:'1'.repeat(64)}}),/fingerprint/);
 const approved=approvePairRequest(args);now+=601;
 assert.throws(()=>approvePairRequest(args),/invalid/);
 assert.throws(()=>receiver.accept(approved.response,approved.fingerprint),/expired/);
});
