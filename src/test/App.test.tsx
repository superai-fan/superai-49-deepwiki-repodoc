import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import App from '../App';
import { analyzeCodebase } from '../engine/analyzer';
import { SAMPLE_PROJECT_FILES, SAMPLE_PROJECT_NAME } from '../data/sampleProject';
import { answerRepoQuestion } from '../engine/qaEngine';

describe('SuperAI 代码解构师静态分析引擎', () => {
  it('能够跨语言解析 TS/Python/Go 依赖边、符号与复杂度', () => {
    const report = analyzeCodebase(SAMPLE_PROJECT_FILES, SAMPLE_PROJECT_NAME);

    expect(report.summary.fileCount).toBe(SAMPLE_PROJECT_FILES.length);
    expect(report.summary.edgeCount).toBeGreaterThanOrEqual(7);
    expect(report.summary.symbolCount).toBeGreaterThanOrEqual(12);

    const edgeSet = new Set(report.edges.map((e) => `${e.source}->${e.target}`));
    expect(edgeSet.has('web/src/main.tsx->web/src/pages/OrderWorkbench.tsx')).toBe(true);
    expect(edgeSet.has('backend/main.py->backend/services/order_engine.py')).toBe(true);
    expect(edgeSet.has('backend/services/order_engine.py->backend/utils/ledger.py')).toBe(true);
    expect(edgeSet.has('gateway/main.go->gateway/router/dispatcher.go')).toBe(true);

    expect(report.wikiMarkdown).toContain('## 1. 系统架构总览');
    expect(report.wikiMarkdown).toContain('## 2. 核心模块手册');
    expect(report.wikiMarkdown).toContain('## 3. 关键数据流与调用链');
    expect(report.wikiMarkdown).toContain('## 4. 新人入职 30 分钟上手指南');
    expect(report.mermaidDiagram).toContain('flowchart LR');
  });

  it('离线代码问答能精准定位符号与入口文件', () => {
    const report = analyzeCodebase(SAMPLE_PROJECT_FILES, SAMPLE_PROJECT_NAME);
    const qa1 = answerRepoQuestion(report, 'evaluate_risk_score 在哪个文件定义？');
    expect(qa1.citations.some((c) => c.file === 'backend/services/risk_guard.py')).toBe(true);

    const qa2 = answerRepoQuestion(report, '系统入口文件在哪里？');
    expect(qa2.citations.length).toBeGreaterThan(0);
    expect(qa2.answer).toContain('入口');
  });
});

describe('SuperAI 代码解构师界面交互与合规校验', () => {
  it('初始呈现优雅空态，不预塞假数据，点击一键载入示例后展示完整工作台', () => {
    render(<App />);

    expect(screen.getByText('将任意代码仓库一键转化为全景架构手册与调用拓扑图')).toBeInTheDocument();
    expect(screen.getByTestId('repo-dropzone')).toBeInTheDocument();
    expect(screen.queryByTestId('dependency-graph-svg')).not.toBeInTheDocument();

    const loadButtons = screen.getAllByRole('button', { name: /载入示例项目源码/ });
    fireEvent.click(loadButtons[0]);

    expect(screen.getByText(/云翼智能订单协同平台 — 系统架构总览/)).toBeInTheDocument();

    // 切换到调用拓扑图并验证 SVG 渲染
    fireEvent.click(screen.getByRole('button', { name: '调用拓扑图' }));
    expect(screen.getByTestId('dependency-graph-svg')).toBeInTheDocument();
    const orderNode = screen.getByTestId('graph-node-backend/services/order_engine.py');
    fireEvent.click(orderNode);
    expect(screen.getByText('上游调用方（1）')).toBeInTheDocument();

    // 切换到代码问答并提问
    fireEvent.click(screen.getByRole('button', { name: '代码问答' }));
    fireEvent.click(screen.getByRole('button', { name: '系统入口文件在哪里？' }));
    expect(screen.getByText(/本项目共识别出/)).toBeInTheDocument();
  });

  it('设置弹窗所有凭据默认为空、密钥使用密码掩码且支持 Esc 关闭', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '打开工作台设置' }));
    expect(screen.getByRole('dialog', { name: '工作台设置' })).toBeInTheDocument();

    const localInput = screen.getByLabelText('本地分析服务地址（可选）') as HTMLInputElement;
    const modelUrlInput = screen.getByLabelText('智能增强接口地址（可选）') as HTMLInputElement;
    const apiKeyInput = screen.getByLabelText('访问密钥') as HTMLInputElement;
    const modelNameInput = screen.getByLabelText('模型名称') as HTMLInputElement;

    expect(localInput.value).toBe('');
    expect(modelUrlInput.value).toBe('');
    expect(apiKeyInput.value).toBe('');
    expect(modelNameInput.value).toBe('');
    expect(apiKeyInput.type).toBe('password');
    expect(localInput.placeholder).toBe('http://127.0.0.1:11434/v1');
    expect(modelUrlInput.placeholder).toBe('https://api.example.com/v1');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: '工作台设置' })).not.toBeInTheDocument();
  });
});
