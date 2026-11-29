import "@ui-sdk/web/tabs";
import "@ui-sdk/web/button";
import type { UiTabsElement } from "@ui-sdk/web";
import { mount } from "@cloudflare/nimbus-docs/client";
import { notify } from "@/lib/toast";

const STORAGE_KEY = "ui-pm-tab";
const SYNC_EVENT = "nb:pm-sync";

function cloneIcon(tpl: HTMLTemplateElement | null): Node {
  return tpl ? tpl.content.cloneNode(true) : document.createTextNode("");
}

function initPackageManager(container: HTMLElement): () => void {
  const copyTpl = container.querySelector<HTMLTemplateElement>("[data-nb-pm-icon-copy]");
  const checkTpl = container.querySelector<HTMLTemplateElement>("[data-nb-pm-icon-check]");
  const failTpl = container.querySelector<HTMLTemplateElement>("[data-nb-pm-icon-fail]");
  const tabs = container.querySelector<UiTabsElement>("ui-tabs[data-nb-pm-tabs]");
  if (!tabs) return () => {};

  let syncing = false;
  const applyValue = (value: string | null) => {
    if (!value || tabs.value === value) return;
    const hasMatch = Array.from(tabs.querySelectorAll("ui-tabs-tab")).some(
      (t) => t.getAttribute("value") === value,
    );
    if (!hasMatch) return;
    syncing = true;
    tabs.value = value;
    syncing = false;
  };

  void customElements.whenDefined("ui-tabs").then(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) applyValue(saved);
    } catch {}
  });

  const onValueChange = (event: Event) => {
    if (syncing) return;
    const { value } = (event as CustomEvent<{ value: string | null }>).detail;
    if (!value) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, value);
    } catch {}
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { value, source: tabs } }));
  };

  const onSync = (event: Event) => {
    const detail = (event as CustomEvent<{ value: string; source: Element }>).detail;
    if (detail.source === tabs) return;
    applyValue(detail.value);
  };

  tabs.addEventListener("valuechange", onValueChange);
  window.addEventListener(SYNC_EVENT, onSync);

  const copyHandlers: Array<{ el: Element; handler: () => void; timer?: number }> = [];

  container.querySelectorAll<HTMLButtonElement>("[data-nb-pm-copy]").forEach((btn) => {
    const uiButton = btn.closest("ui-button") ?? btn;
    const mgr = btn.dataset.nbMgr ?? "";
    const defaultLabel = mgr ? `复制 ${mgr} 安装命令` : "复制到剪贴板";
    const handlerInfo: { el: Element; handler: () => void; timer?: number } = {
      el: uiButton,
      handler: async () => {
        let copied = true;
        try {
          await navigator.clipboard.writeText(btn.dataset.nbCommand ?? "");
        } catch {
          copied = false;
        }
        btn.replaceChildren(cloneIcon(copied ? checkTpl : (failTpl ?? copyTpl)));
        btn.setAttribute("aria-label", copied ? "已复制" : "复制失败");
        if (copied) notify("已复制安装命令", btn.dataset.nbCommand);
        if (handlerInfo.timer) window.clearTimeout(handlerInfo.timer);
        handlerInfo.timer = window.setTimeout(() => {
          btn.replaceChildren(cloneIcon(copyTpl));
          btn.setAttribute("aria-label", defaultLabel);
        }, 1500);
      },
    };
    uiButton.addEventListener("action", handlerInfo.handler);
    copyHandlers.push(handlerInfo);
  });

  return () => {
    tabs.removeEventListener("valuechange", onValueChange);
    window.removeEventListener(SYNC_EVENT, onSync);
    copyHandlers.forEach(({ el, handler, timer }) => {
      el.removeEventListener("action", handler);
      if (timer) window.clearTimeout(timer);
    });
  };
}

mount("[data-nb-pm]", initPackageManager);
