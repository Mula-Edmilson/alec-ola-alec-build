const REPOSITORY = /^[a-zA-Z0-9-]{1,39}\/[a-zA-Z0-9_.-]{1,100}$/u;
const BRANCH = /^(?![-.])[a-zA-Z0-9_./-]{1,240}$/u;
const SHA = /^[a-f0-9]{40}$/u;
const MAX_RESPONSE = 512 * 1024;
const API = 'https://api.github.com';

function repositoryName(value) {
  if (typeof value !== 'string' || !REPOSITORY.test(value) ||
      ['.', '..'].includes(value.split('/')[1])) throw Error('invalid_github_repository');
  return value.toLowerCase();
}

async function boundedJson(response) {
  if (!response.ok) {
    if ([429, 500, 502, 503, 504].includes(response.status)) throw Error('github_temporarily_unavailable');
    throw Error('github_read_unavailable');
  }
  if (!response.body || Number(response.headers.get('content-length')) > MAX_RESPONSE) throw Error('github_result_limit');
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_RESPONSE) throw Error('github_result_limit');
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(chunks, length).toString('utf8'));
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function createGitHubRepositoryScope(repositories) {
  if (!Array.isArray(repositories) || repositories.length < 1 || repositories.length > 32) {
    throw Error('invalid_github_allowlist');
  }
  const allowed = new Set(repositories.map(repositoryName));
  return repository => {
    const name = repositoryName(repository);
    if (!allowed.has(name)) throw Error('github_repository_not_approved');
    return name;
  };
}

export function normalizeGitHubFileReceipt({ repository, path, commit } = {}) {
  if (typeof commit !== 'string' || !SHA.test(commit.toLowerCase()) ||
      typeof path !== 'string' || path.length > 512 ||
      path.split('/').some(part => !/^[A-Za-z0-9_.-][A-Za-z0-9_. -]{0,127}$/u.test(part) ||
        part === '.' || part === '..' || part.endsWith(' '))) {
    throw Error('invalid_github_file_reference');
  }
  return { repository: repositoryName(repository), path, commit: commit.toLowerCase() };
}

export function createApprovedGitHubReader(repositories, { request = fetch, bearer } = {}) {
  const approved = createGitHubRepositoryScope(repositories);
  if (bearer !== undefined && (typeof bearer !== 'string' || !/^[A-Za-z0-9._-]{16,4096}$/u.test(bearer))) {
    throw Error('invalid_github_credential');
  }

  async function read(repository, suffix, signal) {
    const deadline = AbortSignal.timeout(5_000);
    const bounded = signal ? AbortSignal.any([deadline, signal]) : deadline;
    bounded.throwIfAborted();
    const headers = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}),
    };
    const result = await boundedJson(await request(API + '/repos/' + repository + suffix,
      { method: 'GET', headers, redirect: 'error', signal: bounded }));
    bounded.throwIfAborted();
    return result;
  }

  return Object.freeze({
    async repository(repository, signal) {
      const name = approved(repository);
      const result = await read(name, '', signal);
      if (repositoryName(result.full_name) !== name || typeof result.private !== 'boolean' ||
          typeof result.archived !== 'boolean' || typeof result.default_branch !== 'string' || !BRANCH.test(result.default_branch)) {
        throw Error('github_repository_unverified');
      }
      return { repository: name, defaultBranch: result.default_branch, private: result.private, archived: result.archived };
    },
    async branch(repository, branch, signal) {
      const name = approved(repository);
      if (typeof branch !== 'string' || !BRANCH.test(branch) ||
          branch.split('/').some(part => !part || part.startsWith('.') || part.endsWith('.lock')) ||
          branch.includes('..')) throw Error('invalid_github_branch');
      const result = await read(name, '/branches/' + encodeURIComponent(branch), signal);
      if (result.name !== branch || typeof result.protected !== 'boolean' ||
          typeof result.commit?.sha !== 'string' || !SHA.test(result.commit.sha)) throw Error('github_branch_unverified');
      return { repository: name, branch, sha: result.commit.sha, protected: result.protected };
    },
    async workflowRun(repository, id, signal) {
      const name = approved(repository);
      if (!Number.isSafeInteger(id) || id < 1) throw Error('invalid_github_run_id');
      const result = await read(name, '/actions/runs/' + id, signal);
      if (result.id !== id || repositoryName(result.repository?.full_name) !== name ||
          typeof result.head_sha !== 'string' || !SHA.test(result.head_sha) ||
          !['completed', 'in_progress', 'queued', 'requested', 'waiting', 'pending'].includes(result.status) ||
          (result.conclusion !== null && !['success', 'failure', 'neutral', 'cancelled', 'skipped',
            'timed_out', 'action_required', 'stale', 'startup_failure'].includes(result.conclusion))) {
        throw Error('github_run_unverified');
      }
      return { repository: name, id, sha: result.head_sha, status: result.status, conclusion: result.conclusion };
    },
  });
}
