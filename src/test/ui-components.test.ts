import { beforeAll, describe, expect, test, vi } from "vitest";
vi.mock("@/components/ui/search/providers/pagefind", () => ({
  provider: { search: async () => [] },
}));
import "@ui-sdk/web/button";
import "@ui-sdk/web/toggle";
import "@ui-sdk/web/switch";
import "@ui-sdk/web/tabs";
import "@ui-sdk/web/collapsible";
import "@ui-sdk/web/select";
import "@ui-sdk/web/input";
import "@ui-sdk/web/dialog";
import "@ui-sdk/web/command";
import "@ui-sdk/web/drawer";
import "@ui-sdk/web/toast";
import type {
  UiCommandElement,
  UiDialogElement,
  UiDrawerElement,
  UiInputElement,
  UiSelectElement,
  UiSwitchElement,
  UiTabsElement,
  UiToggleElement,
} from "@ui-sdk/web";
import { initSearch } from "@/components/ui/search/search.client";
import { notify } from "@/lib/toast";

const tick = () => new Promise((r) => setTimeout(r, 0));

beforeAll(async () => {
  await Promise.all([
    customElements.whenDefined("ui-button"),
    customElements.whenDefined("ui-toggle"),
    customElements.whenDefined("ui-switch"),
    customElements.whenDefined("ui-tabs"),
    customElements.whenDefined("ui-collapsible"),
    customElements.whenDefined("ui-select"),
    customElements.whenDefined("ui-input"),
    customElements.whenDefined("ui-dialog"),
    customElements.whenDefined("ui-command"),
    customElements.whenDefined("ui-drawer"),
    customElements.whenDefined("ui-toast-region"),
  ]);
});

describe("@ui-sdk/web component integrations", () => {
  test("ThemeToggle toggles pressed state and emits pressedchange", async () => {
    document.body.innerHTML = `
      <ui-toggle data-nb-theme-toggle>
        <button type="button" aria-label="深色模式">
          <ui-toggle-icon></ui-toggle-icon>
        </button>
      </ui-toggle>
    `;
    await tick();

    const toggle = document.querySelector<UiToggleElement>("ui-toggle")!;
    const btn = toggle.querySelector("button")!;
    const events: boolean[] = [];
    toggle.addEventListener("pressedchange", (e) => {
      events.push((e as unknown as CustomEvent<{ value: boolean }>).detail.value);
    });

    btn.click();
    await tick();
    expect(toggle.pressed).toBe(true);
    expect(events).toEqual([true]);

    btn.click();
    await tick();
    expect(toggle.pressed).toBe(false);
    expect(events).toEqual([true, false]);
  });

  test("Switch flips on Space key and emits checkedchange", async () => {
    document.body.innerHTML = `
      <label>
        <ui-switch default-checked>
          <ui-switch-thumb></ui-switch-thumb>
        </ui-switch>
        <span>单键快捷键</span>
      </label>
    `;
    await tick();

    const sw = document.querySelector<UiSwitchElement>("ui-switch")!;
    expect(sw.checked).toBe(true);

    const changes: boolean[] = [];
    sw.addEventListener("checkedchange", (e) => {
      changes.push((e as unknown as CustomEvent<{ value: boolean }>).detail.value);
    });

    sw.focus();
    sw.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
    sw.dispatchEvent(new KeyboardEvent("keyup", { key: " ", bubbles: true, cancelable: true }));
    await tick();

    expect(sw.checked).toBe(false);
    expect(changes).toEqual([false]);
  });

  test("Tabs switches panels via ArrowRight and click", async () => {
    document.body.innerHTML = `
      <ui-tabs default-value="Node">
        <ui-tabs-list aria-label="运行环境">
          <ui-tabs-tab value="Node"><button type="button">Node</button></ui-tabs-tab>
          <ui-tabs-tab value="浏览器"><button type="button">浏览器</button></ui-tabs-tab>
        </ui-tabs-list>
        <ui-tabs-panel value="Node">Node content</ui-tabs-panel>
        <ui-tabs-panel value="浏览器" hidden>Browser content</ui-tabs-panel>
      </ui-tabs>
    `;
    await tick();

    const tabs = document.querySelector<UiTabsElement>("ui-tabs")!;
    const buttons = tabs.querySelectorAll("button");
    const panels = tabs.querySelectorAll("ui-tabs-panel");

    expect(tabs.value).toBe("Node");
    expect(panels[0].hidden).toBe(false);
    expect(panels[1].hidden).toBe(true);

    buttons[0].focus();
    buttons[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
    await tick();

    expect(tabs.value).toBe("浏览器");
    expect(panels[0].hidden).toBe(true);
    expect(panels[1].hidden).toBe(false);
  });

  test("Collapsible opens and closes on trigger click", async () => {
    document.body.innerHTML = `
      <ui-collapsible>
        <ui-collapsible-trigger><button type="button">展开详情</button></ui-collapsible-trigger>
        <ui-collapsible-panel hidden>隐藏内容</ui-collapsible-panel>
      </ui-collapsible>
    `;
    await tick();

    const btn = document.querySelector("ui-collapsible-trigger button") as HTMLButtonElement;
    const panel = document.querySelector("ui-collapsible-panel") as HTMLElement;
    expect(panel.hidden).toBe(true);

    btn.click();
    await tick();
    expect(panel.hidden).toBe(false);

    btn.click();
    await tick();
    expect(panel.hidden).toBe(true);
  });

  test("MobileTOC Select updates value and emits valuechange", async () => {
    document.body.innerHTML = `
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
    `;
    await tick();

    const select = document.querySelector<UiSelectElement>("ui-select")!;
    const changed: Array<string | null> = [];
    select.addEventListener("valuechange", (e) => {
      changed.push((e as CustomEvent<{ value: string | null }>).detail.value);
    });

    const trigger = select.querySelector<HTMLButtonElement>("ui-select-trigger button")!;
    trigger.click();
    await tick();
    const installItem = select.querySelector<HTMLElement>('ui-select-item[value="install"]')!;
    installItem.click();
    await tick();
    expect(select.value).toBe("install");
    expect(changed).toEqual(["install"]);
  });

  test("SidebarFilter Input clears via ui-input-clear", async () => {
    document.body.innerHTML = `
      <ui-input-group>
        <ui-input><input type="text" aria-label="筛选导航" /></ui-input>
        <ui-input-clear><button type="button" aria-label="清空导航筛选">×</button></ui-input-clear>
      </ui-input-group>
    `;
    await tick();

    const uiInput = document.querySelector<UiInputElement>("ui-input")!;
    const input = uiInput.querySelector("input")!;
    const clearBtn = document.querySelector<HTMLButtonElement>("ui-input-clear button")!;

    input.value = "network";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
    expect(uiInput.value).toBe("network");

    clearBtn.click();
    await tick();
    expect(uiInput.value).toBe("");
    expect(input.value).toBe("");
  });

  test("SearchDialog searches via provider and runs action", async () => {
    document.body.innerHTML = `
      <ui-dialog keep-mounted>
        <ui-dialog-backdrop hidden></ui-dialog-backdrop>
        <ui-dialog-content hidden>
          <ui-dialog-title class="sr-only">搜索文档</ui-dialog-title>
          <ui-command>
            <ui-command-input><input aria-label="搜索关键词" /></ui-command-input>
            <p data-search-empty>输入关键词开始搜索…</p>
            <ui-command-list data-search-results hidden></ui-command-list>
          </ui-command>
        </ui-dialog-content>
      </ui-dialog>
    `;
    await tick();

    const dialog = document.querySelector<UiDialogElement>("ui-dialog")!;
    const command = document.querySelector<UiCommandElement>("ui-command")!;
    const input = document.querySelector<HTMLInputElement>("input")!;
    const resultsContainer = document.querySelector<HTMLElement>("[data-search-results]")!;
    const emptyState = document.querySelector<HTMLElement>("[data-search-empty]")!;
    const onNavigate = vi.fn();

    const instance = initSearch({
      command,
      input,
      resultsContainer,
      emptyState,
      provider: {
        search: async () => [{ title: "网络", url: "/sdk/network/", snippet: "TCP/IP" }],
      },
      onNavigate,
    });

    dialog.open = true;
    await tick();

    input.value = "network";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 200));

    const items = resultsContainer.querySelectorAll("ui-command-item");
    expect(items.length).toBe(1);
    (items[0] as HTMLElement).click();
    await tick();

    expect(onNavigate).toHaveBeenCalledWith("/sdk/network/");
    instance.destroy();
  });

  test("MobileDrawer opens and closes", async () => {
    document.body.innerHTML = `
      <ui-drawer side="start">
        <ui-drawer-backdrop hidden></ui-drawer-backdrop>
        <ui-drawer-content hidden>
          <ui-drawer-title>站点导航</ui-drawer-title>
          <ui-drawer-close><button type="button" aria-label="关闭目录导航">×</button></ui-drawer-close>
        </ui-drawer-content>
      </ui-drawer>
    `;
    await tick();

    const drawer = document.querySelector<UiDrawerElement>("ui-drawer")!;
    const content = drawer.querySelector<HTMLElement>("ui-drawer-content")!;
    expect(content.hidden).toBe(true);

    drawer.open = true;
    await tick();
    expect(drawer.open).toBe(true);
    expect(content.hidden).toBe(false);

    drawer.querySelector<HTMLButtonElement>("ui-drawer-close button")!.click();
    await tick();
    expect(drawer.open).toBe(false);
  });

  test("ToastRegion displays toast notifications", async () => {
    document.body.innerHTML = `
      <ui-toast-region>
        <template>
          <ui-toast>
            <ui-toast-title></ui-toast-title>
            <ui-toast-description></ui-toast-description>
          </ui-toast>
        </template>
      </ui-toast-region>
    `;
    await tick();

    notify("已复制命令", "npx unkernel");
    await tick();

    const title = document.querySelector("ui-toast-title");
    const desc = document.querySelector("ui-toast-description");
    expect(title?.textContent).toBe("已复制命令");
    expect(desc?.textContent).toBe("npx unkernel");
  });
});
