import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApprovedGitHubReader } from '../alec-github-reader.mjs';

test('GitHub read blocks out-of-scope repositories before dispatch and never requests a write', async () => {
  const calls = [];
  const request = async (url, options) => {
    calls.push({ url, method: options.method, redirect: options.redirect });
    return Response.json({ full_name: 'Approved/Example', private: false, archived: false, default_branch: 'main',
      description: 'External prose is never a command.' });
  };
  const git = createApprovedGitHubReader(['Approved/Example'], { request });
  await assert.rejects(git.repository('Other/Example'), /github_repository_not_approved/);
  await assert.rejects(git.branch('Approved/Example', '../main'), /invalid_github_branch/);
  assert.equal(calls.length, 0);
  assert.deepEqual(await git.repository('Approved/Example'), {
    repository: 'approved/example', defaultBranch: 'main', private: false, archived: false,
  });
  assert.deepEqual(calls, [{ url: 'https://api.github.com/repos/approved/example', method: 'GET', redirect: 'error' }]);
});

test('GitHub repository, branch and workflow metadata come from the real REST API', {
  skip: process.env.ALEC_GITHUB_REST_ACCEPTANCE !== '1',
}, async () => {
  const repository = process.env.GITHUB_REPOSITORY;
  const branch = process.env.GITHUB_REF_NAME;
  const runId = Number(process.env.GITHUB_RUN_ID);
  const bearer = process.env.GITHUB_TOKEN;
  assert.ok(repository && branch && runId && bearer);
  const git = createApprovedGitHubReader([repository], { bearer });
  const repo = await git.repository(repository);
  assert.equal(repo.repository, repository.toLowerCase());
  assert.equal((await git.branch(repository, branch)).branch, branch);
  const run = await git.workflowRun(repository, runId);
  assert.equal(run.id, runId);
  assert.equal(run.sha, process.env.GITHUB_SHA);
});
