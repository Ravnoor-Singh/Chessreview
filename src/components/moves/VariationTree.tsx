'use client';

import { useMessages } from '@/i18n/useMessages';

import Icon from '@/components/ui/Icon';
import type { VariationNode } from '@/lib/types';

export interface VariationTreeProps {
  nodes: VariationNode[];
  activeId: string | null;
  onSelect: (node: VariationNode) => void;
  onDelete: (id: string) => void;
  onPromote: (id: string) => void;
}

function VariationNodeView({
  node,
  depth,
  activeId,
  onSelect,
  onDelete,
  onPromote,
}: {
  node: VariationNode;
  depth: number;
  activeId: string | null;
  onSelect: (node: VariationNode) => void;
  onDelete: (id: string) => void;
  onPromote: (id: string) => void;
}) {
  const { t } = useMessages();
  const active = node.id === activeId;
  return (
    <span className="inline" style={{ marginLeft: depth > 0 ? undefined : 0 }}>
      <span
        className={`group inline-flex items-center gap-0.5 rounded px-1 py-0.5 align-baseline ${
          depth > 0 ? 'text-muted' : 'text-ink'
        }`}
        style={depth > 0 ? { fontSize: '0.92em' } : undefined}
      >
        <button
          type="button"
          onClick={() => onSelect(node)}
          aria-current={active ? 'true' : undefined}
          className={`rounded px-1 py-0.5 font-medium transition-colors ${
            active ? 'bg-accent font-bold text-onaccent' : 'hover:bg-hover'
          }`}
          style={depth > 0 ? { marginLeft: depth * 2 } : undefined}
        >
          {node.san}
        </button>
        {/* Always there for the selected move, so touch users can reach them. */}
        <span
          className={`gap-0.5 ${
            active ? 'inline-flex' : 'hidden group-focus-within:inline-flex group-hover:inline-flex'
          }`}
        >
          <button
            type="button"
            onClick={() => onPromote(node.id)}
            className="inline-grid h-7 w-7 place-items-center rounded text-muted hover:bg-hover hover:text-ink"
            aria-label={t('moves.promoteVariation', { san: node.san })}
            title={t('moves.promoteTitle')}
          >
            <Icon name="promote" className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(node.id)}
            className="inline-grid h-7 w-7 place-items-center rounded text-muted hover:bg-hover hover:text-danger"
            aria-label={t('moves.deleteVariation', { san: node.san })}
            title={t('moves.deleteTitle')}
          >
            <Icon name="delete" className="h-4 w-4" />
          </button>
        </span>
      </span>
      {node.children.length > 0 && (
        <span className="inline">
          {' '}
          {depth > 0 && <span className="text-muted">(</span>}
          {node.children.map((child) => (
            <VariationNodeView
              key={child.id}
              node={child}
              depth={depth + 1}
              activeId={activeId}
              onSelect={onSelect}
              onDelete={onDelete}
              onPromote={onPromote}
            />
          ))}
          {depth > 0 && <span className="text-muted">)</span>}
        </span>
      )}
    </span>
  );
}

export default function VariationTree({
  nodes,
  activeId,
  onSelect,
  onDelete,
  onPromote,
}: VariationTreeProps) {
  const { t } = useMessages();
  if (nodes.length === 0) return null;
  return (
    <div className="py-1 text-sm leading-loose" aria-label={t('moves.variationsLabel')}>
      {nodes.map((node, i) => (
        <div
          key={node.id}
          className="border-l-2 border-line pl-3"
          style={{ marginLeft: i === 0 ? 0 : undefined, textIndent: 0 }}
        >
          <VariationNodeView
            node={node}
            depth={0}
            activeId={activeId}
            onSelect={onSelect}
            onDelete={onDelete}
            onPromote={onPromote}
          />
        </div>
      ))}
    </div>
  );
}
