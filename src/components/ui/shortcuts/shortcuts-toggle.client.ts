import "@ui-sdk/web/switch";
import type { UiSwitchElement } from "@ui-sdk/web";
import {
  mount,
  SHORTCUTS_CHANGE,
  setSingleKeyShortcutsEnabled,
  singleKeyShortcutsEnabled,
  syncShortcutHints,
} from "@cloudflare/nimbus-docs/client";

mount("[data-nb-shortcuts-toggle]", (label) => {
  const sw = label.querySelector<UiSwitchElement>("ui-switch");
  if (!sw) return () => {};

  let syncing = false;
  const sync = () => {
    const enabled = singleKeyShortcutsEnabled();
    if (sw.checked !== enabled) {
      syncing = true;
      sw.checked = enabled;
      syncing = false;
    }
  };

  void customElements.whenDefined("ui-switch").then(() => {
    sync();
    syncShortcutHints();
  });

  const onCheckedChange = (event: Event) => {
    if (syncing) return;
    const checked = (event as CustomEvent<{ value: boolean }>).detail.value;
    setSingleKeyShortcutsEnabled(checked);
  };

  sw.addEventListener("checkedchange", onCheckedChange);
  document.addEventListener(SHORTCUTS_CHANGE, sync);
  return () => {
    sw.removeEventListener("checkedchange", onCheckedChange);
    document.removeEventListener(SHORTCUTS_CHANGE, sync);
  };
});
