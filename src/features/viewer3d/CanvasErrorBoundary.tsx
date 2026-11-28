import { Component, type ReactNode } from 'react';

// T2 审查建议的最小 additive 补充（Task 7 记录偏差）：多文物/换真模型时，
// 单个模型 404/损坏导致 useGLTF 抛错不再整页白屏；外层按 modelUrl 加 key 以便切换后重试。
export default class CanvasErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) {
      return <p style={{ padding: 16 }}>3D 模型加载失败（模型缺失或损坏，占位模型待 B 替换/终审）。</p>;
    }
    return this.props.children;
  }
}