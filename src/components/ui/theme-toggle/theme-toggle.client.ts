import "@ui-sdk/web/toggle";
import type { UiToggleElement } from "@ui-sdk/web";
import { mount } from "@cloudflare/nimbus-docs/client";

declare global {
  interface Window {
    __nbApplyTheme?: (mode?: "light" | "dark") => void;
  }
}

function initThemeToggle(el: HTMLElement): () => void {
  const toggle = el as UiToggleElement;
  let syncing = false;

  const syncFromDocument = () => {
    const isDark = document.documentElement.getAttribute("data-mode") === "dark";
    if (toggle.pressed !== isDark) {
      syncing = true;
      toggle.pressed = isDark;
      syncing = false;
    }
  };

  void customElements.whenDefined("ui-toggle").then(syncFromDocument);

  const onPressedChange = (event: Event) => {
    if (syncing) return;
    const pressed = (event as CustomEvent<{ value: boolean }>).detail.value;
    const mode = pressed ? "dark" : "light";
    try {
      localStorage.setItem("ui-mode", mode);
      window.__nbApplyTheme?.();
    } catch {
      window.__nbApplyTheme?.(mode);
    }
  };

  const observer = new MutationObserver(syncFromDocument);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-mode"],
  });

  toggle.addEventListener("pressedchange", onPressedChange);
  return () => {
    observer.disconnect();
    toggle.removeEventListener("pressedchange", onPressedChange);
  };
}

mount("ui-toggle[data-nb-theme-toggle]", initThemeToggle);
