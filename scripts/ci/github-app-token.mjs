#!/usr/bin/env node
// Prints a GitHub App installation token for this repository (valid one hour), so CI never holds a long-lived token
// that expires or is revoked with its owner's account.
//
// Env: GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY (the app's .pem, or that file base64-encoded), and the repository as
// CIRCLE_PROJECT_USERNAME/CIRCLE_PROJECT_REPONAME (set by CircleCI) or GITHUB_REPOSITORY (owner/name).
import { createSign } from 'node:crypto';
import { request } from 'node:https';

const fail = (message) => {
  console.error(`github-app-token: ${message}`);
  process.exit(1);
};

const appId = process.env.GITHUB_APP_ID;
let key = process.env.GITHUB_APP_PRIVATE_KEY ?? '';
if (!appId || !key) fail('GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY must be set');
if (!key.includes('BEGIN')) key = Buffer.from(key, 'base64').toString('utf8');
// a key pasted into a single-line variable keeps its line breaks as \n
key = key.replace(/\\n/g, '\n');

const { CIRCLE_PROJECT_USERNAME: owner, CIRCLE_PROJECT_REPONAME: repoName } = process.env;
const repository = process.env.GITHUB_REPOSITORY || (owner && repoName && `${owner}/${repoName}`);
if (!repository) fail('the repository is unknown (CIRCLE_PROJECT_USERNAME/CIRCLE_PROJECT_REPONAME or GITHUB_REPOSITORY)');

const base64url = (value) => Buffer.from(value).toString('base64url');
const now = Math.floor(Date.now() / 1000);
// issued a minute back for clock drift; GitHub accepts at most 10 minutes
const payload = base64url(JSON.stringify({ iat: now - 60, exp: now + 540, iss: appId }));
const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
const signature = createSign('RSA-SHA256').update(`${header}.${payload}`).sign(key, 'base64url');
const jwt = `${header}.${payload}.${signature}`;

// node:https rather than fetch, so this also runs on Node 16
const github = (method, path, body) =>
  new Promise((resolve) => {
    const req = request(
      {
        host: 'api.github.com',
        path,
        method,
        headers: {
          authorization: `Bearer ${jwt}`,
          accept: 'application/vnd.github+json',
          'x-github-api-version': '2022-11-28',
          'user-agent': 'anima-ci',
          ...(body && { 'content-type': 'application/json' }),
        },
        timeout: 30000,
      },
      (response) => {
        let raw = '';
        response.on('data', (chunk) => (raw += chunk));
        response.on('end', () => {
          let body = {};
          try {
            body = JSON.parse(raw);
          } catch {}
          if (response.statusCode < 200 || response.statusCode >= 300)
            fail(`${method} ${path}: ${response.statusCode} ${body.message ?? ''}`);
          resolve(body);
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('timed out')));
    req.on('error', (error) => fail(`${method} ${path}: ${error.message}`));
    req.end(body && JSON.stringify(body));
  });

const installation = await github('GET', `/repos/${repository}/installation`);
if (!installation.id) fail(`no installation id for ${repository}`);
// scoped to this repository, so the token cannot reach the app's other repositories
const { token } = await github('POST', `/app/installations/${installation.id}/access_tokens`, {
  repositories: [repository.split('/')[1]],
});
if (!token) fail('GitHub returned no token');
process.stdout.write(token);
