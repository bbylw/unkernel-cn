import "@ui-sdk/web/tabs";
import type { UiTabsElement } from "@ui-sdk/web";
import { mount } from "@cloudflare/nimbus-docs/client";

const SYNC_EVENT = "nb:tabs-sync";

function initTabContainer(el: HTMLElement): () => void {
  const tabs = el as UiTabsElement;
  const syncKey = tabs.dataset.nbSyncKey;
  const tablist = tabs.querySelector<HTMLElement>(":scope > [data-nb-tabs-list]");
  const indicator = tablist?.querySelector<HTMLElement>("[data-nb-tabs-indicator]") ?? null;
  let syncing = false;

  const updateIndicator = () => {
    if (!tablist || !indicator) return;
    const active = tablist.querySelector<HTMLElement>("ui-tabs-tab[data-selected]");
    if (!active) {
      indicator.style.width = "0px";
      return;
    }
    const target = active.querySelector<HTMLElement>("button") ?? active;
    const listRect = tablist.getBoundingClientRect();
    const tabRect = target.getBoundingClientRect();
    indicator.style.left = `${tabRect.left - listRect.left + tablist.scrollLeft}px`;
    indicator.style.width = `${tabRect.width}px`;

    if (tabRect.left < listRect.left) {
      tablist.scrollLeft += tabRect.left - listRect.left;
    } else if (tabRect.right > listRect.right) {
      tablist.scrollLeft += tabRect.right - listRect.right;
    }
  };

  const markOverflow = () => {
    if (!tablist) return;
    const max = tablist.scrollWidth - tablist.clientWidth;
    const scrolled = Math.abs(tablist.scrollLeft);
    const start = scrolled > 1;
    const end = scrolled < max - 1;
    const state = start && end ? "both" : start ? "start" : end ? "end" : null;
    if (state) tablist.dataset.overflow = state;
    else delete tablist.dataset.overflow;
  };

  const applySyncedValue = (value: string | null) => {
    if (!value || tabs.value === value) return;
    const hasMatch = Array.from(tabs.querySelectorAll("ui-tabs-tab")).some(
      (t) => t.getAttribute("value") === value && t.closest("[data-nb-tabs]") === tabs,
    );
    if (!hasMatch) return;
    syncing = true;
    tabs.value = value;
    syncing = false;
    requestAnimationFrame(updateIndicator);
  };

  void customElements.whenDefined("ui-tabs").then(() => {
    if (syncKey) {
      try {
        const saved = localStorage.getItem(`ui-synced-tabs__${syncKey}`);
        if (saved) applySyncedValue(saved);
      } catch {}
    }
    requestAnimationFrame(() => {
      updateIndicator();
      markOverflow();
    });
  });

  const onValueChange = (event: Event) => {
    const { value } = (event as CustomEvent<{ value: string | null }>).detail;
    requestAnimationFrame(updateIndicator);
    if (syncing || !syncKey || !value) return;
    try {
      localStorage.setItem(`ui-synced-tabs__${syncKey}`, value);
    } catch {}
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { syncKey, value, source: tabs } }));
  };

  const onSyncEvent = (event: Event) => {
    const detail = (event as CustomEvent<{ syncKey: string; value: string; source: Element }>).detail;
    if (detail.syncKey !== syncKey || detail.source === tabs) return;
    applySyncedValue(detail.value);
  };

  const resize = tablist && typeof ResizeObserver !== "undefined"
    ? new ResizeObserver(() => {
        markOverflow();
        updateIndicator();
      })
    : null;
  if (tablist && resize) resize.observe(tablist);
  tablist?.addEventListener("scroll", markOverflow, { passive: true });
  tabs.addEventListener("valuechange", onValueChange);
  if (syncKey) window.addEventListener(SYNC_EVENT, onSyncEvent);

  return () => {
    resize?.disconnect();
    tablist?.removeEventListener("scroll", markOverflow);
    tabs.removeEventListener("valuechange", onValueChange);
    if (syncKey) window.removeEventListener(SYNC_EVENT, onSyncEvent);
  };
}

mount("[data-nb-tabs]", initTabContainer);
