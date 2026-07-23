import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Panel,
  Position,
  ReactFlow,
  applyNodeChanges,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import './static-doc-flow-viewer.css';

const STORAGE_PREFIX = 'partner-admin-doc-flow:';

function readSavedPositions(flowId) {
  try {
    return JSON.parse(localStorage.getItem(`${STORAGE_PREFIX}${flowId}`) || '{}');
  } catch {
    return {};
  }
}

function writeSavedPositions(flowId, nodes) {
  try {
    const positions = Object.fromEntries(nodes.map((node) => [node.id, node.position]));
    localStorage.setItem(`${STORAGE_PREFIX}${flowId}`, JSON.stringify(positions));
  } catch {
    // The diagram remains interactive when storage is unavailable.
  }
}

function clearSavedPositions(flowId) {
  try {
    localStorage.removeItem(`${STORAGE_PREFIX}${flowId}`);
  } catch {
    // The in-memory reset still works when storage is unavailable.
  }
}

function withSavedPositions(flowId, nodes) {
  const saved = readSavedPositions(flowId);
  return nodes.map((node) => ({
    ...node,
    position: saved[node.id] || node.position,
  }));
}

const DocumentNode = memo(function DocumentNode({ data, selected }) {
  const tone = data.tone || 'default';
  const isUml = data.variant === 'uml';

  return (
    <div className={`doc-flow-node doc-flow-node--${tone}${isUml ? ' doc-flow-node--uml' : ''}${selected ? ' is-selected' : ''}`}>
      <Handle id="left" type="target" position={Position.Left} isConnectable={false} />
      <Handle id="top" type="target" position={Position.Top} isConnectable={false} />
      {isUml ? (
        <>
          <div className="doc-flow-uml__header">
            {data.stereotype ? <div className="doc-flow-uml__stereotype">«{data.stereotype}»</div> : null}
            <div className="doc-flow-uml__title">{data.title || data.label}</div>
          </div>
          <div className="doc-flow-uml__fields">
            {(data.fields || []).map((field) => <div key={field}>{field}</div>)}
          </div>
          {data.note ? <div className="doc-flow-uml__note">{data.note}</div> : null}
        </>
      ) : (
        <>
          {data.eyebrow ? <div className="doc-flow-node__eyebrow">{data.eyebrow}</div> : null}
          <div className="doc-flow-node__title">{data.title || data.label}</div>
          {data.description ? <div className="doc-flow-node__description">{data.description}</div> : null}
          {data.meta ? <div className="doc-flow-node__meta">{data.meta}</div> : null}
        </>
      )}
      <Handle id="right" type="source" position={Position.Right} isConnectable={false} />
      <Handle id="bottom" type="source" position={Position.Bottom} isConnectable={false} />
    </div>
  );
});

const nodeTypes = { document: DocumentNode };

function FlowViewer({ flowId, graph }) {
  const initialNodes = useMemo(
    () => graph.nodes.map((node) => ({ type: 'document', ...node })),
    [graph.nodes],
  );
  const edges = useMemo(
    () => graph.edges.map((edge) => ({
      ...edge,
      markerEnd: edge.markerEnd || { type: MarkerType.ArrowClosed, color: '#776b8d' },
    })),
    [graph.edges],
  );
  const [nodes, setNodes] = useState(() => withSavedPositions(flowId, initialNodes));
  const flowInstance = useRef(null);

  const onNodesChange = useCallback((changes) => {
    setNodes((currentNodes) => applyNodeChanges(changes, currentNodes));
  }, []);

  const onNodeDragStop = useCallback((_, movedNode) => {
    setNodes((currentNodes) => {
      const nextNodes = currentNodes.map((node) => (
        node.id === movedNode.id ? { ...node, position: movedNode.position } : node
      ));
      writeSavedPositions(flowId, nextNodes);
      return nextNodes;
    });
  }, [flowId]);

  const fitDiagram = useCallback(() => {
    flowInstance.current?.fitView({ padding: graph.fitViewPadding ?? 0.18, duration: 350 });
  }, [graph.fitViewPadding]);

  const resetDiagram = useCallback(() => {
    clearSavedPositions(flowId);
    setNodes(initialNodes.map((node) => ({ ...node, position: { ...node.position } })));
    requestAnimationFrame(() => {
      flowInstance.current?.fitView({ padding: graph.fitViewPadding ?? 0.18, duration: 350 });
    });
  }, [flowId, graph.fitViewPadding, initialNodes]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
      onNodeDragStop={onNodeDragStop}
      onInit={(instance) => { flowInstance.current = instance; }}
      fitView
      fitViewOptions={{ padding: graph.fitViewPadding ?? 0.18 }}
      minZoom={0.25}
      maxZoom={1.8}
      nodesDraggable
      nodesConnectable={false}
      edgesReconnectable={false}
      elementsSelectable
      elevateEdgesOnSelect
      deleteKeyCode={null}
      panOnDrag
      zoomOnPinch
      zoomOnScroll
      zoomOnDoubleClick={false}
      preventScrolling
      className="static-doc-react-flow"
    >
      <Background variant={BackgroundVariant.Dots} gap={18} size={1.25} color="#c9c2db" />
      <MiniMap
        pannable
        zoomable
        nodeColor={(node) => node.data?.minimapColor || '#6d5aa8'}
        maskColor="rgba(247, 245, 251, 0.78)"
      />
      <Controls showInteractive={false} />
      <Panel position="top-right" className="doc-flow-actions">
        <button type="button" onClick={fitDiagram}>Fit</button>
        <button type="button" onClick={resetDiagram}>Reset layout</button>
      </Panel>
    </ReactFlow>
  );
}

function mountFlow(container) {
  const flowId = container.dataset.flowId;
  const sourceId = container.dataset.flowSource;
  const source = sourceId ? document.getElementById(sourceId) : null;

  if (!flowId || !source) {
    container.classList.add('static-doc-flow--error');
    container.textContent = 'Interactive diagram data is unavailable.';
    return;
  }

  try {
    const graph = JSON.parse(source.textContent);
    container.style.height = container.dataset.flowHeight || '520px';
    createRoot(container).render(<FlowViewer flowId={flowId} graph={graph} />);
  } catch (error) {
    container.classList.add('static-doc-flow--error');
    container.textContent = 'The interactive diagram could not be loaded.';
    console.error(`Could not mount documentation flow ${flowId}`, error);
  }
}

function mountAllFlows() {
  document.querySelectorAll('[data-static-doc-flow]').forEach(mountFlow);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountAllFlows, { once: true });
} else {
  mountAllFlows();
}
