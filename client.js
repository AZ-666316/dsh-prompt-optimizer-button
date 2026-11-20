/* eslint-disable */
/**
 * dsh-prompt-optimizer-button — browser half (v0.4).
 *
 * Adds one sparkle button plus a scenario badge between the model selector and
 * the send button of the composer. Clicking the icon sends the current draft to
 * the host half (`POST /prompt-optimizer/rewrite`), which runs ONE model call
 * and answers `{ ok, text, scenario, diagnosis }`:
 *
 * - `text`       → written back into the draft (the rewritten prompt);
 * - `scenario`   → which rule set the model judged (paper / repo / agent / daily / english);
 * - `diagnosis`  → task type, the decision the prompt supports, and the three
 *                  self-checks, shown in a small popover instead of the draft.
 *
 * The badge next to the icon shows the detected scenario and opens the popover;
 * inside it the scenario can be pinned manually (auto / paper / repo / agent /
 * daily / english) before the next rewrite.
 *
 * Why a portal: the composer exposes `conversation.input.right` (before the model
 * selector) and `conversation.input.activity` (single-occupant microphone).
 * Neither sits between the model selector and the send button, so we register a
 * cell in `conversation.input.right` and portal the controls into the composer's
 * trailing row, right after `.standardControls` and before activity/stop/send.
 */
window.__ModuleLoader__.load({
  id: 'dsh-prompt-optimizer-button',
  factory(require) {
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
  },
});
