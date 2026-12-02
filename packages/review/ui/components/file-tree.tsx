import {
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
} from 'lucide-react';
import type { ReviewMessages } from '../lib/i18n.js';
import type { TreeNode } from '../lib/tree.js';
import { cn } from '../lib/utils.js';
import { Badge } from './ui/badge.js';

export interface FileTreeProps {
  nodes: readonly TreeNode[];
  collapsedDirs: ReadonlySet<string>;
  selectedFile: string | null;
  messages: ReviewMessages;
  onToggleDir: (path: string) => void;
  onSelectFile: (file: string) => void;
}

function TreeNodes({
  nodes,
  depth,
  ...props
}: FileTreeProps & { depth: number }) {
  return (
    <>
      {nodes.map((node) => {
        const indent = { paddingLeft: `${depth * 12 + 6}px` };
        if (node.type === 'dir') {
          const collapsed = props.collapsedDirs.has(node.path);
          return (
            <div key={node.path}>
              <button
                type="button"
                style={indent}
                onClick={() => props.onToggleDir(node.path)}
                aria-expanded={!collapsed}
                className="flex w-full items-center gap-1.5 rounded-md py-1 pr-2 text-left text-xs text-foreground/90 transition-colors hover:bg-sidebar-accent"
              >
                {collapsed ? (
                  <ChevronRight className="size-3.5 flex-none opacity-60" />
                ) : (
                  <ChevronDown className="size-3.5 flex-none opacity-60" />
                )}
                {collapsed ? (
                  <Folder className="size-3.5 flex-none text-muted-foreground" />
                ) : (
                  <FolderOpen className="size-3.5 flex-none text-muted-foreground" />
                )}
                <span className="truncate">{node.name}</span>
                <span className="flex-1" />
                {node.missingCount > 0 ? (
                  <Badge
                    variant="missing"
                    title={props.messages.missingCount(node.missingCount)}
                  >
                    {node.missingCount}
                  </Badge>
                ) : null}
              </button>
              {collapsed ? null : (
                <TreeNodes {...props} nodes={node.children} depth={depth + 1} />
              )}
            </div>
          );
        }

        const active = props.selectedFile === node.path;
        return (
          <button
            key={node.path}
            type="button"
            style={indent}
            title={node.path}
            onClick={() => props.onSelectFile(node.path)}
            aria-current={active ? 'true' : undefined}
            className={cn(
              'flex w-full items-center gap-1.5 rounded-md py-1 pr-2 text-left text-xs transition-colors hover:bg-sidebar-accent',
              active
                ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                : 'text-foreground/90',
            )}
          >
            <span className="size-3.5 flex-none" />
            <FileText className="size-3.5 flex-none text-muted-foreground" />
            <span className="truncate">{node.name}</span>
            <span className="flex-1" />
            {node.missingCount > 0 ? (
              <Badge
                variant="missing"
                title={props.messages.missingCount(node.missingCount)}
              >
                {node.missingCount}
              </Badge>
            ) : (
              <span className="font-mono text-[11px] text-muted-foreground/70">
                {node.totalCount}
              </span>
            )}
          </button>
        );
      })}
    </>
  );
}

/** 左侧「全部文案」入口与按源码路径构建的目录树。 */
export function FileTree(props: FileTreeProps) {
  const { messages, selectedFile } = props;
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => props.onSelectFile('')}
        aria-current={selectedFile === null ? 'true' : undefined}
        className={cn(
          'flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-medium transition-colors hover:bg-sidebar-accent',
          selectedFile === null
            ? 'bg-sidebar-accent text-sidebar-accent-foreground'
            : 'text-foreground/90',
        )}
      >
        <FileText className="size-3.5 flex-none opacity-0" />
        <span className="truncate">{messages.allEntries}</span>
      </button>
      <p className="px-2 pt-2 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {messages.filesHeading}
      </p>
      <TreeNodes {...props} depth={0} />
    </div>
  );
}
