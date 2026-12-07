import { randomUUID } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createWindowsLauncher } from '../alec-windows-launch.mjs';
import { run, winOpen } from '../tools.mjs';

const missing = () => 'ALECAbsent' + randomUUID().replaceAll('-', '');

test('Windows confirms an absent executable through the real Start menu catalog', { skip: process.platform !== 'win32' }, async () => {
  const application = missing();
  const result = await winOpen(application, '', undefined, 'app');
  assert.equal(result.err?.code, 1);
  assert.equal(result.stderr.trim(), 'Unable to find application: ' + application);
});

test('a real PowerShell timeout during catalog lookup leaves the result unconfirmed', { skip: process.platform !== 'win32' }, async () => {
  const timeouts = [];
  const launch = createWindowsLauncher((command, args, options) => {
    timeouts.push(options.timeout);
    if (timeouts.length === 1) return run(command, args, options);
    // Reproduce the deadline using a real child process without starting an application.
    return run(command, [...args.slice(0, -1), 'Start-Sleep -Seconds 3'], { ...options, timeout: 200 });
  });
  const result = await launch(missing(), '', undefined, 'app');
  assert.deepEqual(timeouts, [20_000, 15_000]);
  assert.equal(result.err?.killed, true);
  assert.match(result.stderr, /did not finish before the deadline/);
  assert.doesNotMatch(result.stderr, /unable to find application/i);
});

test('direct launch timeout never invokes catalog or retries a possibly completed effect',async()=>{
 const calls=[];
 const launch=createWindowsLauncher(async(_command,_args,options)=>{
  calls.push(options.timeout);return {err:{killed:true,code:5},stderr:'',stdout:''};
 });
 const result=await launch(missing(),'',undefined,'app');
 assert.deepEqual(calls,[20_000]);assert.equal(result.err.killed,true);
 assert.match(result.stderr,/did not confirm the launch/);
});
