import simpleGit from "simple-git";

export async function getBranchName(): Promise<string> {
  const git = simpleGit();
  const revParseResponse = await git.revparse(["--abbrev-ref", "HEAD"]);
  return revParseResponse;
}

export async function getCurrentCommitHash(): Promise<string> {
  const git = simpleGit();
  const revParseResponse = await git.revparse("HEAD");
  return revParseResponse;
}

export async function getBaseCommitHash(): Promise<string> {
  const git = simpleGit({ trimmed: true });

  const defaultBranch = await getDefaultBranch();
  const currentCommit = await getCurrentCommitHash();

  const baseCommitHash = await git.raw([
    "merge-base",
    defaultBranch,
    currentCommit,
  ]);
  return baseCommitHash;
}

export async function getDefaultBranch(): Promise<string> {
  // TODO: Might need to make it more generic in the future
  return "main";
}

// Main commits, starting at the merge base, that may hold the reference snapshot. Main only gets
// a snapshot when a commit triggers the tests, which can be dozens of commits apart. The default
// backtracking is 100; this list leaves room for --max-backtracking up to 500.
const MAX_BASE_COMMITS = 501;

export async function getLatestBaseCommitHashes(): Promise<string[]> {
  const git = simpleGit({ trimmed: true });
  const baseCommit = await getBaseCommitHash();

  const rawBaseCommits = await git.raw([
    "--no-pager",
    "log",
    "--first-parent",
    "--format=%H",
    "-n",
    String(MAX_BASE_COMMITS),
    baseCommit,
  ]);

  return rawBaseCommits
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}
