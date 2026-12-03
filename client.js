/* eslint-disable */
/**
 * dsh-prompt-optimizer-button — browser half (v0.7).
 *
 * Two independent features share one bundle so the profile only mounts one
 * plugin:
 *
 * 1. Prompt optimizer  — sparkle button between the model selector and send.
 * 2. Message rollback  — ↺ next to the copy icon of your own message.
 *
 * Each half is wrapped in its own IIFE; the module only re-exports the union of
 * their services, applies both halves, and merges their test hooks.
 */
window.__ModuleLoader__.load({
  id: 'dsh-prompt-optimizer-button',
  factory(require) {
    // ── half 1: prompt optimizer ───────────────────────────────────────────
    const promptHalf = (function () {

    const React = require('react');
    const ReactDOM = require('react-dom');
    const h = React.createElement;

    const NS = 'dsh-prompt-optimizer-button';
    const REWRITE_ROUTE = 'prompt-optimizer/rewrite';
    /**
     * The rewrite is an internal, cheap call: a fast route that is always available
     * beats whatever the composer happens to have selected (a token-plan provider
     * can be slow, and a `Max` thinking level burns the whole output cap before it
     * writes anything). The composer route is only a fallback for accounts where
     * this default route does not exist.
     */
    const DEFAULT_REWRITE_ROUTE = {
      provider: 'deepseek-account',
      model: 'deepseek-flash',
      reasoningEffort: 'low',
    };
    const SCENARIOS = ['auto', 'repo', 'paper', 'agent', 'daily', 'english'];
    const PANEL_WIDTH = 324;
    const PANEL_MARGIN = 12;
    const CUSTOM_SCENARIOS_KEY = 'dsh-prompt-optimizer-button:custom-scenarios';
    const SCENARIO_CONFIG_KEY = 'dsh-prompt-optimizer-button:scenario-config';
    const UNDO_STORAGE_PREFIX = 'dsh-prompt-optimizer-button:undo:';
    const EDITABLE_PRESETS = ['repo', 'paper', 'agent', 'daily', 'english'];
    const MAX_CUSTOM_SCENARIOS = 8;
    const MAX_CUSTOM_NAME = 24;
    const MAX_CUSTOM_INSTRUCTION = 600;

    // ── dictionaries ───────────────────────────────────────────────────────
    const zh = {
      'button.label': '优化提示词',
      'button.empty': '先写点内容，再点这里优化',
      'button.busy': '正在优化…',
      'button.stop': '停止润色',
      'button.failed': '优化失败，点这里重试',
      'badge.auto': '自动',
      'panel.title': '提示词优化',
      'panel.close': '关闭',
      'panel.scenario': '场景',
      'panel.hint': '点图标改写草稿，结果直接写回输入框，不会自动发送。',
      'panel.model': '润色模型：',
      'panel.diagnosis': '诊断',
      'panel.taskType': '任务类型',
      'panel.decision': '支撑决策',
      'panel.checks': '三自检',
      'panel.noDiagnosis': '这次没有返回结构化诊断（模型未按 JSON 返回）。',
      'panel.error': '失败原因',
      'panel.retry': '重新润色',
      'panel.empty': '输入框是空的，先写一句需求。',
      'panel.partial': '只替换了选中的片段',
      'panel.files': '附加的文件不参与润色：只改写文字，文件引用原样保留。',
      'panel.truncated': '输出被截断，已保留可用部分。可点「重新润色」再试，或把输入框的思考等级调低。',
      'scenario.auto': '自动',
      'scenario.repo': '评估',
      'scenario.paper': '论文',
      'scenario.agent': '派活',
      'scenario.daily': '日常',
      'scenario.english': '英文',
      'scenario.add': '新增场景',
      'panel.create': '新建场景',
      'panel.edit': '编辑场景',
      'panel.customHint': '自定义场景保存在本机浏览器，只影响你自己的这一份界面。',
      'field.name': '名称',
      'field.instruction': '说明 / 提示词',
      'placeholder.name': '例如：代码审查',
      'placeholder.instruction': '这个场景要求怎样改写？例如：只补动作、输入、输出、禁止项与验收命令。',
      'form.save': '保存并使用',
      'form.update': '保存修改',
      'form.edit': '编辑',
      'form.delete': '删除',
      'form.cancel': '取消',
      'form.restore': '恢复默认',
      'form.presetHint': '内置规则仍然生效，这里的说明会叠加在它们之后；名称可改。',
      'placeholder.presetInstruction': '留空则只用内置规则；例如：额外要求给出英文期刊的表述习惯。',
      'panel.restoreHidden': '恢复隐藏的预设场景',
      'form.error.name': '请填写场景名称',
      'form.error.instruction': '请填写说明或提示词',
      'form.error.duplicate': '已有同名场景',
      'tip.scenarioPrefix': '场景：',
      'tip.badgeHint': '点击查看诊断',
      'undo.label': '撤销润色',
      'undo.hint': '把草稿恢复到这次润色之前',
    };
    const en = {
      'button.label': 'Optimize prompt',
      'button.empty': 'Write something first, then optimize',
      'button.busy': 'Optimizing…',
      'button.stop': 'Stop rewriting',
      'button.failed': 'Optimization failed — click to retry',
      'badge.auto': 'Auto',
      'panel.title': 'Prompt optimizer',
      'panel.close': 'Close',
      'panel.scenario': 'Scenario',
      'panel.hint': 'Click the icon to rewrite the draft; the result replaces it and is never sent.',
      'panel.model': 'Rewriter:',
      'panel.diagnosis': 'Diagnosis',
      'panel.taskType': 'Task',
      'panel.decision': 'Decision',
      'panel.checks': 'Self-checks',
      'panel.noDiagnosis': 'No structured diagnosis came back (the model did not answer with JSON).',
      'panel.error': 'Reason',
      'panel.retry': 'Rewrite again',
      'panel.empty': 'The composer is empty — write a requirement first.',
      'panel.partial': 'Only the selected text was replaced.',
      'panel.files': 'Attached files are not rewritten: only your text changes, the file references stay.',
      'panel.truncated': 'The answer was cut off; the usable part was kept. Retry, or lower the thinking level in the composer.',
      'scenario.auto': 'Auto',
      'scenario.repo': 'Evaluate',
      'scenario.paper': 'Paper',
      'scenario.agent': 'Agent task',
      'scenario.daily': 'Daily',
      'scenario.english': 'English',
      'scenario.add': 'Add scenario',
      'panel.create': 'New scenario',
      'panel.edit': 'Edit scenario',
      'panel.customHint': 'Custom scenarios are stored in this browser and only affect your own UI.',
      'field.name': 'Name',
      'field.instruction': 'Instruction',
      'placeholder.name': 'e.g. Code review',
      'placeholder.instruction': 'How should this scenario rewrite? e.g. Only add action, inputs, outputs, prohibitions and acceptance commands.',
      'form.save': 'Save & use',
      'form.update': 'Save changes',
      'form.edit': 'Edit',
      'form.delete': 'Delete',
      'form.cancel': 'Cancel',
      'form.restore': 'Reset to default',
      'form.presetHint': 'The built-in rules still apply; this instruction is appended after them. The name can be renamed.',
      'placeholder.presetInstruction': 'Leave empty to use only the built-in rules; e.g. also require journal-style English wording.',
      'panel.restoreHidden': 'Restore hidden presets',
      'form.error.name': 'Enter a scenario name',
      'form.error.instruction': 'Enter the instruction for this scenario',
      'form.error.duplicate': 'A scenario with this name already exists',
      'tip.scenarioPrefix': 'Scenario: ',
      'tip.badgeHint': 'click for diagnosis',
      'undo.label': 'Undo rewrite',
      'undo.hint': 'Restore the draft from before this rewrite',
    };

    function fallbackT(key) {
      return zh[key] ?? key;
    }

    // ── styles ─────────────────────────────────────────────────────────────
    const CSS = `
      .dsh-prompt-opt-anchor {
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: 2px;
        flex: none;
      }
      .dsh-prompt-opt-btn {
        display: inline-grid;
        place-items: center;
        width: 28px;
        height: 28px;
        margin: 0;
        padding: 0;
        border: 0;
        border-radius: 8px;
        background: transparent;
        color: inherit;
        opacity: 0.72;
        cursor: pointer;
        flex: none;
        transition: opacity 0.15s ease, background-color 0.15s ease, color 0.15s ease;
      }
      .dsh-prompt-opt-btn:hover:not([aria-disabled="true"]) {
        opacity: 1;
        background: rgba(128, 128, 128, 0.16);
      }
      .dsh-prompt-opt-btn:active:not([aria-disabled="true"]) {
        background: rgba(128, 128, 128, 0.26);
      }
      .dsh-prompt-opt-btn[aria-disabled="true"] {
        opacity: 0.32;
        cursor: default;
      }
      .dsh-prompt-opt-btn[aria-disabled="true"]:hover {
        background: transparent;
      }
      .dsh-prompt-opt-btn[data-busy="true"] {
        opacity: 1;
        cursor: progress;
      }
      .dsh-prompt-opt-btn[data-busy="true"] .dsh-prompt-opt-sparkle {
        animation: dsh-prompt-opt-pulse 1s ease-in-out infinite;
      }
      .dsh-prompt-opt-btn[data-failed="true"] {
        color: #e5484d;
        opacity: 1;
      }
      .dsh-prompt-opt-btn:focus-visible,
      .dsh-prompt-opt-badge:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: 1px;
      }
      .dsh-prompt-opt-undo {
        display: inline-grid;
        place-items: center;
        width: 24px;
        height: 24px;
        margin: 0;
        padding: 0;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: inherit;
        opacity: 0.55;
        cursor: pointer;
        flex: none;
        animation: dsh-prompt-opt-fade-in 0.18s ease-out;
        transition: opacity 0.15s ease, background-color 0.15s ease;
      }
      .dsh-prompt-opt-undo:hover:not([data-disabled="true"]) {
        opacity: 0.95;
        background: rgba(128, 128, 128, 0.16);
      }
      .dsh-prompt-opt-undo[data-disabled="true"] {
        opacity: 0.25;
        cursor: default;
      }
      .dsh-prompt-opt-undo:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: 1px;
      }
      @keyframes dsh-prompt-opt-fade-in {
        from {
          opacity: 0;
        }
        to {
          opacity: 0.55;
        }
      }
      .dsh-prompt-opt-badge {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        max-width: 72px;
        padding: 2px 6px;
        border: 1px solid rgba(128, 128, 128, 0.28);
        border-radius: 999px;
        background: transparent;
        color: inherit;
        font: inherit;
        font-size: 11px;
        line-height: 15px;
        letter-spacing: 0.01em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        opacity: 0.72;
        cursor: pointer;
        transition: opacity 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
      }
      .dsh-prompt-opt-badge:hover {
        opacity: 1;
        background: rgba(128, 128, 128, 0.12);
        border-color: rgba(128, 128, 128, 0.42);
      }
      .dsh-prompt-opt-badge[data-open="true"] {
        opacity: 1;
        border-color: rgba(107, 124, 255, 0.7);
        background: rgba(107, 124, 255, 0.14);
      }
      .dsh-prompt-opt-badge-dot {
        width: 5px;
        height: 5px;
        border-radius: 50%;
        flex: none;
        background: currentColor;
        opacity: 0.7;
      }
      .dsh-prompt-opt-badge[data-pinned="true"] .dsh-prompt-opt-badge-dot {
        background: #6b7cff;
        opacity: 1;
      }
      .dsh-prompt-opt-panel {
        position: fixed;
        z-index: 2147482900;
        box-sizing: border-box;
        width: 324px;
        max-width: calc(100vw - 24px);
        padding: 12px 12px 11px;
        border: 1px solid rgba(255, 255, 255, 0.09);
        border-radius: 14px;
        background: rgba(24, 24, 27, 0.96);
        background: color-mix(in srgb, #18181b 96%, transparent);
        -webkit-backdrop-filter: blur(18px) saturate(160%);
        backdrop-filter: blur(18px) saturate(160%);
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.38), 0 2px 8px rgba(0, 0, 0, 0.22);
        color: #f4f4f5;
        font-family: inherit;
        font-size: 12px;
        line-height: 1.5;
        text-align: left;
        animation: dsh-prompt-opt-pop 0.14s ease-out;
      }
      .dsh-prompt-opt-panel-head {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 8px;
      }
      .dsh-prompt-opt-panel-title {
        font-size: 12.5px;
        font-weight: 600;
        letter-spacing: 0.01em;
      }
      .dsh-prompt-opt-panel-sub {
        margin-left: auto;
        font-size: 10.5px;
        color: rgba(244, 244, 245, 0.5);
        white-space: nowrap;
      }
      .dsh-prompt-opt-close {
        display: inline-grid;
        place-items: center;
        width: 20px;
        height: 20px;
        margin-left: 2px;
        padding: 0;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: rgba(244, 244, 245, 0.6);
        font: inherit;
        font-size: 14px;
        line-height: 1;
        cursor: pointer;
      }
      .dsh-prompt-opt-close:hover {
        background: rgba(255, 255, 255, 0.1);
        color: #fff;
      }
      .dsh-prompt-opt-hint {
        margin: 0 0 10px;
        color: rgba(244, 244, 245, 0.62);
        font-size: 11.5px;
      }
      .dsh-prompt-opt-model {
        margin: -4px 0 10px;
        color: rgba(244, 244, 245, 0.42);
        font-size: 10.5px;
        font-variant-numeric: tabular-nums;
      }
      .dsh-prompt-opt-section-label {
        margin: 10px 0 5px;
        color: rgba(244, 244, 245, 0.5);
        font-size: 10px;
        font-weight: 500;
        letter-spacing: 0.06em;
        text-transform: uppercase;
      }
      .dsh-prompt-opt-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .dsh-prompt-opt-chip {
        padding: 3px 9px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 999px;
        background: transparent;
        color: rgba(244, 244, 245, 0.82);
        font: inherit;
        font-size: 11.5px;
        line-height: 17px;
        cursor: pointer;
        transition: background-color 0.13s ease, border-color 0.13s ease, color 0.13s ease;
      }
      .dsh-prompt-opt-chip:hover {
        background: rgba(255, 255, 255, 0.08);
        border-color: rgba(255, 255, 255, 0.3);
      }
      .dsh-prompt-opt-chip[data-active="true"] {
        background: rgba(107, 124, 255, 0.26);
        border-color: rgba(124, 140, 255, 0.85);
        color: #e6e9ff;
      }
      .dsh-prompt-opt-chip-add {
        padding: 3px 8px;
        font-size: 13px;
        font-weight: 600;
        line-height: 15px;
      }
      .dsh-prompt-opt-chip-group {
        display: inline-flex;
        align-items: center;
        gap: 0;
        padding: 0;
        overflow: hidden;
      }
      .dsh-prompt-opt-chip-label {
        padding: 3px 4px 3px 9px;
        border: 0;
        background: transparent;
        color: inherit;
        font: inherit;
        font-size: 11.5px;
        line-height: 17px;
        cursor: pointer;
        white-space: nowrap;
      }
      .dsh-prompt-opt-chip-mini {
        padding: 2px 4px;
        border: 0;
        background: transparent;
        color: rgba(244, 244, 245, 0.5);
        font: inherit;
        font-size: 11px;
        line-height: 15px;
        cursor: pointer;
        transition: background-color 0.13s ease, color 0.13s ease;
      }
      .dsh-prompt-opt-chip-mini:last-child {
        padding-right: 7px;
      }
      .dsh-prompt-opt-chip-mini:hover {
        background: rgba(255, 255, 255, 0.14);
        color: rgba(244, 244, 245, 0.95);
      }
      .dsh-prompt-opt-chip-mini[data-danger="true"]:hover {
        background: rgba(229, 72, 77, 0.24);
        color: #ffb3b6;
      }
      .dsh-prompt-opt-chip-group[data-edited="true"] .dsh-prompt-opt-chip-label {
        color: #c7b8ff;
      }
      .dsh-prompt-opt-link {
        align-self: flex-start;
        margin-top: 2px;
        padding: 0;
        border: 0;
        background: transparent;
        color: rgba(199, 184, 255, 0.72);
        font: inherit;
        font-size: 10.5px;
        line-height: 15px;
        text-decoration: underline;
        text-underline-offset: 2px;
        cursor: pointer;
      }
      .dsh-prompt-opt-link:hover {
        color: #d9cdff;
      }
      .dsh-prompt-opt-form {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-top: 8px;
        padding: 9px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 10px;
        background: rgba(255, 255, 255, 0.04);
      }
      .dsh-prompt-opt-form-title {
        color: rgba(244, 244, 245, 0.86);
        font-size: 11.5px;
        font-weight: 600;
      }
      .dsh-prompt-opt-input,
      .dsh-prompt-opt-textarea {
        width: 100%;
        box-sizing: border-box;
        padding: 5px 7px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 7px;
        background: rgba(0, 0, 0, 0.22);
        color: rgba(244, 244, 245, 0.92);
        font: inherit;
        font-size: 11.5px;
        line-height: 1.45;
      }
      .dsh-prompt-opt-textarea {
        min-height: 54px;
        resize: vertical;
      }
      .dsh-prompt-opt-input::placeholder,
      .dsh-prompt-opt-textarea::placeholder {
        color: rgba(244, 244, 245, 0.34);
      }
      .dsh-prompt-opt-input:focus,
      .dsh-prompt-opt-textarea:focus {
        outline: none;
        border-color: rgba(124, 140, 255, 0.8);
      }
      .dsh-prompt-opt-form-actions {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .dsh-prompt-opt-ghost {
        padding: 5px 10px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        border-radius: 8px;
        background: transparent;
        color: rgba(244, 244, 245, 0.82);
        font: inherit;
        font-size: 11.5px;
        line-height: 17px;
        cursor: pointer;
      }
      .dsh-prompt-opt-ghost:hover {
        background: rgba(255, 255, 255, 0.08);
      }
      .dsh-prompt-opt-form-error {
        margin-top: 1px;
        color: #ffb3b6;
        font-size: 11px;
      }
      .dsh-prompt-opt-form-note {
        color: rgba(244, 244, 245, 0.42);
        font-size: 10.5px;
        line-height: 1.5;
      }
      .dsh-prompt-opt-check {
        display: grid;
        grid-template-columns: 15px 1fr;
        gap: 7px;
        padding: 4px 0;
        border-top: 1px solid rgba(255, 255, 255, 0.07);
      }
      .dsh-prompt-opt-check:first-of-type {
        border-top: 0;
      }
      .dsh-prompt-opt-check-icon {
        display: inline-grid;
        place-items: center;
        width: 15px;
        height: 15px;
        margin-top: 2px;
        border-radius: 50%;
        font-size: 9.5px;
        font-weight: 700;
        line-height: 1;
      }
      .dsh-prompt-opt-check[data-passed="true"] .dsh-prompt-opt-check-icon {
        background: rgba(52, 199, 123, 0.2);
        color: #55d193;
      }
      .dsh-prompt-opt-check[data-passed="false"] .dsh-prompt-opt-check-icon {
        background: rgba(245, 166, 35, 0.2);
        color: #f2b25c;
      }
      .dsh-prompt-opt-check-name {
        font-size: 11.5px;
        font-weight: 600;
        color: rgba(244, 244, 245, 0.92);
      }
      .dsh-prompt-opt-check-note {
        margin-top: 1px;
        color: rgba(244, 244, 245, 0.58);
        font-size: 11px;
        word-break: break-word;
      }
      .dsh-prompt-opt-kv {
        display: flex;
        gap: 8px;
        margin: 2px 0;
        font-size: 11.5px;
      }
      .dsh-prompt-opt-kv-label {
        flex: none;
        color: rgba(244, 244, 245, 0.5);
      }
      .dsh-prompt-opt-kv-value {
        flex: 1 1 auto;
        min-width: 0;
        color: rgba(244, 244, 245, 0.88);
        word-break: break-word;
      }
      .dsh-prompt-opt-error {
        margin-top: 9px;
        padding: 7px 9px;
        border-radius: 8px;
        background: rgba(229, 72, 77, 0.14);
        color: #ffb3b6;
        font-size: 11.5px;
        word-break: break-word;
      }
      .dsh-prompt-opt-empty-note {
        margin-top: 6px;
        color: rgba(244, 244, 245, 0.5);
        font-size: 11px;
      }
      .dsh-prompt-opt-foot {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 11px;
      }
      .dsh-prompt-opt-run {
        padding: 5px 11px;
        border: 0;
        border-radius: 8px;
        background: #5b6cff;
        color: #fff;
        font: inherit;
        font-size: 11.5px;
        font-weight: 500;
        line-height: 17px;
        cursor: pointer;
        transition: background-color 0.13s ease, opacity 0.13s ease;
      }
      .dsh-prompt-opt-run:hover:not([aria-disabled="true"]) {
        background: #6c7cff;
      }
      .dsh-prompt-opt-run[aria-disabled="true"] {
        opacity: 0.45;
        cursor: default;
      }
      .dsh-prompt-opt-tip {
        position: fixed;
        z-index: 2147483100;
        max-width: 280px;
        padding: 5px 9px;
        border: 1px solid color-mix(in srgb, CanvasText 16%, transparent);
        border-radius: 8px;
        background: color-mix(in srgb, Canvas 94%, transparent);
        -webkit-backdrop-filter: blur(12px);
        backdrop-filter: blur(12px);
        color: CanvasText;
        font-family: inherit;
        font-size: 11.5px;
        line-height: 1.45;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        pointer-events: none;
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
        animation: dsh-prompt-opt-tip-in 0.12s ease-out;
      }
      @keyframes dsh-prompt-opt-tip-in {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      @keyframes dsh-prompt-opt-pulse {
        0%, 100% { opacity: 0.35; }
        50% { opacity: 1; }
      }
      @keyframes dsh-prompt-opt-pop {
        from { opacity: 0; transform: translateY(3px) scale(0.99); }
        to { opacity: 1; transform: none; }
      }
      @media (prefers-reduced-motion: reduce) {
        .dsh-prompt-opt-btn[data-busy="true"] .dsh-prompt-opt-sparkle { animation: none; }
        .dsh-prompt-opt-panel { animation: none; }
      }
    `;

    function ensureStyles() {
      if (typeof document === 'undefined') return;
      if (document.querySelector(`style[data-plugin="${NS}"]`) !== null) return;
      const style = document.createElement('style');
      style.dataset.plugin = NS;
      style.textContent = CSS;
      (document.head ?? document.documentElement).append(style);
    }

    // ── icons ──────────────────────────────────────────────────────────────
    function SparkleIcon() {
      return h(
        'svg',
        {
          className: 'dsh-prompt-opt-sparkle',
          viewBox: '0 0 16 16',
          width: 16,
          height: 16,
          fill: 'none',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        h('path', {
          d: 'M8 1.5l1.32 3.68L13 6.5 9.32 7.82 8 11.5 6.68 7.82 3 6.5l3.68-1.32L8 1.5Z',
          fill: 'currentColor',
        }),
        h('path', {
          d: 'M12.6 10.4l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5.5-1.3Z',
          fill: 'currentColor',
          opacity: 0.65,
        }),
      );
    }

    function StopIcon() {
      return h(
        'svg',
        { viewBox: '0 0 16 16', width: 14, height: 14, fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
        h('rect', { x: 4.5, y: 4.5, width: 7, height: 7, rx: 1.6, fill: 'currentColor' }),
      );
    }

    function UndoIcon() {
      return h(
        'svg',
        { viewBox: '0 0 16 16', width: 15, height: 15, fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: 'M3.2 7.2h5.1a3.2 3.2 0 0 1 0 6.4H5.4',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M5.6 4.6 3 7.2l2.6 2.6',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      );
    }

    function CheckMark(props) {
      return h(
        'span',
        { className: 'dsh-prompt-opt-check-icon', 'aria-hidden': 'true' },
        props.passed === true ? '✓' : '!',
      );
    }

    // ── helpers ────────────────────────────────────────────────────────────
    function findComposerCard(marker) {
      if (marker !== null && marker.isConnected === true) {
        const own = marker.closest('[data-composer-card]');
        if (own !== null) return own;
      }
      return document.querySelector('[data-composer-card]');
    }

    /**
     * Read the session's current model route from the composer's model service.
     * `modelDirectories` is declared in this plugin's `inject` list, which is
     * what the client guard requires before the service can be read.
     * @param {object} ctx client plugin context
     * @param {string | undefined} sessionId
     * @returns {{ provider: string, model: string, reasoningEffort?: string } | undefined}
     */
    function readModelRoute(ctx, sessionId) {
      if (typeof sessionId !== 'string' || sessionId === '') return undefined;
      try {
        const models = ctx.modelDirectories ?? (typeof ctx.get === 'function' ? ctx.get('modelDirectories') : undefined);
        if (models === undefined || models === null || typeof models.directoryFor !== 'function') return undefined;
        const directory = models.directoryFor(sessionId);
        const snapshot = directory?.store?.getSnapshot?.();
        const current = snapshot?.current;
        if (current === undefined || current === null) return undefined;
        if (typeof current.provider !== 'string' || typeof current.model !== 'string') return undefined;
        return {
          provider: current.provider,
          model: current.model,
          ...(typeof current.reasoningEffort === 'string' && current.reasoningEffort !== ''
            ? { reasoningEffort: current.reasoningEffort }
            : {}),
        };
      } catch {
        return undefined;
      }
    }

    /**
     * Whether a failed rewrite means "this route does not exist here" rather than
     * "the model call failed". Only the former is worth retrying on another route.
     * @param {number} status
     * @param {string} message
     */
    function isRouteFailure(status, message) {
      if (status === 404) return true;
      const text = String(message ?? '');
      if (text === '' || /provider and model are required/i.test(text)) return false;
      // Only "this provider/model does not exist here" qualifies. A failed model
      // call (truncated answer, empty completion, timeout) must not trigger a second
      // request on another route.
      return /no such (?:provider|model)|unknown (?:provider|model)|(?:provider|model)[^\n]{0,40}(?:not found|not registered|not available|unsupported|does not exist)/i.test(
        text,
      );
    }

    /**
     * POST one rewrite request and normalise the outcome.
     * @param {object} payload
     * @param {AbortSignal} signal
     * @returns {Promise<{ ok: true, data: object } | { ok: false, status: number, error: string }>}
     */
    async function requestRewrite(payload, signal) {
      const response = await fetch(REWRITE_ROUTE, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });
      let data = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }
      if (data !== null && data.ok === true && typeof data.text === 'string' && data.text.trim() !== '') {
        return { ok: true, data };
      }
      const error = data !== null && typeof data.error === 'string' ? data.error : `HTTP ${response.status}`;
      return { ok: false, status: response.status, error };
    }

    /** Fixed-position coordinates for the popover, anchored above/below a rect. */
    function computePanelPlacement(rect, viewportWidth, viewportHeight) {
      const width = Math.min(PANEL_WIDTH, Math.max(240, viewportWidth - PANEL_MARGIN * 2));
      const left = Math.min(
        Math.max(rect.left + rect.width / 2 - width / 2, PANEL_MARGIN),
        Math.max(PANEL_MARGIN, viewportWidth - width - PANEL_MARGIN),
      );
      const above = rect.top >= 280;
      return above
        ? { left: Math.round(left), bottom: Math.round(viewportHeight - rect.top + 10), width }
        : { left: Math.round(left), top: Math.round(rect.bottom + 10), width };
    }

    // ── undo history (in-memory, one entry per successful rewrite) ─────────
    const UNDO_LIMIT = 10;

    /** Append a { before, after } pair, dropping the oldest entries past the limit. */
    function pushUndoStack(stack, entry) {
      const next = Array.isArray(stack) ? stack.slice() : [];
      const before = typeof entry?.before === 'string' ? entry.before : '';
      const after = typeof entry?.after === 'string' ? entry.after : '';
      if (after === '') return next;
      const beforeReferences = normaliseUndoReferences(entry?.beforeReferences);
      next.push({ before, after, ...(beforeReferences === null ? {} : { beforeReferences }) });
      return next.length > UNDO_LIMIT ? next.slice(next.length - UNDO_LIMIT) : next;
    }

    /**
     * The entry an undo would restore right now: only the top one, and only while
     * the draft is still exactly the rewritten text (if the user edited it since,
     * undo would silently throw their edit away, so the button hides instead).
     */
    function topUndoEntry(stack, draft) {
      if (!Array.isArray(stack) || stack.length === 0) return null;
      const top = stack[stack.length - 1];
      if (top === null || typeof top !== 'object') return null;
      const current = typeof draft === 'string' ? draft.trim() : '';
      return current !== '' && current === top.after.trim() ? top : null;
    }

    // ── undo history persistence (per session) ─────────────────────────────
    /**
     * The stack is written to localStorage under a per-session key, so a page
     * refresh or a session switch keeps the "restore the previous draft" offer
     * (v0.5.2). Entries hold draft text; they never leave this machine.
     */
    function undoStorageKey(sessionId) {
      if (typeof sessionId !== 'string' || sessionId === '') return null;
      return `${UNDO_STORAGE_PREFIX}${sessionId}`;
    }

    function readUndoStack(sessionId) {
      const key = undoStorageKey(sessionId);
      if (key === null) return [];
      try {
        const storage = typeof globalThis !== 'undefined' ? globalThis.localStorage : undefined;
        if (storage === undefined || storage === null) return [];
        const raw = storage.getItem(key);
        if (typeof raw !== 'string' || raw === '') return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        const stack = [];
        for (const entry of parsed) {
          if (entry === null || typeof entry !== 'object') continue;
          const before = typeof entry.before === 'string' ? entry.before : '';
          const after = typeof entry.after === 'string' ? entry.after : '';
          if (after === '') continue;
          const beforeReferences = normaliseUndoReferences(entry.beforeReferences);
          stack.push({ before, after, ...(beforeReferences === null ? {} : { beforeReferences }) });
        }
        return stack.slice(-UNDO_LIMIT);
      } catch {
        return [];
      }
    }

    function writeUndoStack(sessionId, stack) {
      const key = undoStorageKey(sessionId);
      if (key === null) return;
      try {
        const storage = typeof globalThis !== 'undefined' ? globalThis.localStorage : undefined;
        if (storage === undefined || storage === null) return;
        const list = Array.isArray(stack) ? stack.slice(-UNDO_LIMIT) : [];
        if (list.length === 0) storage.removeItem(key);
        else storage.setItem(key, JSON.stringify(list));
      } catch {
        // Private mode / quota exceeded: undo still works in memory.
      }
    }

    // ── selection: rewrite only the highlighted text (v0.5.2) ──────────────
    function getComposerInput(card) {
      if (card !== null && typeof card.querySelector === 'function') {
        const own = card.querySelector('[data-composer-input]');
        if (own !== null) return own;
      }
      return typeof document !== 'undefined' ? document.querySelector('[data-composer-input]') : null;
    }

    /**
     * Find where the highlighted text sits inside the draft string. The composer
     * is contenteditable, so its DOM text can differ from the draft by newlines;
     * the approximate offset (text length before the selection) disambiguates
     * repeated phrases.
     */
    function locateSelection(draft, selected, approximateStart) {
      if (typeof draft !== 'string' || typeof selected !== 'string' || selected.trim() === '') return null;
      const candidates = [];
      let index = draft.indexOf(selected);
      while (index !== -1 && candidates.length < 40) {
        candidates.push(index);
        index = draft.indexOf(selected, index + 1);
      }
      if (candidates.length === 0) return null;
      const target = typeof approximateStart === 'number' && Number.isFinite(approximateStart) ? approximateStart : 0;
      candidates.sort((a, b) => Math.abs(a - target) - Math.abs(b - target));
      return { start: candidates[0], end: candidates[0] + selected.length };
    }

    function readSelection(card, draft) {
      if (typeof window === 'undefined' || typeof document === 'undefined') return null;
      const input = getComposerInput(card);
      const selection = typeof window.getSelection === 'function' ? window.getSelection() : null;
      if (input === null || selection === null || selection.isCollapsed === true || selection.rangeCount === 0) return null;
      if (typeof input.contains !== 'function') return null;
      const range = selection.getRangeAt(0);
      if (input.contains(range.startContainer) === false || input.contains(range.endContainer) === false) return null;
      const selected = range.toString();
      if (selected.trim() === '' || selected === draft) return null;
      let approximateStart = 0;
      try {
        const before = range.cloneRange();
        before.selectNodeContents(input);
        before.setEnd(range.startContainer, range.startOffset);
        approximateStart = before.toString().length;
      } catch {
        approximateStart = 0;
      }
      const located = locateSelection(draft, selected, approximateStart);
      if (located === null) return null;
      return { text: selected, start: located.start, end: located.end };
    }

    // ── attachments: chips are references, not prompt text (v0.5.3) ────────
    /**
     * `state.draft` is the composer's clipboard text, so an attached file shows up
     * in it as the chip's own text (`@relative/path`), not as file contents. That
     * text is a pointer to an attachment; rewriting it would garble the reference
     * and feed paths to the model as if they were prose. So the rewrite only sees
     * the surrounding text and every chip is swapped for a `[[n]]` placeholder
     * that the host model is told to keep verbatim; the chips are rebuilt from
     * `state.occurrences` after the answer comes back.
     * @param {{ draft?: unknown, occurrences?: unknown }} state composer input state
     * @returns {Array<{ offset: number, length: number, clipboardText: string }>}
     */
    function readOccurrences(state) {
      if (state === null || typeof state !== 'object') return [];
      const draft = typeof state.draft === 'string' ? state.draft : '';
      const list = Array.isArray(state.occurrences) ? state.occurrences : [];
      const spans = [];
      for (const item of list) {
        if (item === null || typeof item !== 'object') continue;
        const { offset, length, clipboardText } = item;
        if (typeof offset !== 'number' || Number.isFinite(offset) === false || offset < 0) continue;
        if (typeof length !== 'number' || Number.isFinite(length) === false || length <= 0) continue;
        if (typeof clipboardText !== 'string' || clipboardText === '') continue;
        if (offset + length > draft.length) continue;
        if (draft.slice(offset, offset + length) !== clipboardText) continue;
        const previous = spans[spans.length - 1];
        if (previous !== undefined && previous.offset + previous.length > offset) continue;
        spans.push({
          offset,
          length,
          clipboardText,
          source: item.source,
          ref: item.ref,
          label: item.label,
          ...(item.appearance === undefined ? {} : { appearance: item.appearance }),
          ...(item.invalid === true ? { invalid: true } : {}),
        });
      }
      return spans;
    }

    /** `[[1]]`, `[[2]]`, … — what the model sees instead of a chip. */
    const CHIP_PLACEHOLDER_RE = /\[\[\s*(\d{1,3})\s*\]\]/gu;

    /**
     * Replace every chip span with its numbered placeholder. Prose keeps its
     * shape ("比较 [[1]] 和 [[2]] 的差异"), so the model can rewrite it normally.
     * @param {string} draft
     * @param {ReturnType<typeof readOccurrences>} occurrences
     * @returns {{ text: string, spans: ReturnType<typeof readOccurrences> }}
     */
    function maskChipSpans(draft, occurrences) {
      const spans = Array.isArray(occurrences) ? occurrences : [];
      if (typeof draft !== 'string' || draft === '' || spans.length === 0) return { text: typeof draft === 'string' ? draft : '', spans: [] };
      let text = '';
      let cursor = 0;
      spans.forEach((span, index) => {
        if (span.offset < cursor) return;
        text += draft.slice(cursor, span.offset);
        text += `[[${index + 1}]]`;
        cursor = span.offset + span.length;
      });
      text += draft.slice(cursor);
      return { text, spans };
    }

    /**
     * Turn the rewritten text back into a draft that carries the original chips.
     * A placeholder the model dropped is appended at the end instead of losing the
     * attachment. A repeated placeholder becomes plain text, never a second chip:
     * two chips for one file would expand that file twice on send. A marker that
     * does not belong to a chip (the user typed it) is left verbatim.
     * @param {string} rewritten
     * @param {ReturnType<typeof readOccurrences>} occurrences
     * @returns {{ text: string, references: object[] } | null}
     */
    function restoreChipSpans(rewritten, occurrences) {
      const spans = Array.isArray(occurrences) ? occurrences : [];
      if (typeof rewritten !== 'string' || rewritten === '' || spans.length === 0) return null;
      const used = new Set();
      const references = [];
      let text = '';
      let cursor = 0;
      const appendChip = (span) => {
        references.push({
          source: span.source,
          ref: span.ref,
          label: span.label,
          clipboardText: span.clipboardText,
          offset: text.length,
          length: span.clipboardText.length,
          ...(span.appearance === undefined ? {} : { appearance: span.appearance }),
          ...(span.invalid === true ? { invalid: true } : {}),
        });
        text += span.clipboardText;
      };
      /** The same file mentioned twice: keep the words, drop the second chip. */
      const appendPlainMention = (span) => {
        const raw = span.clipboardText;
        text += raw.startsWith('@"') ? raw.slice(2).replace(/"$/u, '') : raw.startsWith('@') ? raw.slice(1) : raw;
      };
      CHIP_PLACEHOLDER_RE.lastIndex = 0;
      let match = CHIP_PLACEHOLDER_RE.exec(rewritten);
      while (match !== null) {
        text += rewritten.slice(cursor, match.index);
        cursor = match.index + match[0].length;
        const index = Number.parseInt(match[1], 10) - 1;
        const span = Number.isInteger(index) && index >= 0 && index < spans.length ? spans[index] : null;
        if (span === null) {
          text += match[0];
        } else if (used.has(index)) {
          appendPlainMention(span);
        } else {
          used.add(index);
          appendChip(span);
        }
        match = CHIP_PLACEHOLDER_RE.exec(rewritten);
      }
      text += rewritten.slice(cursor);
      spans.forEach((span, index) => {
        if (used.has(index)) return;
        used.add(index);
        if (text !== '' && /\s$/u.test(text) === false) text += ' ';
        appendChip(span);
      });
      return { text, references };
    }

    /** Keep only reference entries that can be replayed by the composer. */
    function normaliseUndoReferences(value) {
      if (!Array.isArray(value) || value.length === 0) return null;
      const list = [];
      for (const item of value) {
        if (item === null || typeof item !== 'object') return null;
        if (typeof item.offset !== 'number' || Number.isFinite(item.offset) === false || item.offset < 0) return null;
        if (typeof item.length !== 'number' || Number.isFinite(item.length) === false || item.length <= 0) return null;
        if (typeof item.clipboardText !== 'string' || item.clipboardText === '') return null;
        list.push({
          source: item.source,
          ref: item.ref,
          label: item.label,
          clipboardText: item.clipboardText,
          offset: item.offset,
          length: item.length,
          ...(item.appearance === undefined ? {} : { appearance: item.appearance }),
          ...(item.invalid === true ? { invalid: true } : {}),
        });
      }
      return list;
    }

    // ── scenario config (custom scenarios + preset overrides, persisted) ───
    function normaliseCustomList(list) {
      if (!Array.isArray(list)) return [];
      return list
        .filter((item) => item !== null && typeof item === 'object')
        .map((item) => ({
          id: typeof item.id === 'string' && item.id !== '' ? item.id : createCustomId(),
          label: typeof item.label === 'string' ? item.label.trim().slice(0, MAX_CUSTOM_NAME) : '',
          instruction:
            typeof item.instruction === 'string' ? item.instruction.trim().slice(0, MAX_CUSTOM_INSTRUCTION) : '',
        }))
        .filter((item) => item.label !== '' && item.instruction !== '')
        .slice(0, MAX_CUSTOM_SCENARIOS);
    }

    function normalisePresetOverrides(value) {
      if (value === null || typeof value !== 'object' || Array.isArray(value)) return {};
      const out = {};
      for (const id of EDITABLE_PRESETS) {
        const item = value[id];
        if (item === null || typeof item !== 'object') continue;
        const label = typeof item.label === 'string' ? item.label.trim().slice(0, MAX_CUSTOM_NAME) : '';
        const instruction =
          typeof item.instruction === 'string' ? item.instruction.trim().slice(0, MAX_CUSTOM_INSTRUCTION) : '';
        if (label !== '' || instruction !== '') out[id] = { label, instruction };
      }
      return out;
    }

    function normaliseHiddenPresets(value) {
      if (!Array.isArray(value)) return [];
      return EDITABLE_PRESETS.filter((id) => value.includes(id));
    }

    /**
     * Read the whole scenario config:
     * `{ custom: [...], presets: { paper: { label, instruction } }, hidden: [...] }`.
     * Older versions stored only the custom list, so that shape is migrated.
     */
    function readScenarioConfig() {
      const empty = { custom: [], presets: {}, hidden: [] };
      try {
        const storage = typeof globalThis !== 'undefined' ? globalThis.localStorage : undefined;
        if (storage === undefined || storage === null) return empty;
        const raw = storage.getItem(SCENARIO_CONFIG_KEY);
        if (typeof raw === 'string' && raw !== '') {
          const parsed = JSON.parse(raw);
          if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return {
              custom: normaliseCustomList(parsed.custom),
              presets: normalisePresetOverrides(parsed.presets),
              hidden: normaliseHiddenPresets(parsed.hidden),
            };
          }
        }
        const legacy = storage.getItem(CUSTOM_SCENARIOS_KEY);
        if (typeof legacy === 'string' && legacy !== '') {
          const parsed = JSON.parse(legacy);
          return { ...empty, custom: normaliseCustomList(parsed) };
        }
        return empty;
      } catch {
        return empty;
      }
    }

    function writeScenarioConfig(config) {
      try {
        const storage = typeof globalThis !== 'undefined' ? globalThis.localStorage : undefined;
        if (storage !== undefined && storage !== null) storage.setItem(SCENARIO_CONFIG_KEY, JSON.stringify(config));
      } catch {
        // Private mode / quota exceeded: optimization still works, the config is just not persisted.
      }
    }

    function createCustomId() {
      return `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    }

    // ── component ──────────────────────────────────────────────────────────
    function OptimizeButton(props) {
      const t = typeof props.t === 'function' ? props.t : fallbackT;
      const useInput = props.useInput;
      const inputActions = props.inputActions;
      const readRoute = props.readRoute;
      const sessionId = typeof props.sessionId === 'string' ? props.sessionId : '';

      const draft =
        typeof useInput === 'function'
          ? useInput((state) => (state !== null && typeof state.draft === 'string' ? state.draft : ''))
          : '';
      const inputOccurrences =
        typeof useInput === 'function'
          ? useInput((state) => (state !== null && Array.isArray(state.occurrences) ? state.occurrences : null))
          : null;

      const markerRef = React.useRef(null);
      const buttonRef = React.useRef(null);
      const badgeRef = React.useRef(null);
      const panelRef = React.useRef(null);
      const busyRef = React.useRef(false);
      const abortRef = React.useRef(null);
      const tipTimerRef = React.useRef(null);

      const [host, setHost] = React.useState(null);
      const [busy, setBusy] = React.useState(false);
      const [error, setError] = React.useState('');
      const [open, setOpen] = React.useState(false);
      const [override, setOverride] = React.useState('auto');
      const [result, setResult] = React.useState(null);
      const [placement, setPlacement] = React.useState(null);
      const [tip, setTip] = React.useState(null);
      const [undoStack, setUndoStack] = React.useState(() => readUndoStack(sessionId));
      const [config, setConfig] = React.useState(readScenarioConfig);
      const customs = config.custom;
      const [creating, setCreating] = React.useState(false);
      const [editingId, setEditingId] = React.useState(null);
      const [draftName, setDraftName] = React.useState('');
      const [draftInstruction, setDraftInstruction] = React.useState('');
      const [formError, setFormError] = React.useState('');

      // ── placement: keep the fixed popover glued to the button ────────────
      React.useEffect(() => {
        // A different session gets its own undo history.
        setUndoStack(readUndoStack(sessionId));
      }, [sessionId]);

      const updatePlacement = React.useCallback(() => {
        const button = buttonRef.current;
        if (button === null || typeof window === 'undefined') return;
        const rect = button.getBoundingClientRect();
        setPlacement(computePanelPlacement(rect, window.innerWidth, window.innerHeight));
      }, []);

      React.useLayoutEffect(() => {
        if (!open) return undefined;
        updatePlacement();
        const onChange = () => updatePlacement();
        window.addEventListener('resize', onChange);
        window.addEventListener('scroll', onChange, true);
        return () => {
          window.removeEventListener('resize', onChange);
          window.removeEventListener('scroll', onChange, true);
        };
      }, [open, updatePlacement]);

      // ── close on outside click / Escape ──────────────────────────────────
      React.useEffect(() => {
        if (!open) return undefined;
        const onPointerDown = (event) => {
          const target = event.target;
          if (target instanceof Node === false) return;
          if (panelRef.current !== null && panelRef.current.contains(target)) return;
          if (badgeRef.current !== null && badgeRef.current.contains(target)) return;
          if (buttonRef.current !== null && buttonRef.current.contains(target)) return;
          setOpen(false);
        };
        const onKeyDown = (event) => {
          if (event.key === 'Escape') setOpen(false);
        };
        document.addEventListener('pointerdown', onPointerDown, true);
        document.addEventListener('keydown', onKeyDown, true);
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true);
          document.removeEventListener('keydown', onKeyDown, true);
        };
      }, [open]);

      // ── attach the control cluster into the composer ─────────────────────
      React.useLayoutEffect(() => {
        let disposed = false;
        let wrap = null;
        let wrapObserver = null;
        let layoutWatcher = null;

        const detach = () => {
          if (wrapObserver !== null) {
            wrapObserver.disconnect();
            wrapObserver = null;
          }
          if (wrap !== null && wrap.isConnected === true) wrap.remove();
          wrap = null;
        };

        const attach = () => {
          if (disposed) return true;
          const card = findComposerCard(markerRef.current);
          if (card === null) return false;
          const controls = card.querySelector('[class*="standardControls"]');
          const buttons = card.querySelectorAll('button');
          const send = buttons.length > 0 ? buttons[buttons.length - 1] : null;

          let anchor = null;
          if (controls !== null && controls.parentElement !== null) anchor = controls;
          else if (send !== null && send.parentElement !== null) anchor = send;
          if (anchor === null) return false;

          detach();

          wrap = document.createElement('span');
          wrap.className = 'dsh-prompt-opt-anchor';
          anchor.parentElement.insertBefore(wrap, anchor === controls ? anchor.nextSibling : anchor);

          const syncHidden = () => {
            if (wrap === null) return;
            const hidden = controls !== null && controls.hasAttribute('hidden');
            wrap.style.display = hidden ? 'none' : 'inline-flex';
          };
          syncHidden();
          if (controls !== null) {
            wrapObserver = new MutationObserver(syncHidden);
            wrapObserver.observe(controls, { attributes: true, attributeFilter: ['hidden'] });
          }
          setHost(wrap);
          return true;
        };

        if (!attach()) {
          layoutWatcher = new MutationObserver(() => {
            if (attach() && layoutWatcher !== null) {
              layoutWatcher.disconnect();
              layoutWatcher = null;
            }
          });
          layoutWatcher.observe(document.body, { childList: true, subtree: true });
        }

        const keepAlive = new MutationObserver(() => {
          if (disposed) return;
          if (wrap !== null && wrap.isConnected === true) return;
          if (attach() && layoutWatcher !== null) {
            layoutWatcher.disconnect();
            layoutWatcher = null;
          }
        });
        keepAlive.observe(document.body, { childList: true, subtree: true });

        return () => {
          disposed = true;
          keepAlive.disconnect();
          if (layoutWatcher !== null) layoutWatcher.disconnect();
          detach();
        };
      }, []);

      const text = typeof draft === 'string' ? draft : '';
      // Attached files/folders sit in the draft as chips (`@path`). They are not
      // prose: they are masked out of the rewrite and rebuilt afterwards, so the
      // model never rewrites a path and the attachments survive the round trip.
      const chipSpans = readOccurrences({ draft: text, occurrences: inputOccurrences });
      const maskedText = chipSpans.length === 0 ? text : maskChipSpans(text, chipSpans).text;
      const empty = maskedText.trim() === '';
      const canWrite = inputActions !== null && inputActions !== undefined && typeof inputActions.setDraft === 'function';

      // Styled hover hint (the native `title` tooltip is what looked ugly).
      const clearTipTimer = React.useCallback(() => {
        if (tipTimerRef.current !== null) {
          clearTimeout(tipTimerRef.current);
          tipTimerRef.current = null;
        }
      }, []);
      const hideTip = React.useCallback(() => {
        clearTipTimer();
        setTip(null);
      }, [clearTipTimer]);
      const showTip = React.useCallback(
        (kind, element) => {
          clearTipTimer();
          if (element === null || element === undefined) return;
          const rect = element.getBoundingClientRect();
          tipTimerRef.current = setTimeout(() => {
            tipTimerRef.current = null;
            setTip({ kind, left: rect.left + rect.width / 2, top: rect.top - 8 });
          }, 260);
        },
        [clearTipTimer],
      );
      React.useEffect(() => () => clearTipTimer(), [clearTipTimer]);
      React.useEffect(() => {
        if (open) hideTip();
      }, [open, hideTip]);

      const cancel = React.useCallback(() => {
        const controller = abortRef.current;
        abortRef.current = null;
        busyRef.current = false;
        if (controller !== null) controller.abort();
        setBusy(false);
      }, []);

      const run = React.useCallback(async () => {
        if (busyRef.current || empty || !canWrite) return;
        const card = findComposerCard(markerRef.current);
        const chips = chipSpans;
        // A highlighted range is rewritten on its own; everything else means the
        // whole draft (same behaviour as before v0.5.2). With chips attached the
        // whole draft is rewritten, because a selection and a chip cannot be
        // mapped onto each other safely.
        const selection = chips.length === 0 ? readSelection(card, text) : null;
        const requestText =
          selection !== null ? selection.text : chips.length === 0 ? text : maskChipSpans(text, chips).text;
        if (requestText.trim() === '') return;
        const controller = new AbortController();
        abortRef.current = controller;
        busyRef.current = true;
        setBusy(true);
        setError('');
        try {
          const composerRoute = typeof readRoute === 'function' ? readRoute() : undefined;
          const payload = { text: requestText, ...DEFAULT_REWRITE_ROUTE };
          if (override !== 'auto') {
            const custom = customs.find((item) => item.id === override) ?? null;
            if (custom !== null) {
              payload.scenarioLabel = custom.label;
              payload.scenarioInstruction = custom.instruction;
            } else {
              payload.scenario = override;
              const preset = config.presets[override] ?? null;
              if (preset !== null) {
                if (preset.label !== '') payload.scenarioLabel = preset.label;
                if (preset.instruction !== '') payload.scenarioInstruction = preset.instruction;
              }
            }
          }
          // The default route is fast and always on; the composer route is only for
          // accounts that do not have it (a token-plan provider can be slow, and a
          // deep composer effort burns the output cap before writing anything).
          let usedRoute = DEFAULT_REWRITE_ROUTE;
          let attempt = await requestRewrite(payload, controller.signal);
          if (attempt.ok === false && isRouteFailure(attempt.status, attempt.error)) {
            const differsFromFallback =
              composerRoute !== undefined &&
              typeof composerRoute.provider === 'string' &&
              typeof composerRoute.model === 'string' &&
              (composerRoute.provider !== DEFAULT_REWRITE_ROUTE.provider ||
                composerRoute.model !== DEFAULT_REWRITE_ROUTE.model);
            if (differsFromFallback) {
              usedRoute = composerRoute;
              attempt = await requestRewrite(
                {
                  ...payload,
                  provider: composerRoute.provider,
                  model: composerRoute.model,
                  ...(typeof composerRoute.reasoningEffort === 'string' && composerRoute.reasoningEffort !== ''
                    ? { reasoningEffort: composerRoute.reasoningEffort }
                    : {}),
                },
                controller.signal,
              );
            }
          }
          if (attempt.ok === false) throw new Error(attempt.error);
          const data = attempt.data;
          const beforeDraft = text;
          const afterDraft = data.text.trim();
          let nextDraft = afterDraft;
          let nextReferences = null;
          let appliedPartial = false;
          if (chips.length > 0) {
            // Chips came back as `[[n]]` placeholders: rebuild them at their new
            // offsets (or append the ones the model dropped) instead of losing the
            // attachments to a plain-text setDraft.
            const restored = restoreChipSpans(afterDraft, chips);
            if (restored !== null) {
              nextDraft = restored.text;
              nextReferences = restored.references;
            }
          } else if (selection !== null && beforeDraft.slice(selection.start, selection.end) === selection.text) {
            nextDraft = beforeDraft.slice(0, selection.start) + afterDraft + beforeDraft.slice(selection.end);
            appliedPartial = true;
          }
          inputActions.setDraft(nextReferences === null ? nextDraft : { text: nextDraft, references: nextReferences });
          if (nextDraft.trim() !== beforeDraft.trim()) {
            const nextStack = pushUndoStack(undoStack, {
              before: beforeDraft,
              after: nextDraft,
              ...(chips.length === 0 ? {} : { beforeReferences: chips }),
            });
            setUndoStack(nextStack);
            writeUndoStack(sessionId, nextStack);
          }
          setResult({
            ...data,
            partial: appliedPartial,
            files: chips.length,
            model: `${usedRoute.provider}/${usedRoute.model}`,
            effort: usedRoute.reasoningEffort,
          });
          setOpen(true);
        } catch (failure) {
          if (controller.signal.aborted === true) return; // cancelled by the user
          const message = String(failure?.message ?? failure);
          setError(message);
          setOpen(true);
          // eslint-disable-next-line no-console
          console.warn('[prompt-optimizer-button]', message);
        } finally {
          if (abortRef.current === controller) abortRef.current = null;
          busyRef.current = false;
          setBusy(false);
        }
      }, [canWrite, chipSpans, config.presets, customs, empty, override, readRoute, sessionId, text, undoStack]);

      // Undo is offered only while the draft is untouched since the rewrite, so a
      // click never discards edits the user made afterwards.
      const undoEntry = topUndoEntry(undoStack, text);
      const undo = React.useCallback(() => {
        const entry = topUndoEntry(undoStack, text);
        if (entry === null || !canWrite) return;
        const references = normaliseUndoReferences(entry.beforeReferences);
        inputActions.setDraft(references === null ? entry.before : { text: entry.before, references });
        const nextStack = undoStack.slice(0, -1);
        setUndoStack(nextStack);
        writeUndoStack(sessionId, nextStack);
        setResult(null);
        setError('');
      }, [canWrite, sessionId, text, undoStack]);

      const editingPreset = editingId !== null && EDITABLE_PRESETS.includes(editingId) ? editingId : null;

      const resetForm = React.useCallback(() => {
        setCreating(false);
        setEditingId(null);
        setDraftName('');
        setDraftInstruction('');
        setFormError('');
      }, []);

      const saveScenario = React.useCallback(() => {
        const name = draftName.trim();
        const instruction = draftInstruction.trim();
        if (name === '') {
          setFormError(t('form.error.name'));
          return;
        }
        if (editingPreset === null && instruction === '') {
          setFormError(t('form.error.instruction'));
          return;
        }
        if (customs.some((item) => item.label === name && item.id !== editingId)) {
          setFormError(t('form.error.duplicate'));
          return;
        }
        if (editingPreset !== null) {
          const presets = { ...config.presets };
          if (instruction === '' && name === t(`scenario.${editingPreset}`)) delete presets[editingPreset];
          else presets[editingPreset] = { label: name, instruction };
          const next = { ...config, presets };
          setConfig(next);
          writeScenarioConfig(next);
          resetForm();
          return;
        }
        const next =
          editingId === null
            ? [...customs, { id: createCustomId(), label: name, instruction }].slice(0, MAX_CUSTOM_SCENARIOS)
            : customs.map((item) => (item.id === editingId ? { ...item, label: name, instruction } : item));
        setConfig({ ...config, custom: next });
        writeScenarioConfig({ ...config, custom: next });
        if (editingId === null) setOverride(next[next.length - 1].id);
        resetForm();
      }, [config, customs, draftInstruction, draftName, editingId, editingPreset, resetForm, t]);

      const editScenario = React.useCallback(
        (item) => {
          setEditingId(item.id);
          setDraftName(item.label);
          setDraftInstruction(item.instruction);
          setFormError('');
          setCreating(true);
        },
        [],
      );

      const editPresetScenario = React.useCallback(
        (id) => {
          const overrideItem = config.presets[id] ?? null;
          const defaultLabel = t(`scenario.${id}`);
          setEditingId(id);
          setDraftName(overrideItem !== null && overrideItem.label !== '' ? overrideItem.label : defaultLabel);
          setDraftInstruction(overrideItem !== null ? overrideItem.instruction : '');
          setFormError('');
          setCreating(true);
        },
        [config.presets, t],
      );

      const deleteScenario = React.useCallback(
        (id) => {
          if (EDITABLE_PRESETS.includes(id)) {
            // Built-in presets cannot disappear from the host model; deleting hides the chip and
            // forgets the local override (recoverable through "restore hidden presets").
            const presets = { ...config.presets };
            delete presets[id];
            const hidden = config.hidden.includes(id) ? config.hidden : [...config.hidden, id];
            const next = { ...config, presets, hidden };
            setConfig(next);
            writeScenarioConfig(next);
          } else {
            const custom = customs.filter((item) => item.id !== id);
            const next = { ...config, custom };
            setConfig(next);
            writeScenarioConfig(next);
          }
          if (override === id) setOverride('auto');
          if (editingId === id) resetForm();
        },
        [config, customs, editingId, override, resetForm],
      );

      const restoreHiddenPresets = React.useCallback(() => {
        const next = { ...config, hidden: [] };
        setConfig(next);
        writeScenarioConfig(next);
      }, [config]);

      const restorePresetScenario = React.useCallback(() => {
        if (editingPreset === null) return;
        const presets = { ...config.presets };
        delete presets[editingPreset];
        const next = { ...config, presets };
        setConfig(next);
        writeScenarioConfig(next);
        resetForm();
      }, [config, editingPreset, resetForm]);

      if (host === null) {
        // Marker only: it is the DOM anchor used to find the composer.
        return h('span', { ref: markerRef, hidden: true });
      }

      const detected = result !== null && typeof result.scenario === 'string' ? result.scenario : null;
      const activeCustom = customs.find((item) => item.id === override) ?? null;
      const activeScenario = override !== 'auto' ? override : detected;
      const activePreset = activeCustom === null && activeScenario !== null ? config.presets[activeScenario] ?? null : null;
      const badgeLabel =
        activeCustom !== null
          ? activeCustom.label
          : activePreset !== null && activePreset.label !== ''
            ? activePreset.label
            : t(`scenario.${activeScenario ?? 'auto'}`);
      const label = busy
        ? t('button.stop')
        : error !== ''
          ? t('button.failed')
          : empty
            ? t('button.empty')
            : t('button.label');

      const button = h(
        'button',
        {
          type: 'button',
          className: 'dsh-prompt-opt-btn',
          ref: buttonRef,
          'aria-label': label,
          'aria-busy': busy || undefined,
          'aria-disabled': empty || !canWrite ? 'true' : undefined,
          'data-disabled': empty || !canWrite ? 'true' : undefined,
          'data-busy': busy ? 'true' : undefined,
          'data-failed': error !== '' ? 'true' : undefined,
          onMouseDown: (event) => event.preventDefault(),
          onMouseEnter: (event) => showTip('button', event.currentTarget),
          onMouseLeave: hideTip,
          onFocus: (event) => showTip('button', event.currentTarget),
          onBlur: hideTip,
          onClick: (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (busy) cancel();
            else void run();
          },
        },
        busy ? h(StopIcon) : h(SparkleIcon),
      );

      const badge = h(
        'button',
        {
          type: 'button',
          className: 'dsh-prompt-opt-badge',
          ref: badgeRef,
          'aria-label': `${t('panel.scenario')}: ${badgeLabel}`,
          'aria-expanded': open ? 'true' : 'false',
          'data-open': open ? 'true' : undefined,
          'data-pinned': override !== 'auto' ? 'true' : undefined,
          onMouseDown: (event) => event.preventDefault(),
          onMouseEnter: (event) => showTip('badge', event.currentTarget),
          onMouseLeave: hideTip,
          onFocus: (event) => showTip('badge', event.currentTarget),
          onBlur: hideTip,
          onClick: (event) => {
            event.preventDefault();
            event.stopPropagation();
            hideTip();
            setOpen((value) => !value);
          },
        },
        h('span', { className: 'dsh-prompt-opt-badge-dot' }),
        h('span', null, badgeLabel),
      );

      let undoButton = null;
      if (undoEntry !== null) {
        undoButton = h(
          'button',
          {
            type: 'button',
            className: 'dsh-prompt-opt-undo',
            'aria-label': t('undo.label'),
            'data-disabled': canWrite && !busy ? undefined : 'true',
            onMouseDown: (event) => event.preventDefault(),
            onMouseEnter: (event) => showTip('undo', event.currentTarget),
            onMouseLeave: hideTip,
            onFocus: (event) => showTip('undo', event.currentTarget),
            onBlur: hideTip,
            onClick: (event) => {
              event.preventDefault();
              event.stopPropagation();
              hideTip();
              undo();
            },
          },
          h(UndoIcon),
        );
      }

      let panel = null;
      if (open && typeof document !== 'undefined') {
        const diagnosis = result !== null && result.diagnosis !== null && typeof result.diagnosis === 'object'
          ? result.diagnosis
          : null;
        const checks = diagnosis !== null && Array.isArray(diagnosis.checks) ? diagnosis.checks : [];

        const presetChips = SCENARIOS.filter((scenario) => scenario === 'auto' || !config.hidden.includes(scenario)).map(
          (scenario) => {
            if (scenario === 'auto') {
              return h(
                'button',
                {
                  type: 'button',
                  key: scenario,
                  className: 'dsh-prompt-opt-chip',
                  'data-active': override === 'auto' ? 'true' : undefined,
                  onClick: (event) => {
                    event.preventDefault();
                    setOverride('auto');
                  },
                },
                t('scenario.auto'),
              );
            }
            const preset = config.presets[scenario] ?? null;
            const chipLabel = preset !== null && preset.label !== '' ? preset.label : t(`scenario.${scenario}`);
            return h(
              'span',
              {
                key: scenario,
                className: 'dsh-prompt-opt-chip dsh-prompt-opt-chip-group',
                'data-active': override === scenario ? 'true' : undefined,
                'data-edited': preset !== null ? 'true' : undefined,
              },
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-prompt-opt-chip-label',
                  title: preset !== null && preset.instruction !== '' ? preset.instruction : undefined,
                  onClick: (event) => {
                    event.preventDefault();
                    setOverride(scenario);
                  },
                },
                chipLabel,
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-prompt-opt-chip-mini',
                  title: t('form.edit'),
                  'aria-label': t('form.edit'),
                  onClick: (event) => {
                    event.preventDefault();
                    editPresetScenario(scenario);
                  },
                },
                '✎',
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-prompt-opt-chip-mini',
                  title: t('form.delete'),
                  'aria-label': t('form.delete'),
                  'data-danger': 'true',
                  onClick: (event) => {
                    event.preventDefault();
                    deleteScenario(scenario);
                  },
                },
                '×',
              ),
            );
          },
        );
        const customChips = customs.map((item) =>
          h(
            'span',
            {
              key: item.id,
              className: 'dsh-prompt-opt-chip dsh-prompt-opt-chip-group',
              'data-active': override === item.id ? 'true' : undefined,
            },
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-prompt-opt-chip-label',
                title: item.instruction,
                onClick: (event) => {
                  event.preventDefault();
                  setOverride(item.id);
                },
              },
              item.label,
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-prompt-opt-chip-mini',
                title: t('form.edit'),
                'aria-label': t('form.edit'),
                onClick: (event) => {
                  event.preventDefault();
                  editScenario(item);
                },
              },
              '✎',
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-prompt-opt-chip-mini',
                title: t('form.delete'),
                'aria-label': t('form.delete'),
                'data-danger': 'true',
                onClick: (event) => {
                  event.preventDefault();
                  deleteScenario(item.id);
                },
              },
              '×',
            ),
          ),
        );
        const addChip = h(
          'button',
          {
            type: 'button',
            key: 'add-scenario',
            className: 'dsh-prompt-opt-chip dsh-prompt-opt-chip-add',
            'aria-label': t('scenario.add'),
            'aria-expanded': creating ? 'true' : 'false',
            onClick: (event) => {
              event.preventDefault();
              setCreating((value) => !value);
              setEditingId(null);
              setDraftName('');
              setDraftInstruction('');
              setFormError('');
            },
          },
          '＋',
        );
        const chips = presetChips.concat(customChips, [addChip]);
        const restoreChip =
          config.hidden.length > 0
            ? h(
                'button',
                {
                  type: 'button',
                  key: 'restore-presets',
                  className: 'dsh-prompt-opt-link',
                  onClick: (event) => {
                    event.preventDefault();
                    restoreHiddenPresets();
                  },
                },
                t('panel.restoreHidden'),
              )
            : null;

        const form = creating
          ? h(
              'div',
              { className: 'dsh-prompt-opt-form' },
              h(
                'div',
                { className: 'dsh-prompt-opt-form-title' },
                editingPreset !== null
                  ? `${t('panel.edit')} · ${t(`scenario.${editingPreset}`)}`
                  : t(editingId === null ? 'panel.create' : 'panel.edit'),
              ),
              h('input', {
                className: 'dsh-prompt-opt-input',
                value: draftName,
                maxLength: MAX_CUSTOM_NAME,
                placeholder: t('placeholder.name'),
                'aria-label': t('field.name'),
                onChange: (event) => {
                  setDraftName(event.target.value);
                  if (formError !== '') setFormError('');
                },
              }),
              h('textarea', {
                className: 'dsh-prompt-opt-textarea',
                value: draftInstruction,
                maxLength: MAX_CUSTOM_INSTRUCTION,
                rows: 3,
                placeholder: editingPreset !== null ? t('placeholder.presetInstruction') : t('placeholder.instruction'),
                'aria-label': t('field.instruction'),
                onChange: (event) => {
                  setDraftInstruction(event.target.value);
                  if (formError !== '') setFormError('');
                },
              }),
              h(
                'div',
                { className: 'dsh-prompt-opt-form-note' },
                editingPreset !== null ? t('form.presetHint') : t('panel.customHint'),
              ),
              formError !== '' ? h('div', { className: 'dsh-prompt-opt-form-error' }, formError) : null,
              h(
                'div',
                { className: 'dsh-prompt-opt-form-actions' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-prompt-opt-run',
                    onClick: (event) => {
                      event.preventDefault();
                      saveScenario();
                    },
                  },
                  t(editingId === null ? 'form.save' : 'form.update'),
                ),
                editingPreset !== null && config.presets[editingPreset] !== undefined
                  ? h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-prompt-opt-ghost',
                        onClick: (event) => {
                          event.preventDefault();
                          restorePresetScenario();
                        },
                      },
                      t('form.restore'),
                    )
                  : null,
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-prompt-opt-ghost',
                    onClick: (event) => {
                      event.preventDefault();
                      resetForm();
                    },
                  },
                  t('form.cancel'),
                ),
              ),
            )
          : null;

        const panelBody = h(
          'div',
          { className: 'dsh-prompt-opt-panel', ref: panelRef, role: 'dialog', 'aria-label': t('panel.title'), style: placement ?? {} },
          h(
            'div',
            { className: 'dsh-prompt-opt-panel-head' },
            h('span', { className: 'dsh-prompt-opt-panel-title' }, t('panel.title')),
            detected !== null ? h('span', { className: 'dsh-prompt-opt-panel-sub' }, t(`scenario.${detected}`)) : null,
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-prompt-opt-close',
                'aria-label': t('panel.close'),
                onClick: (event) => {
                  event.preventDefault();
                  setOpen(false);
                },
              },
              '×',
            ),
          ),
          h('div', { className: 'dsh-prompt-opt-hint' }, t('panel.hint')),
          result !== null && typeof result.model === 'string'
            ? h(
                'div',
                { className: 'dsh-prompt-opt-model' },
                `${t('panel.model')} ${result.model}${
                  typeof result.effort === 'string' && result.effort !== '' ? ` · ${result.effort}` : ''
                }`,
              )
            : null,
          chipSpans.length > 0
            ? h('div', { className: 'dsh-prompt-opt-empty-note' }, t('panel.files'))
            : null,
          result !== null && result.partial === true
            ? h('div', { className: 'dsh-prompt-opt-empty-note' }, t('panel.partial'))
            : null,
          result !== null && result.truncated === true
            ? h('div', { className: 'dsh-prompt-opt-empty-note' }, t('panel.truncated'))
            : null,
          h('div', { className: 'dsh-prompt-opt-section-label' }, t('panel.scenario')),
          h('div', { className: 'dsh-prompt-opt-chips' }, chips),
          restoreChip,
          form,
          diagnosis !== null && checks.length > 0
            ? h(
                React.Fragment,
                null,
                h('div', { className: 'dsh-prompt-opt-section-label' }, t('panel.diagnosis')),
                diagnosis.taskType
                  ? h(
                      'div',
                      { className: 'dsh-prompt-opt-kv' },
                      h('span', { className: 'dsh-prompt-opt-kv-label' }, t('panel.taskType')),
                      h('span', { className: 'dsh-prompt-opt-kv-value' }, diagnosis.taskType),
                    )
                  : null,
                diagnosis.decision
                  ? h(
                      'div',
                      { className: 'dsh-prompt-opt-kv' },
                      h('span', { className: 'dsh-prompt-opt-kv-label' }, t('panel.decision')),
                      h('span', { className: 'dsh-prompt-opt-kv-value' }, diagnosis.decision),
                    )
                  : null,
                checks.map((check, index) =>
                  h(
                    'div',
                    {
                      key: `${index}-${check.name}`,
                      className: 'dsh-prompt-opt-check',
                      'data-passed': check.passed === true ? 'true' : 'false',
                    },
                    h(CheckMark, { passed: check.passed }),
                    h(
                      'div',
                      null,
                      h('div', { className: 'dsh-prompt-opt-check-name' }, check.name || t('panel.checks')),
                      check.note ? h('div', { className: 'dsh-prompt-opt-check-note' }, check.note) : null,
                    ),
                  ),
                ),
              )
            : null,
          result !== null && diagnosis === null && error === ''
            ? h('div', { className: 'dsh-prompt-opt-empty-note' }, t('panel.noDiagnosis'))
            : null,
          error !== ''
            ? h(
                React.Fragment,
                null,
                h('div', { className: 'dsh-prompt-opt-section-label' }, t('panel.error')),
                h('div', { className: 'dsh-prompt-opt-error' }, error),
              )
            : null,
          h(
            'div',
            { className: 'dsh-prompt-opt-foot' },
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-prompt-opt-run',
                'aria-disabled': empty || !canWrite ? 'true' : undefined,
                onClick: (event) => {
                  event.preventDefault();
                  if (busy) cancel();
                  else void run();
                },
              },
              busy ? t('button.stop') : t('panel.retry'),
            ),
            empty ? h('span', { className: 'dsh-prompt-opt-empty-note' }, t('panel.empty')) : null,
          ),
        );

        panel = ReactDOM.createPortal(panelBody, document.body);
      }

      let tooltip = null;
      if (tip !== null && typeof document !== 'undefined' && typeof window !== 'undefined') {
        const tipText =
          tip.kind === 'badge'
            ? `${t('tip.scenarioPrefix')}${badgeLabel} · ${t('tip.badgeHint')}`
            : tip.kind === 'undo'
              ? `${t('undo.label')} · ${t('undo.hint')}`
              : label;
        const left = Math.min(Math.max(tip.left, 140), Math.max(140, window.innerWidth - 140));
        tooltip = ReactDOM.createPortal(
          h(
            'div',
            {
              className: 'dsh-prompt-opt-tip',
              role: 'tooltip',
              style: { left, top: tip.top, transform: 'translate(-50%, -100%)' },
            },
            tipText,
          ),
          document.body,
        );
      }

      return h(
        React.Fragment,
        null,
        h('span', { ref: markerRef, hidden: true }),
        ReactDOM.createPortal(h(React.Fragment, null, badge, undoButton, button), host),
        panel,
        tooltip,
      );
    }

    return {
      __test: {
        computePanelPlacement,
        readModelRoute,
        readScenarioConfig,
        writeScenarioConfig,
        SCENARIO_CONFIG_KEY,
        EDITABLE_PRESETS,
        createCustomId,
        CUSTOM_SCENARIOS_KEY,
        MAX_CUSTOM_SCENARIOS,
        pushUndoStack,
        topUndoEntry,
        UNDO_LIMIT,
        readUndoStack,
        writeUndoStack,
        undoStorageKey,
        UNDO_STORAGE_PREFIX,
        locateSelection,
        readOccurrences,
        maskChipSpans,
        restoreChipSpans,
        normaliseUndoReferences,
        CHIP_PLACEHOLDER_RE,
        DEFAULT_REWRITE_ROUTE,
        isRouteFailure,
        zh,
        en,
      },
      inject: ['slots', 'locale', 'modelDirectories'],
      apply(ctx) {
        ensureStyles();
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'prompt-optimizer-button: dictionaries');
        ctx.slots.inject('conversation.input.right', () =>
          ctx.slots.register(
            {
              name: 'conversation.input.right',
              id: 'prompt-optimizer-button',
              order: 100,
              locale: NS,
              inject: (sessionId) => ({ sessionId }),
            },
            (props) => h(OptimizeButton, { ...props, readRoute: () => readModelRoute(ctx, props.sessionId) }),
          ),
        );
      },
    };
    })()

    // ── half 2: message rollback ───────────────────────────────────────────
    const rollbackHalf = (function () {

    const NS = 'dsh-message-rollback'
    const DIAGNOSTICS_ROUTE = 'message-rollback/report'
    const REWIND_ROUTE = 'message-rollback/rewind'
    const RANGES_ROUTE = 'message-rollback/ranges'

    /**
     * Temporary bring-up diagnostics: the host half appends every report to
     * `.rollback-diagnostics.log` in the workspace, so a missing button can be
     * diagnosed without devtools. Remove once the button is confirmed.
     */
    function report(phase, details) {
      try {
        const body = JSON.stringify({ phase, at: new Date().toISOString(), details: details ?? {} })
        void fetch(DIAGNOSTICS_ROUTE, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body,
        }).catch(() => {})
      } catch (error) {
        /* diagnostics must never break the plugin */
      }
    }

    report('boot', {
      moduleLoader: typeof window === 'object' && typeof window.__ModuleLoader__ === 'object',
    })

    // ── dictionaries ────────────────────────────────────────────────────────

    const zh = {
      'action.label': '回退到这条消息之前',
      'action.hint': '回退到发送前并重新编辑',
      'action.runningHint': '停止回复并回退到发送前',
      'action.disabled': '这是第一条消息，没有可回退的位置',
      'dialog.title': '确认撤销',
      'dialog.body': '本次撤销不会改动任何代码。',
      'dialog.filesLabel': '还原文件更改',
      'dialog.confirm': '确认',
      'dialog.cancel': '取消',
      'dialog.busy': '正在撤销…',
      'dialog.failed': '撤销失败',
      'error.unavailable': '当前会话不支持回退',
      'error.noSession': '找不到这个会话',
    }

    const en = {
      'action.label': 'Roll back to before this message',
      'action.hint': 'Roll back to before sending and edit it again',
      'action.runningHint': 'Stop the reply and roll back to before sending',
      'action.disabled': 'This is the first message; there is nothing to roll back to',
      'dialog.title': 'Confirm undo',
      'dialog.body': 'This undo action will not make any code changes.',
      'dialog.filesLabel': 'Restore file changes',
      'dialog.confirm': 'Confirm',
      'dialog.cancel': 'Cancel',
      'dialog.busy': 'Undoing…',
      'dialog.failed': 'Undo failed',
      'error.unavailable': 'This session does not support rollback',
      'error.noSession': 'This session could not be found',
    }

    function detectDictionary() {
      const language =
        typeof navigator === 'object' && navigator !== null && typeof navigator.language === 'string'
          ? navigator.language.toLowerCase()
          : ''
      return language.startsWith('zh') ? zh : en
    }

    // ── styles ──────────────────────────────────────────────────────────────

    const CSS = `
.dsh-rb-btn{display:inline-flex;align-items:center;justify-content:center;width:calc(28px + var(--dsh-content-font-delta,0px));height:calc(28px + var(--dsh-content-font-delta,0px));padding:0;border:0;border-radius:var(--dsw-radius-sm,6px);background:transparent;color:var(--dsw-alias-label-tertiary,#8a8f98);cursor:pointer;box-sizing:border-box;flex:none;vertical-align:middle;transition:background .12s ease,color .12s ease}
/* Rolled-back chat nodes stay hidden even when React re-renders them. */
.dsh-rb-hidden,[data-rollback-hidden="true"]{display:none !important}
.dsh-rb-btn:hover{background:rgba(128,128,128,.16);color:var(--dsw-alias-label-secondary,#c8ccd2)}
.dsh-rb-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#3b82f6);outline-offset:1px}
.dsh-rb-btn[data-disabled="true"]{opacity:.35;cursor:default}
.dsh-rb-btn[data-disabled="true"]:hover{background:transparent}
.dsh-rb-overlay{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.42)}
.dsh-rb-overlay[hidden]{display:none}
.dsh-rb-panel{width:min(430px,100%);box-sizing:border-box;padding:16px 18px 14px;border-radius:12px;background:color-mix(in srgb,Canvas 96%,transparent);color:CanvasText;box-shadow:0 18px 48px rgba(0,0,0,.32);display:flex;flex-direction:column;gap:10px;font-size:13px;line-height:1.6}
.dsh-rb-title{font-size:14px;font-weight:600}
.dsh-rb-header{display:flex;align-items:center;justify-content:space-between;gap:12px}
.dsh-rb-close{appearance:none;border:0;background:transparent;color:color-mix(in srgb,CanvasText 60%,transparent);font-size:18px;line-height:1;padding:0 2px;cursor:pointer}
.dsh-rb-close:hover{color:CanvasText}
.dsh-rb-body{color:color-mix(in srgb,CanvasText 78%,transparent)}
.dsh-rb-body[hidden]{display:none}
.dsh-rb-check{display:flex;align-items:center;gap:7px;font-size:12.5px;cursor:pointer;user-select:none;color:color-mix(in srgb,CanvasText 82%,transparent)}
.dsh-rb-check input{margin:0;cursor:pointer}
.dsh-rb-check[hidden]{display:none}
.dsh-rb-error{font-size:12px;color:#e5484d;word-break:break-word}
.dsh-rb-error[hidden]{display:none}
.dsh-rb-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:2px}
.dsh-rb-btn2{appearance:none;border:1px solid color-mix(in srgb,CanvasText 16%,transparent);background:transparent;color:inherit;font:inherit;font-size:12.5px;padding:6px 14px;border-radius:8px;cursor:pointer}
.dsh-rb-btn2:hover{background:rgba(128,128,128,.12)}
.dsh-rb-btn2[data-primary="true"]{border-color:transparent;background:#3b82f6;color:#fff}
.dsh-rb-btn2[data-primary="true"]:hover{background:#2f74e0}
.dsh-rb-btn2[disabled]{opacity:.55;cursor:default}
`

    function ensureStyles() {
      if (typeof document !== 'object' || document.head === undefined) return
      if (document.querySelector(`style[data-plugin="${NS}"]`) !== null) return
      const style = document.createElement('style')
      style.setAttribute('data-plugin', NS)
      style.textContent = CSS
      document.head.appendChild(style)
    }

    // ── pure helpers ────────────────────────────────────────────────────────

    function messageTextOf(content) {
      if (typeof content === 'string') return content.trim()
      if (!Array.isArray(content)) return ''
      const parts = []
      for (const part of content) {
        if (part === null || typeof part !== 'object') continue
        if (part.type === 'text' && typeof part.text === 'string') parts.push(part.text)
      }
      return parts.join('\n').trim()
    }

    function rollbackBoundary(seq) {
      if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 0) return null
      if (seq <= 1) return null
      return seq - 1
    }

    function turnNumberOfLocation(location) {
      if (location === null || typeof location !== 'object') return null
      if (location.kind !== 'turn' && location.kind !== 'step') return null
      const turn = location.turn
      if (typeof turn === 'number') return Number.isSafeInteger(turn) ? turn : null
      if (turn !== null && typeof turn === 'object' && typeof turn.turn === 'number') {
        return Number.isSafeInteger(turn.turn) ? turn.turn : null
      }
      return null
    }

    function describeError(error, t) {
      const code =
        error !== null && typeof error === 'object' && error.rpcError !== null && typeof error.rpcError === 'object'
          ? error.rpcError.code
          : undefined
      if (code === 'session/fork-unavailable') return t('error.unavailable')
      const message = error !== null && typeof error === 'object' && typeof error.message === 'string' ? error.message : ''
      return message === '' ? String(error) : message
    }

    function sleep(milliseconds) {
      return new Promise((resolve) => setTimeout(resolve, milliseconds))
    }

    // ── conversation lookup ─────────────────────────────────────────────────

    /** All conversations the client currently keeps bound, newest interface. */
    function boundConversations(uiConversation) {
      const bindings = uiConversation?.bindings
      if (bindings === undefined || bindings === null) return []
      const values = bindings.values
      if (values === undefined || values === null) return []
      try {
        return Array.from(values)
      } catch (error) {
        return []
      }
    }

    /** The chat projection snapshot of the session a record belongs to. */
    function chatSnapshotFor(uiConversation, sessionId) {
      for (const record of boundConversations(uiConversation)) {
        const source = record?.source
        const recordSessionId = source !== null && typeof source === 'object' ? source.sessionId : undefined
        if (recordSessionId !== sessionId) continue
        try {
          const chat = record.binding?.target?.('chat')
          const snapshot = typeof chat?.getSnapshot === 'function' ? chat.getSnapshot() : undefined
          if (snapshot !== undefined && snapshot !== null) return snapshot
        } catch (error) {
          return undefined
        }
      }
      return undefined
    }

    /**
     * Find the message node that belongs to one rendered user bubble.
     * `key` is the chat node key carried by the bubble wrapper, so the lookup
     * also tells us which session the bubble belongs to.
     */
    function messageInfo(uiConversation, key) {
      for (const record of boundConversations(uiConversation)) {
        const source = record?.source
        const sessionId = source !== null && typeof source === 'object' ? source.sessionId : undefined
        if (typeof sessionId !== 'string' || sessionId === '') continue
        let chat
        try {
          chat = record.binding?.target?.('chat')
        } catch (error) {
          continue
        }
        const snapshot = typeof chat?.getSnapshot === 'function' ? chat.getSnapshot() : undefined
        const node = snapshot?.nodes?.get?.(key)
        if (node === undefined || node === null) continue
        const seq =
          typeof node.data?.seq === 'number'
            ? node.data.seq
            : typeof node.anchorSeq === 'number'
              ? node.anchorSeq
              : null
        const turnNumber = turnNumberOfLocation(node.location)
        const turn = turnNumber === null ? undefined : snapshot?.timeline?.turns?.get?.(turnNumber)
        return {
          sessionId,
          seq,
          atSeq: rollbackBoundary(seq),
          text: messageTextOf(node.data?.content),
          turnNumber,
          running: turn !== undefined && turn !== null && turn.status === 'open',
        }
      }
      return null
    }

    // ── rewind (same session) ───────────────────────────────────────────────

    const HIDDEN_KEY = 'dsh-message-rollback:hidden'

    function readHiddenMap() {
      try {
        const raw = window.localStorage.getItem(HIDDEN_KEY)
        if (typeof raw !== 'string' || raw === '') return {}
        const parsed = JSON.parse(raw)
        return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
      } catch (error) {
        return {}
      }
    }

    function writeHiddenMap(map) {
      try {
        window.localStorage.setItem(HIDDEN_KEY, JSON.stringify(map))
      } catch (error) {
        /* storage may be unavailable; the rollback still holds for this page */
      }
    }

    function rememberHidden(sessionId, entry) {
      const map = readHiddenMap()
      map[sessionId] = {
        atSeq: entry.atSeq,
        key: typeof entry.key === 'string' && entry.key !== '' ? entry.key : null,
        keys: Array.isArray(entry.keys) ? entry.keys.filter((key) => typeof key === 'string' && key !== '') : [],
      }
      writeHiddenMap(map)
    }

    /** Remembered rollback of one session: `{ atSeq, key, keys }`, null when absent. */
    function hiddenBoundary(sessionId) {
      const value = readHiddenMap()[sessionId]
      if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
        return { atSeq: value, key: null, keys: [] }
      }
      if (value === null || typeof value !== 'object') return null
      const atSeq =
        typeof value.atSeq === 'number' && Number.isSafeInteger(value.atSeq) && value.atSeq >= 0 ? value.atSeq : 0
      const key = typeof value.key === 'string' && value.key !== '' ? value.key : null
      const keys = Array.isArray(value.keys) ? value.keys.filter((item) => typeof item === 'string' && item !== '') : []
      return { atSeq, key, keys }
    }

    /** Map of rendered chat node key → event seq, from a chat projection snapshot. */
    function nodeSeqMap(snapshot) {
      const map = new Map()
      const nodes = snapshot?.nodes
      if (nodes === undefined || nodes === null) return map
      const remember = (node, key) => {
        const seq =
          typeof node?.data?.seq === 'number'
            ? node.data.seq
            : typeof node?.anchorSeq === 'number'
              ? node.anchorSeq
              : null
        if (seq !== null) map.set(String(key), seq)
      }
      if (typeof nodes.forEach === 'function') nodes.forEach((node, key) => remember(node, key))
      else if (typeof nodes.entries === 'function') for (const [key, node] of nodes.entries()) remember(node, key)
      return map
    }

    /** All chat node elements in document order, with the key each one carries. */
    function chatNodeElements() {
      const nodes = []
      for (const element of document.querySelectorAll('[data-chat-node-key]')) {
        const key = element.getAttribute('data-chat-node-key')
        if (typeof key === 'string' && key !== '') nodes.push({ element, key })
      }
      return nodes
    }

    /**
     * Keys of the anchor message and of every message that was rendered after it
     * at rewind time. The explicit list is persisted so that messages sent
     * *after* the rollback stay visible (DOM order alone would hide them too).
     */
    function keysFromAnchor(anchorKey) {
      if (typeof anchorKey !== 'string' || anchorKey === '') return []
      const nodes = chatNodeElements()
      const index = nodes.findIndex((node) => node.key === anchorKey)
      if (index < 0) return []
      return nodes.slice(index).map((node) => node.key)
    }

    function setHidden(element, hidden) {
      if (hidden) {
        element.style.display = 'none'
        element.classList?.add('dsh-rb-hidden')
        element.dataset.rollbackHidden = 'true'
      } else {
        element.style.display = ''
        element.classList?.remove('dsh-rb-hidden')
        delete element.dataset.rollbackHidden
      }
    }

    /* ── shadowed ranges (authoritative, read back from the session log) ─────── */

    /**
     * Shadowed ranges reported by the host. Each entry is
     * `{ start, end, seq }`: the inclusive range of hidden nodes plus the seq of
     * the replacement node that DSH renders as a transcript row of its own.
     */
    const rangeCache = new Map()

    function clearRangesCache() {
      rangeCache.clear()
    }

    function normaliseRange(value) {
      if (Array.isArray(value) && value.length >= 2) {
        const [start, end] = value
        if (Number.isSafeInteger(start) === false || Number.isSafeInteger(end) === false) return null
        return { start, end, seq: null }
      }
      if (value === null || typeof value !== 'object') return null
      const start = value.startSeq
      const end = value.endSeq
      if (Number.isSafeInteger(start) === false || Number.isSafeInteger(end) === false) return null
      const seq = Number.isSafeInteger(value.seq) ? value.seq : null
      return { start, end, seq }
    }

    function cacheRanges(sessionId, ranges) {
      if (typeof sessionId !== 'string' || sessionId === '') return
      const list = Array.isArray(ranges) ? ranges.map(normaliseRange).filter((item) => item !== null) : []
      rangeCache.set(sessionId, list)
    }

    function addRange(sessionId, startSeq, endSeq, seq) {
      if (Number.isSafeInteger(startSeq) === false || Number.isSafeInteger(endSeq) === false) return
      const marker = Number.isSafeInteger(seq) ? seq : null
      const ranges = rangeCache.get(sessionId) ?? []
      for (const entry of ranges) {
        if (entry.start === startSeq && entry.end === endSeq && entry.seq === marker) return
      }
      rangeCache.set(sessionId, [...ranges, { start: startSeq, end: endSeq, seq: marker }])
    }

    /** Node keys hidden by a cached range (its span, or the replacement row itself). */
    function keysInRanges(uiConversation) {
      const wanted = new Set()
      for (const record of boundConversations(uiConversation)) {
        const sessionId = record?.source?.sessionId
        if (typeof sessionId !== 'string' || sessionId === '') continue
        const ranges = rangeCache.get(sessionId)
        if (Array.isArray(ranges) === false || ranges.length === 0) continue
        const seqMap = nodeSeqMap(chatSnapshotFor(uiConversation, sessionId))
        for (const [key, seq] of seqMap) {
          for (const entry of ranges) {
            if ((seq >= entry.start && seq <= entry.end) || (entry.seq !== null && seq === entry.seq)) {
              wanted.add(key)
              break
            }
          }
        }
      }
      return wanted
    }

    /**
     * Ask the host which ranges this session already shadowed. Cheap and
     * cached per session, so a reload or a rewind from another window keeps the
     * transcript consistent even for rollbacks made before keys were captured.
     */
    const rangesAttempts = new Map()
    async function refreshRanges(uiConversation, onChanged) {
      const now = Date.now()
      for (const record of boundConversations(uiConversation)) {
        const sessionId = record?.source?.sessionId
        if (typeof sessionId !== 'string' || sessionId === '' || rangeCache.has(sessionId)) continue
        const attemptedAt = rangesAttempts.get(sessionId) ?? 0
        if (now - attemptedAt < 1500) continue
        rangesAttempts.set(sessionId, now)
        try {
          const response = await fetch(RANGES_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sessionId }),
          })
          const data = await response.json()
          if (response.ok === true && data?.ok === true) {
            cacheRanges(sessionId, data.ranges)
            report('ranges', { sessionId, count: Array.isArray(data.ranges) ? data.ranges.length : -1 })
            if (typeof onChanged === 'function') onChanged()
          } else {
            report('ranges-failed', { sessionId, status: response.status, body: data })
          }
        } catch (error) {
          report('ranges-error', { sessionId, message: error instanceof Error ? error.message : String(error) })
        }
      }
    }

    /**
     * Reconcile the transcript with every remembered rollback of the sessions on
     * screen: hide the nodes inside the shadowed ranges (plus the replacement row
     * itself) and restore anything an earlier wider rule had hidden.
     * Returns how many elements ended up hidden.
     */
    let lastReconcileKeys = []

    function reconcileHidden(uiConversation) {
      const wanted = new Set()
      for (const record of boundConversations(uiConversation)) {
        const sessionId = record?.source?.sessionId
        if (typeof sessionId !== 'string' || sessionId === '') continue
        const entry = hiddenBoundary(sessionId)
        if (entry === null) continue
        const keys = entry.keys.length > 0 ? entry.keys : entry.key === null ? [] : [entry.key]
        for (const key of keys) wanted.add(key)
      }
      for (const key of keysInRanges(uiConversation)) {
        wanted.add(key)
      }
      lastReconcileKeys = [...wanted]
      let hidden = 0
      for (const { element, key } of chatNodeElements()) {
        const hide = wanted.has(key)
        if (hide) hidden += 1
        if (hide === true || element.dataset?.rollbackHidden === 'true') setHidden(element, hide)
      }
      return hidden
    }

    async function rewindSession(info, restoreFiles) {
      const response = await fetch(REWIND_ROUTE, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: info.sessionId, atSeq: info.atSeq, restoreFiles }),
      })
      let data = null
      try {
        data = await response.json()
      } catch (error) {
        data = null
      }
      if (response.ok !== true || data?.ok !== true) {
        const message =
          typeof data?.error === 'string' && data.error !== '' ? data.error : `rewind failed (${response.status})`
        throw new Error(message)
      }
      return data
    }

    /** Put the message text back into the composer of the same session. */
    async function prefillDraft(ctx, sessionId, text) {
      const input = ctx.conversation?.input
      if (input === undefined || input === null || typeof input.requestDraftInitialization !== 'function') return false
      if (typeof text !== 'string' || text.trim() === '') return false
      for (let attempt = 0; attempt < 40; attempt += 1) {
        try {
          const binding = ctx.sessions.binding?.(sessionId)
          if (binding !== undefined && binding !== null) {
            const result = input.requestDraftInitialization(binding, {
              prompt: text,
              whenDraftExists: 'replace',
            })
            if (result === 'applied' || result === 'preserved') return true
          }
        } catch (error) {
          /* the shell may not be mounted yet; retry */
        }
        await sleep(100)
      }
      return false
    }

    // ── icon & button ───────────────────────────────────────────────────────

    const SVG_NS = 'http://www.w3.org/2000/svg'

    function rewindIcon() {
      const svg = document.createElementNS(SVG_NS, 'svg')
      svg.setAttribute('viewBox', '0 0 16 16')
      svg.setAttribute('width', '16')
      svg.setAttribute('height', '16')
      svg.setAttribute('fill', 'none')
      svg.setAttribute('stroke', 'currentColor')
      svg.setAttribute('stroke-width', '1.4')
      svg.setAttribute('stroke-linecap', 'round')
      svg.setAttribute('stroke-linejoin', 'round')
      svg.setAttribute('aria-hidden', 'true')
      for (const d of ['M2.5 6.1h6.8a3.85 3.85 0 0 1 0 7.7H5.7', 'M5.2 3.1 2.1 6.1l3.1 3']) {
        const path = document.createElementNS(SVG_NS, 'path')
        path.setAttribute('d', d)
        svg.appendChild(path)
      }
      return svg
    }

    function actionsRowOf(wrapper) {
      const row = wrapper.querySelector('[data-clock="start"]')
      return row === null ? undefined : row
    }

    function buildButton(t, onClick) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'dsh-rb-btn'
      button.setAttribute('aria-label', t('action.label'))
      button.appendChild(rewindIcon())
      button.addEventListener('mousedown', (event) => event.preventDefault())
      button.addEventListener('click', onClick)
      return button
    }

    // ── dialog ──────────────────────────────────────────────────────────────

    function createDialog(t, onConfirm) {
      const overlay = document.createElement('div')
      overlay.className = 'dsh-rb-overlay'
      overlay.hidden = true

      const panel = document.createElement('div')
      panel.className = 'dsh-rb-panel'
      panel.setAttribute('role', 'dialog')
      panel.setAttribute('aria-modal', 'true')

      const header = document.createElement('div')
      header.className = 'dsh-rb-header'

      const title = document.createElement('div')
      title.className = 'dsh-rb-title'
      title.textContent = t('dialog.title')

      const closeMark = document.createElement('button')
      closeMark.type = 'button'
      closeMark.className = 'dsh-rb-close'
      closeMark.setAttribute('aria-label', t('dialog.cancel'))
      closeMark.textContent = '×'

      header.append(title, closeMark)

      const body = document.createElement('div')
      body.className = 'dsh-rb-body'
      body.textContent = t('dialog.body')

      const files = document.createElement('label')
      files.className = 'dsh-rb-check'
      const filesInput = document.createElement('input')
      filesInput.type = 'checkbox'
      filesInput.checked = true
      const filesText = document.createElement('span')
      filesText.textContent = t('dialog.filesLabel')
      files.append(filesInput, filesText)

      const error = document.createElement('div')
      error.className = 'dsh-rb-error'
      error.hidden = true

      const actions = document.createElement('div')
      actions.className = 'dsh-rb-actions'

      const cancel = document.createElement('button')
      cancel.type = 'button'
      cancel.className = 'dsh-rb-btn2'
      cancel.dataset.secondary = 'true'
      cancel.textContent = t('dialog.cancel')

      const confirm = document.createElement('button')
      confirm.type = 'button'
      confirm.className = 'dsh-rb-btn2'
      confirm.dataset.primary = 'true'
      confirm.textContent = t('dialog.confirm')

      actions.append(cancel, confirm)
      panel.append(header, body, files, error, actions)
      overlay.appendChild(panel)

      let busy = false

      const setError = (message) => {
        error.hidden = message === undefined
        error.textContent = message === undefined ? '' : message
      }

      const setBusy = (value) => {
        busy = value === true
        cancel.disabled = busy
        cancel.hidden = busy
        closeMark.disabled = busy
        confirm.disabled = busy
        confirm.textContent = busy ? t('dialog.busy') : t('dialog.confirm')
      }

      const close = () => {
        busy = false
        overlay.hidden = true
        cancel.hidden = false
        cancel.disabled = false
        closeMark.disabled = false
        confirm.disabled = false
        confirm.textContent = t('dialog.confirm')
        setError(undefined)
      }

      cancel.addEventListener('click', close)
      closeMark.addEventListener('click', close)
      overlay.addEventListener('mousedown', (event) => {
        if (event.target === overlay && !busy) close()
      })
      confirm.addEventListener('click', () => {
        if (busy) return
        setError(undefined)
        onConfirm({ restoreFiles: filesInput.checked === true, close, setError, setBusy })
      })

      return {
        overlay,
        panel,
        open() {
          busy = false
          filesInput.checked = true
          files.hidden = false
          cancel.hidden = false
          cancel.disabled = false
          closeMark.disabled = false
          confirm.disabled = false
          confirm.textContent = t('dialog.confirm')
          setError(undefined)
          overlay.hidden = false
          confirm.focus?.()
        },
        close,
      }
    }

    // ── mount ───────────────────────────────────────────────────────────────

    function createController(ctx, t) {
      const mounted = new WeakMap()
      let queued = false
      let disposed = false
      let dialog = null
      let active = null
      let busy = false

      const uiConversation = ctx.uiConversation
      const sessions = ctx.sessions

      /**
       * Rewind inside the same session: stop a running reply, shadow everything
       * past the boundary on the host, optionally revert this turn's files,
       * hide the messages locally and hand the text back to the composer.
       */
      async function rollback(info, restoreFiles) {
        busy = true
        try {
          if (info.running) {
            try {
              await sessions?.binding?.(info.sessionId)?.session?.cancel?.()
            } catch (error) {
              /* the host will refuse to shadow a live turn; report below */
            }
          }
          const data = await rewindSession(info, restoreFiles === true)
          const keys = keysFromAnchor(info.key)
          rememberHidden(info.sessionId, { atSeq: info.atSeq, key: info.key, keys })
          addRange(info.sessionId, data?.shadow?.startSeq, data?.shadow?.endSeq, data?.shadow?.seq)
          const hiddenCount = reconcileHidden(uiConversation)
          const prefilled = await prefillDraft({ conversation: ctx.conversation, sessions }, info.sessionId, info.text)
          if (typeof console === 'object' && console !== null && typeof console.info === 'function') {
            console.info(`[${NS}] rewound`, { shadow: data?.shadow, files: data?.files, hiddenCount, prefilled })
          }
          report('rewound', { shadow: data?.shadow ?? null, files: data?.files ?? null, hiddenCount, prefilled })
          return { data, prefilled, hiddenCount }
        } catch (error) {
          const message = describeError(error, t)
          if (typeof console === 'object' && console !== null && typeof console.warn === 'function') {
            console.warn(`[${NS}] rollback failed:`, error)
          }
          return { error: message }
        } finally {
          busy = false
        }
      }

      function getDialog() {
        if (dialog !== null) return dialog
        dialog = createDialog(t, ({ restoreFiles, close, setError, setBusy }) => {
          if (active === null || busy) return
          const info = active
          setBusy(true)
          void rollback(info, restoreFiles === true).then((outcome) => {
            if (outcome?.error !== undefined) {
              setBusy(false)
              setError(`${t('dialog.failed')}: ${outcome.error}`)
              return
            }
            active = null
            close()
          })
        })
        document.body.appendChild(dialog.overlay)
        return dialog
      }

      function attach(wrapper, key) {
        const info = messageInfo(uiConversation, key)
        if (info === null) return false
        const row = actionsRowOf(wrapper)
        if (row === undefined) return false
        // A hot-swapped bundle leaves the previous instance's buttons behind.
        for (const stale of row.querySelectorAll('button.dsh-rb-btn')) stale.remove()
        const button = buildButton(t, () => {
          const latest = messageInfo(uiConversation, key)
          if (latest === null || latest.atSeq === null) return
          active = { ...latest, key }
          getDialog().open(latest)
        })
        if (info.atSeq === null) {
          button.dataset.disabled = 'true'
          button.setAttribute('aria-disabled', 'true')
          button.title = t('action.disabled')
        } else {
          button.title = info.running ? t('action.runningHint') : t('action.hint')
        }
        row.appendChild(button)
        mounted.set(wrapper, { button, key })
        return true
      }

      let reportedHidden = -1
      function scan() {
        if (disposed) return
        const wrappers = document.querySelectorAll('[data-chat-node-key][data-chat-flow-kind="user"]')
        for (const wrapper of wrappers) {
          const record = mounted.get(wrapper)
          if (record !== undefined && record.button.isConnected) continue
          const key = wrapper.getAttribute('data-chat-node-key')
          if (typeof key !== 'string' || key === '') continue
          attach(wrapper, key)
        }
        refreshRanges(uiConversation, schedule)
        const hidden = reconcileHidden(uiConversation)
        if (hidden !== reportedHidden) {
          reportedHidden = hidden
          report('reconcile', { hidden, keys: lastReconcileKeys })
        }
      }

      function schedule() {
        if (queued || disposed) return
        queued = true
        const run = () => {
          queued = false
          scan()
        }
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run)
        else setTimeout(run, 16)
      }

      const observer = new MutationObserver(schedule)
      observer.observe(document.body, { childList: true, subtree: true })

      const onResize = () => schedule()
      if (typeof window === 'object' && window !== null) window.addEventListener('resize', onResize)

      scan()

      const describeDom = () => {
        try {
          return {
            nodeKeys: document.querySelectorAll('[data-chat-node-key]').length,
            userRows: document.querySelectorAll('[data-chat-node-key][data-chat-flow-kind="user"]').length,
            actionRows: document.querySelectorAll('[data-clock="start"]').length,
            mountedButtons: document.querySelectorAll('.dsh-rb-btn').length,
            hiddenNodes: document.querySelectorAll('[data-rollback-hidden="true"]').length,
            bindings: boundConversations(uiConversation).length,
            services: {
              sessions: sessions !== undefined,
              conversation: ctx.conversation !== undefined,
              uiConversation: uiConversation !== undefined,
            },
          }
        } catch (error) {
          return { error: String(error) }
        }
      }

      report('mount', describeDom())

      let diagnosticTicks = 0
      const diagnosticTimer = setInterval(() => {
        if (disposed || diagnosticTicks >= 5) {
          clearInterval(diagnosticTimer)
          return
        }
        diagnosticTicks += 1
        report('scan', describeDom())
      }, 2000)

      return {
        dispose() {
          disposed = true
          clearInterval(diagnosticTimer)
          observer.disconnect()
          if (typeof window === 'object' && window !== null) window.removeEventListener('resize', onResize)
          for (const wrapper of document.querySelectorAll('[data-chat-node-key][data-chat-flow-kind="user"]')) {
            for (const stale of wrapper.querySelectorAll('button.dsh-rb-btn')) stale.remove()
          }
          dialog?.overlay?.remove()
          dialog = null
          active = null
        },
      }
    }

    function apply(ctx) {
      report('apply', { hasBody: typeof document === 'object' && document.body !== undefined })
      ensureStyles()
      ctx.effect(() => {
        try {
          const dictionary = detectDictionary()
          const translate = (key) => dictionary[key] ?? key
          const controller = createController(ctx, translate)
          if (typeof console === 'object' && console !== null && typeof console.info === 'function') {
            console.info(`[${NS}] active`)
          }
          return () => controller.dispose()
        } catch (error) {
          report('apply-error', { message: String(error), stack: error instanceof Error ? String(error.stack) : '' })
          throw error
        }
      }, 'message-rollback: rollback button')
    }

    return {
      inject: ['sessions', 'uiConversation', 'conversation'],
      apply,
      __test: {
        NS,
        zh,
        en,
        messageTextOf,
        rollbackBoundary,
        turnNumberOfLocation,
        describeError,
        messageInfo,
        nodeSeqMap,
        keysFromAnchor,
        chatNodeElements,
        reconcileHidden,
        chatSnapshotFor,
        cacheRanges,
        clearRangesCache,
        addRange,
        keysInRanges,
        readHiddenMap,
        writeHiddenMap,
        hiddenBoundary,
        rewindSession,
        rewindBoundary: rollbackBoundary,
        prefillDraft,
      },
    }
    })()

    const promptTest = promptHalf.__test ?? {}
    const rollbackTest = rollbackHalf.__test ?? {}
    // zh / en exist in both halves, so keep both namespaces instead of
    // letting the rollback dictionary shadow the scenario labels.
    const __test = {
      ...promptTest,
      ...rollbackTest,
      zh: promptTest.zh,
      en: promptTest.en,
      rollbackZh: rollbackTest.zh,
      rollbackEn: rollbackTest.en,
    }

    return {
      __test,
      inject: Array.from(new Set([...(promptHalf.inject ?? []), ...(rollbackHalf.inject ?? [])])),
      apply(ctx) {
        promptHalf.apply(ctx)
        rollbackHalf.apply(ctx)
      },
    }
  },
})
