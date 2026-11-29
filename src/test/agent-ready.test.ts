import { beforeAll, describe, expect, test } from "vitest";
import "@ui-sdk/web/button";
import "@ui-sdk/web/toggle";
import "@ui-sdk/web/switch";
import "@ui-sdk/web/tabs";
import "@ui-sdk/web/select";
import "@ui-sdk/web/input";
import "@ui-sdk/web/dialog";
import "@ui-sdk/web/command";
import "@ui-sdk/web/drawer";
import "@ui-sdk/web/toast";
import "@ui-sdk/web/accordion";
import { createAgent, registerTools } from "@ui-sdk/web/agent";
import type { UiAccordionElement, UiInputElement, UiSelectElement, UiSwitchElement, UiTabsElement, UiToggleElement } from "@ui-sdk/web";

const tick = () => new Promise((r) => setTimeout(r, 0));
const agent = createAgent();

beforeAll(async () => {
  await Promise.all([
    customElements.whenDefined("ui-button"),
    customElements.whenDefined("ui-toggle"),
    customElements.whenDefined("ui-switch"),
    customElements.whenDefined("ui-tabs"),
    customElements.whenDefined("ui-select"),
    customElements.whenDefined("ui-input"),
    customElements.whenDefined("ui-dialog"),
    customElements.whenDefined("ui-command"),
    customElements.whenDefined("ui-drawer"),
    customElements.whenDefined("ui-toast-region"),
    customElements.whenDefined("ui-accordion"),
  ]);
});

describe("agent-ready interface", () => {
  test("an agent can find and operate every control by name", async () => {
    document.body.innerHTML = `
      <ui-button>
        <button type="button">打开搜索</button>
      </ui-button>

      <ui-dialog keep-mounted>
        <ui-dialog-backdrop hidden></ui-dialog-backdrop>
        <ui-dialog-content hidden>
          <ui-dialog-title class="sr-only">搜索文档</ui-dialog-title>
          <ui-command>
            <ui-command-input><input aria-label="搜索关键词" /></ui-command-input>
            <ui-command-list hidden></ui-command-list>
          </ui-command>
          <ui-dialog-close><button type="button" aria-label="关闭搜索">Esc</button></ui-dialog-close>
        </ui-dialog-content>
      </ui-dialog>

      <ui-toggle>
        <button type="button" aria-label="深色模式">
          <ui-toggle-icon></ui-toggle-icon>
        </button>
      </ui-toggle>

      <ui-button>
        <button type="button" aria-label="复制命令 npx unkernel">复制</button>
      </ui-button>

      <label>
        <ui-switch default-checked>
          <ui-switch-thumb></ui-switch-thumb>
        </ui-switch>
        <span>单键快捷键</span>
      </label>

      <ui-tabs default-value="npm">
        <ui-tabs-list aria-label="包管理器">
          <ui-tabs-tab value="npm"><button type="button">npm</button></ui-tabs-tab>
          <ui-tabs-tab value="pnpm"><button type="button">pnpm</button></ui-tabs-tab>
        </ui-tabs-list>
        <ui-tabs-panel value="npm">npm add unkernel</ui-tabs-panel>
        <ui-tabs-panel value="pnpm" hidden>pnpm add unkernel</ui-tabs-panel>
      </ui-tabs>

      <ui-tabs default-value="Node">
        <ui-tabs-list aria-label="运行环境">
          <ui-tabs-tab value="Node"><button type="button">Node</button></ui-tabs-tab>
          <ui-tabs-tab value="浏览器"><button type="button">浏览器</button></ui-tabs-tab>
        </ui-tabs-list>
        <ui-tabs-panel value="Node">Node</ui-tabs-panel>
        <ui-tabs-panel value="浏览器" hidden>浏览器</ui-tabs-panel>
      </ui-tabs>

      <ui-select default-value="_top">
        <ui-select-label class="sr-only">跳到章节</ui-select-label>
        <ui-select-trigger>
          <button type="button"><ui-select-value></ui-select-value></button>
        </ui-select-trigger>
        <ui-select-content hidden>
          <ui-select-item value="_top">本页导航</ui-select-item>
          <ui-select-item value="install">安装</ui-select-item>
        </ui-select-content>
      </ui-select>

      <ui-input-group>
        <ui-input><input type="text" aria-label="筛选导航" /></ui-input>
        <ui-input-clear><button type="button" aria-label="清空导航筛选">×</button></ui-input-clear>
      </ui-input-group>

      <ui-button>
        <button type="button">复制页面</button>
      </ui-button>
    `;
    await tick();

    const components = agent
      .snapshot()
      .filter(
        (entry) =>
          !entry.offPage &&
          entry.component !== "more" &&
          entry.component !== "closed",
      );
    for (const entry of components) {
      expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy();
    }

    const labels = components.map((entry) => entry.label);
    for (const expected of [
      "打开搜索",
      "搜索文档",
      "深色模式",
      "复制命令 npx unkernel",
      "单键快捷键",
      "包管理器",
      "运行环境",
      "跳到章节",
      "筛选导航",
      "复制页面",
    ]) {
      expect(labels, `${expected} is missing from snapshot`).toContain(expected);
    }

    let copyTriggered = false;
    document
      .querySelector('button[aria-label="复制命令 npx unkernel"]')!
      .closest("ui-button")!
      .addEventListener("action", () => {
        copyTriggered = true;
      });

    const result = await agent.act({
      steps: [
        { ref: "深色模式", action: "toggle" },
        { ref: "单键快捷键", action: "toggle" },
        { ref: "包管理器", action: "setValue", args: ["pnpm"] },
        { ref: "运行环境", action: "setValue", args: ["浏览器"] },
        { ref: "跳到章节", action: "setValue", args: ["安装"] },
        { ref: "筛选导航", action: "setValue", args: ["network"] },
        { ref: "复制命令 npx unkernel", action: "press" },
      ],
    });

    expect(result.ok, result.error?.message).toBe(true);
    expect(document.querySelector<UiToggleElement>("ui-toggle")!.pressed).toBe(true);
    expect(document.querySelector<UiSwitchElement>("ui-switch")!.checked).toBe(false);
    expect(document.querySelectorAll<UiTabsElement>("ui-tabs")[0].value).toBe("pnpm");
    expect(document.querySelectorAll<UiTabsElement>("ui-tabs")[1].value).toBe("浏览器");
    expect(document.querySelector<UiSelectElement>("ui-select")!.value).toBe("install");
    expect(document.querySelector<UiInputElement>("ui-input")!.value).toBe("network");
    expect(copyTriggered).toBe(true);
  });

  test("WebMCP registerTools exposes snapshot, act, and query", async () => {
    const tools = new Map<string, { execute: (input: object) => unknown }>();
    Object.assign(document, {
      modelContext: {
        registerTool: async (tool: { name: string; execute: (input: object) => unknown }) => {
          tools.set(tool.name, tool);
        },
      },
    });

    const unregister = registerTools(agent, { allow: () => true });
    expect(tools.has("snapshot")).toBe(true);
    expect(tools.has("act")).toBe(true);
    expect(tools.has("query")).toBe(true);
    expect(await tools.get("snapshot")!.execute({})).toBeInstanceOf(Array);
    unregister();
  });

  test("an agent can operate all new landing-page tabs, copy buttons, and FAQ accordion", async () => {
    document.body.innerHTML = `
      <ui-tabs default-value="alpine">
        <ui-tabs-list aria-label="终端场景示例">
          <ui-tabs-tab value="alpine"><button type="button">Alpine 启动</button></ui-tabs-tab>
          <ui-tabs-tab value="gpu"><button type="button">GPU &amp; Wayland</button></ui-tabs-tab>
        </ui-tabs-list>
        <ui-tabs-panel value="alpine">Alpine</ui-tabs-panel>
        <ui-tabs-panel value="gpu" hidden>GPU</ui-tabs-panel>
      </ui-tabs>

      <ui-tabs default-value="syscalls">
        <ui-tabs-list aria-label="性能与对比视图">
          <ui-tabs-tab value="syscalls"><button type="button">系统调用 &amp; fork</button></ui-tabs-tab>
          <ui-tabs-tab value="jit"><button type="button">Wasm JIT &amp; 密码加速</button></ui-tabs-tab>
        </ui-tabs-list>
        <ui-tabs-panel value="syscalls">Syscalls</ui-tabs-panel>
        <ui-tabs-panel value="jit" hidden>JIT</ui-tabs-panel>
      </ui-tabs>

      <ui-tabs default-value="boot">
        <ui-tabs-list aria-label="SDK 代码示例">
          <ui-tabs-tab value="boot"><button type="button">启动</button></ui-tabs-tab>
          <ui-tabs-tab value="ipc"><button type="button">vsock &amp; shm</button></ui-tabs-tab>
        </ui-tabs-list>
        <ui-button><button type="button" aria-label="复制 SDK 代码">复制</button></ui-button>
        <ui-tabs-panel value="boot">boot</ui-tabs-panel>
        <ui-tabs-panel value="ipc" hidden>ipc</ui-tabs-panel>
      </ui-tabs>

      <ui-tabs default-value="alpine">
        <ui-tabs-list aria-label="CLI 命令预设">
          <ui-tabs-tab value="alpine"><button type="button">Alpine</button></ui-tabs-tab>
          <ui-tabs-tab value="debian"><button type="button">Debian 13</button></ui-tabs-tab>
        </ui-tabs-list>
        <ui-button><button type="button" aria-label="复制 CLI 命令">复制</button></ui-button>
        <ui-tabs-panel value="alpine">npx unkernel</ui-tabs-panel>
        <ui-tabs-panel value="debian" hidden>npx unkernel --distro debian</ui-tabs-panel>
      </ui-tabs>

      <ui-accordion default-value="why-aarch64" aria-label="技术问答与工程边界">
        <ui-accordion-item value="why-aarch64">
          <ui-accordion-header><h3><ui-accordion-trigger><button type="button">为什么内核编译为 wasm</button></ui-accordion-trigger></h3></ui-accordion-header>
          <ui-accordion-panel>原因</ui-accordion-panel>
        </ui-accordion-item>
        <ui-accordion-item value="why-jspi">
          <ui-accordion-header><h3><ui-accordion-trigger><button type="button">为什么需要 JSPI</button></ui-accordion-trigger></h3></ui-accordion-header>
          <ui-accordion-panel hidden>JSPI</ui-accordion-panel>
        </ui-accordion-item>
      </ui-accordion>

      <ui-button><button type="button" aria-label="重播终端输出">重播</button></ui-button>

      <ui-tabs default-value="log">
        <ui-tabs-list aria-label="刻度模式">
          <ui-tabs-tab value="log"><button type="button">对数刻度</button></ui-tabs-tab>
          <ui-tabs-tab value="linear"><button type="button">线性比例</button></ui-tabs-tab>
        </ui-tabs-list>
      </ui-tabs>

      <ui-tabs default-value="webgl2">
        <ui-tabs-list aria-label="图形渲染管线演示">
          <ui-tabs-tab value="webgl2"><button type="button">WebGL2 · virtio-gpu</button></ui-tabs-tab>
          <ui-tabs-tab value="webgpu"><button type="button">WebGPU · Vulkan 1.2</button></ui-tabs-tab>
        </ui-tabs-list>
        <ui-tabs-panel value="webgl2">gl</ui-tabs-panel>
        <ui-tabs-panel value="webgpu" hidden>gpu</ui-tabs-panel>
      </ui-tabs>

      <ui-tabs default-value="4">
        <ui-tabs-list aria-label="启动器核数">
          <ui-tabs-tab value="1"><button type="button">1 核</button></ui-tabs-tab>
          <ui-tabs-tab value="4"><button type="button">4 核</button></ui-tabs-tab>
        </ui-tabs-list>
      </ui-tabs>

      <ui-tabs default-value="512">
        <ui-tabs-list aria-label="启动器内存">
          <ui-tabs-tab value="512"><button type="button">512 MiB</button></ui-tabs-tab>
          <ui-tabs-tab value="1024"><button type="button">1024 MiB</button></ui-tabs-tab>
        </ui-tabs-list>
      </ui-tabs>

      <label><ui-switch default-checked><ui-switch-thumb></ui-switch-thumb></ui-switch><span>客户机网络</span></label>
      <label><ui-switch default-checked><ui-switch-thumb></ui-switch-thumb></ui-switch><span>持久数据盘</span></label>
      <ui-button><button type="button" aria-label="复制启动链接">复制链接</button></ui-button>
    `;
    await tick();

    const labels = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more" && entry.component !== "closed")
      .map((entry) => entry.label);

    for (const expected of [
      "终端场景示例",
      "重播终端输出",
      "性能与对比视图",
      "刻度模式",
      "图形渲染管线演示",
      "启动器核数",
      "启动器内存",
      "客户机网络",
      "持久数据盘",
      "复制启动链接",
      "SDK 代码示例",
      "复制 SDK 代码",
      "CLI 命令预设",
      "复制 CLI 命令",
      "技术问答与工程边界",
    ]) {
      expect(labels, `${expected} missing from landing snapshot`).toContain(expected);
    }

    const res = await agent.act({
      steps: [
        { ref: "终端场景示例", action: "setValue", args: ["GPU & Wayland"] },
        { ref: "性能与对比视图", action: "setValue", args: ["Wasm JIT & 密码加速"] },
        { ref: "刻度模式", action: "setValue", args: ["线性比例"] },
        { ref: "图形渲染管线演示", action: "setValue", args: ["WebGPU · Vulkan 1.2"] },
        { ref: "启动器核数", action: "setValue", args: ["1 核"] },
        { ref: "启动器内存", action: "setValue", args: ["1024 MiB"] },
        { ref: "客户机网络", action: "toggle" },
        { ref: "SDK 代码示例", action: "setValue", args: ["vsock & shm"] },
        { ref: "CLI 命令预设", action: "setValue", args: ["Debian 13"] },
        { ref: "技术问答与工程边界", action: "toggle", args: ["why-jspi"] },
      ],
    });

    expect(res.ok, res.error?.message).toBe(true);
    const tabs = document.querySelectorAll<UiTabsElement>("ui-tabs");
    expect(tabs[0].value).toBe("gpu");
    expect(tabs[1].value).toBe("jit");
    expect(tabs[2].value).toBe("ipc");
    expect(tabs[3].value).toBe("debian");
    expect(document.querySelector<UiAccordionElement>("ui-accordion")!.value).toContain("why-jspi");
  });
});
