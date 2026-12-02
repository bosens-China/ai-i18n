#!/usr/bin/env node
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import { runCli } from './cli.js';

const args = process.argv.slice(2);
const json = args.includes('--json');
// 用户配置与 adapter 的日志走 stderr，便于 stdout 作为单个 JSON 文档消费。
if (json)
  console.log =
    console.info =
    console.debug =
      (...values: unknown[]) => console.error(...values);
try {
  const result = await runCli(args);
  process.stdout.write(
    `${JSON.stringify(result, null, json ? undefined : 2)}\n`,
  );
  if (!result.ok) process.exitCode = 1;
} catch (cause) {
  const detail = cause instanceof Error ? cause.message : String(cause);
  const error = diagnosticMessage(
    `[ai-i18n] 命令失败：${detail}`,
    `[ai-i18n] Command failed: ${detail}`,
  );
  if (json)
    process.stdout.write(
      `${JSON.stringify({ ok: false, command: args[0] ?? null, error })}\n`,
    );
  else console.error(error);
  process.exitCode = 1;
}
