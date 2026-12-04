'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Segmented } from '@/components/nativo/controls';
import type { PedigreeNode } from '@/types';

interface Props {
  node: PedigreeNode;
  depth?: 2 | 3;
  onDepthChange?: (d: 2 | 3) => void;
}

const nodoCls = 'block min-w-[120px] max-w-[180px] rounded-[12px] bg-fill px-3 py-2';

function NodeCard({ node }: { node: PedigreeNode }) {
  const card = (
    <span className={nodoCls}>
      <span className={`block truncate text-[15px] leading-5 text-label ${node.in_system ? 'font-semibold' : ''}`}>{node.name}</span>
      {node.registration_number && (
        <span className="block truncate text-[12px] leading-4 text-label-2">#{node.registration_number}</span>
      )}
    </span>
  );

  if (node.in_system && node.id) {
    return <Link href={`/caballos/${node.id}`} className="transition-opacity hover:opacity-80">{card}</Link>;
  }
  return card;
}

function SinDato({ label }: { label: string }) {
  return (
    <span className="block min-w-[120px] rounded-[12px] border border-separator px-3 py-2 text-[15px] leading-5 text-label-3">
      {label}
    </span>
  );
}

// Computadora: árbol horizontal (izquierda → derecha)
function HorizontalTree({ node, depth, currentDepth = 0 }: {
  node: PedigreeNode; depth: number; currentDepth?: number;
}) {
  const hasChildren = (node.sire || node.dam) && currentDepth < depth - 1;

  return (
    <div className="flex items-center">
      <NodeCard node={node} />
      {hasChildren && (
        <div className="flex items-center">
          <div className="h-px w-6 bg-separator" />
          <div className="flex flex-col gap-3">
            {[node.sire, node.dam].map((ancestor, i) => (
              <div key={i} className="flex items-center">
                <div className="h-px w-4 bg-separator" />
                {ancestor
                  ? <HorizontalTree node={ancestor} depth={depth} currentDepth={currentDepth + 1} />
                  : <SinDato label={i === 0 ? 'Padre sin cargar' : 'Madre sin cargar'} />}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Celular: lista con sangría
function VerticalTree({ node, level = 0 }: { node: PedigreeNode; level?: number }) {
  return (
    <div className="space-y-2">
      <div style={{ paddingLeft: `${level * 20}px` }}>
        <NodeCard node={node} />
      </div>
      {node.sire && <VerticalTree node={node.sire} level={level + 1} />}
      {node.dam && <VerticalTree node={node.dam} level={level + 1} />}
    </div>
  );
}

export default function PedigreeTree({ node, depth = 2, onDepthChange }: Props) {
  const [selectedDepth, setSelectedDepth] = useState<2 | 3>(depth);

  const handleDepthChange = (d: 2 | 3) => {
    setSelectedDepth(d);
    onDepthChange?.(d);
  };

  return (
    <div className="space-y-4">
      <Segmented<'2' | '3'>
        ariaLabel="Generaciones"
        value={String(selectedDepth) as '2' | '3'}
        onChange={(v) => handleDepthChange(v === '3' ? 3 : 2)}
        className="hidden w-[200px] md:flex"
        options={[{ value: '2', label: '2 gen.' }, { value: '3', label: '3 gen.' }]}
      />

      <div className="no-scrollbar hidden overflow-x-auto md:block">
        <HorizontalTree node={node} depth={selectedDepth} />
      </div>

      <div className="md:hidden">
        <VerticalTree node={node} />
      </div>
    </div>
  );
}
