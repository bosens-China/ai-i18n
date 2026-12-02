import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const detailsStart =
  /^<details><summary>(?:[\w.-]+: )?\d+\.\d+\.\d+(?:[-+][\w.-]+)*<\/summary>$/u;

export function protectReleaseNotes(body: string): string {
  const lines = body.split('\n');
  const markers = lines.map((line) => line.trimEnd());
  const start = markers.indexOf('---');
  const end = markers.lastIndexOf('---');
  if (start === -1 || start === end) return body;

  for (let index = start + 1; index < end; index++) {
    const marker = markers[index]!;
    if (detailsStart.test(marker)) continue;
    if (
      marker === '</details>' &&
      (index + 1 === end ||
        (markers[index + 1] === '' &&
          (index + 2 === end || detailsStart.test(markers[index + 2] ?? ''))))
    ) {
      continue;
    }
    // Release Please 会解析两次，保留一层转义给最终的 Markdown 渲染。
    lines[index] = lines[index]!.replace(
      /(?:<|&(?:amp;)?(?:lt|#0*60|#x0*3c);)(?=[a-z/!?])/giu,
      '&amp;amp;lt;',
    );
  }
  return lines.join('\n');
}

interface PendingReleasePr {
  number: number;
  body: string;
}

function main() {
  const repository = process.env.GITHUB_REPOSITORY;
  const branch = process.env.RELEASE_TARGET_BRANCH;
  if (!repository || !branch) {
    throw new Error(
      '缺少 GitHub 仓库或发布分支。 / Missing the GitHub repository or release branch.',
    );
  }
  const pullRequests = JSON.parse(
    execFileSync(
      'gh',
      [
        'pr',
        'list',
        '--repo',
        repository,
        '--base',
        branch,
        '--state',
        'merged',
        '--label',
        'autorelease: pending',
        '--limit',
        '200',
        '--json',
        'number,body',
      ],
      { encoding: 'utf8' },
    ),
  ) as PendingReleasePr[];

  for (const { number, body } of pullRequests) {
    const protectedBody = protectReleaseNotes(body);
    if (protectedBody === body) continue;
    execFileSync(
      'gh',
      [
        'api',
        '--method',
        'PATCH',
        `repos/${repository}/pulls/${number}`,
        '--input',
        '-',
      ],
      {
        input: JSON.stringify({ body: protectedBody }),
        stdio: ['pipe', 'ignore', 'inherit'],
      },
    );
    console.log(
      `已保护发布 PR #${number} 的说明 / Protected release notes for PR #${number}.`,
    );
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
