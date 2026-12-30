import {
  AI_I18N_VIRTUAL_MODULE_ID,
  analyzeModule,
  diagnosticMessage,
  extractMessages,
  type ExtractedMessage,
  type Module,
} from '@ai-i18n/analyzer';

export type HtmlExpressionFailure = 'invalid-args' | 'mixed';

interface StatementLike {
  type: string;
  start: number;
  end: number;
  expression?: {
    type: string;
    start: number;
    end: number;
    callee?: { type: string; name?: string };
  };
}

export function ownInitialValue(
  initialValues: Readonly<Record<string, string | null>> | undefined,
  key: string,
): string | null | undefined {
  return initialValues && Object.hasOwn(initialValues, key)
    ? initialValues[key]
    : undefined;
}

export function htmlWarning(reason: HtmlExpressionFailure): string {
  return reason === 'mixed'
    ? diagnosticMessage(
        'HTML 文本节点或属性中仅支持独立的 t() 调用，不支持与其他文本或表达式混写。',
        'HTML text nodes and attributes only support a standalone t() call without surrounding text or extra expressions.',
      )
    : diagnosticMessage(
        'HTML 中 t() 的参数必须是可静态提取的字符串。',
        'HTML t() arguments must be statically extractable strings.',
      );
}

/** 判断解析结果是否为单个顶层 t(...) 调用语句。 */
function isSingleTCallStatement(
  module: Module,
  prefixLength: number,
  exactLength?: number,
): boolean {
  if (module.diagnostics.length > 0) return false;
  const body = module.ast.body as StatementLike[];
  const statement = body[1];
  if (
    body.length !== 2 ||
    statement?.type !== 'ExpressionStatement' ||
    statement.start !== prefixLength ||
    statement.expression?.type !== 'CallExpression' ||
    statement.expression.callee?.type !== 'Identifier' ||
    statement.expression.callee.name !== 't'
  ) {
    return false;
  }
  if (exactLength === undefined) return true;
  const expectedEnd = prefixLength + exactLength;
  return (
    statement.end === expectedEnd && statement.expression.end === expectedEnd
  );
}

/** 判断合法 JS AST 中是否包含 t(...) 调用（用于识别 `t('A') + 'B'`、多语句等混写）。 */
function containsTCall(module: Module): boolean {
  let found = false;
  module.walk({
    CallExpression(node) {
      if (node.callee.type === 'Identifier' && node.callee.name === 't') {
        found = true;
      }
    },
  });
  return found;
}

/** 利用解析器与 AST 判断失败表达式是否属于“完整 t() 调用后附带混写内容”。 */
function isMixedHtmlExpression(
  module: Module,
  prefix: string,
  expression: string,
  expressionFilename: string,
): boolean {
  if (module.diagnostics.length === 0) {
    return containsTCall(module);
  }
  // 像 `t('Hi') world` 这类混写会在尾随文本处报语法错；截取首个错误前的前缀复检是否为完整 t() 调用。
  const firstOffset = module.diagnostics[0]!.start - prefix.length;
  if (firstOffset <= 0 || firstOffset >= expression.length) return false;
  const leading = expression.slice(0, firstOffset).trimEnd();
  if (!leading.length || leading.length >= expression.length) return false;
  const leadingModule = analyzeModule(
    `${prefix}${leading}`,
    expressionFilename,
  );
  return isSingleTCallStatement(leadingModule, prefix.length);
}

export function extractHtmlExpression(
  expression: string,
  filename: string,
):
  | { message: ExtractedMessage; reason?: undefined }
  | { message: null; reason: HtmlExpressionFailure } {
  const prefix = `import { t } from ${JSON.stringify(AI_I18N_VIRTUAL_MODULE_ID)};\n`;
  const expressionFilename = `${filename}?html-expression`;
  try {
    const module = analyzeModule(`${prefix}${expression}`, expressionFilename);
    if (!isSingleTCallStatement(module, prefix.length, expression.length)) {
      return {
        message: null,
        reason: isMixedHtmlExpression(
          module,
          prefix,
          expression,
          expressionFilename,
        )
          ? 'mixed'
          : 'invalid-args',
      };
    }
    const result = extractMessages(module);
    return !result.pending &&
      !result.warnings.length &&
      result.messages.length === 1
      ? { message: result.messages[0]! }
      : { message: null, reason: 'invalid-args' };
  } catch {
    return { message: null, reason: 'invalid-args' };
  }
}
