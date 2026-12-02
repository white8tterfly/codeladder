# Spec-Driven Development（SDD）约定

> 生效日期：2026-12-01
> 适用范围：CodeLadder（本仓库）
> 状态：生效中

从本日期起，本仓库的功能开发、重构和跨模块改动都按 SDD 流程执行：**先有 spec，再有实现；行为以 spec 为准，代码与测试向 spec 对齐。**

---

## 1. 目录约定

```
specs/
  README.md                 # 本文件：SDD 流程与硬规则
  project/
    spec.md                 # L0：整个工程的总体 Spec（全局约束）
  <feature-slug>/
    spec.md                 # L1：模块 Spec（需求、验收标准、设计约束、边界）
    tasks.md                # 推荐：执行任务清单，任务必须映射到需求 ID
```

- `project/spec.md` 是 L0 工程总纲，约束整个仓库；模块 Spec 必须服从它。
- 一个功能一个 L1 目录，目录名使用小写短横线（如 `call-flow`）。
- `spec.md` 是唯一需求真源；issue、聊天记录、临时笔记都不能替代它。
- 已有 spec 的行为发生变化时，先改 spec，再改代码。

## 2. 工作流

1. **Draft**：编写 `spec.md`，明确背景、范围、需求 ID、验收标准、非目标。
2. **Approved**：需求方确认后冻结本版 spec；此时才进入实现。
3. **Implementing**：拆 `tasks.md`，每个任务标注对应的需求 ID（如 `CF-04`）。
4. **Verify**：按 spec 的验收清单逐项核对，记录验证命令与结果。
5. **Implemented**：全部验收项通过后更新 spec 状态；未覆盖项必须写成已知限制或后续项。
6. **Change**：后续行为变更回到第 1 步；不允许"代码先改、spec 后补"。

## 3. 硬规则

- **每个可验收需求必须有稳定 ID**（如 `CF-06`），实现、测试、任务都引用该 ID。
- **验收标准必须可核对**：给出输入、操作、可观察结果；禁止"体验流畅""基本可用"这类不可验证表述。
- **明确非目标**：写清本次不做什么，避免实现过程中范围漂移。
- **确定性优先**：结构、行号、调用关系必须来自 AST；模型只负责语义文案，不得用来编造结构。
- **行为变化必须同步 spec**：包括交互、消息协议、数据契约、配置项和错误降级。
- **未知即限制**：无法可靠支持的场景写入"已知限制"，不得静默猜测后当成确定事实展示。

## 4. 状态机

`draft` → `approved` → `implementing` → `implemented`

废弃的 spec 标记为 `superseded`，并注明替代它的 spec。

## 5. 当前 Spec 索引

| Spec | 层级 | 状态 | 说明 |
| --- | --- | --- | --- |
| [project/spec.md](project/spec.md) | L0 | implemented baseline | 整个工程的定位、架构、数据契约、非功能约束与验收口径 |
| [call-flow/spec.md](call-flow/spec.md) | L1 | implemented | 基于函数调用栈的调用流程图、节点跳转与源代码关联 |
