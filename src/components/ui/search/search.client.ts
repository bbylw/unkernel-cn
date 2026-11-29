import "@ui-sdk/web/dialog";
import "@ui-sdk/web/command";
import "@ui-sdk/web/button";
import type { UiCommandElement, UiDialogElement } from "@ui-sdk/web";
import { mount, onShortcut } from "@cloudflare/nimbus-docs/client";
import { shortcuts } from "@/lib/shortcuts";
import type { SearchProvider, SearchResult } from "@cloudflare/nimbus-docs/types";
import { provider } from "./providers/pagefind";

export interface SearchConfig {
  command: UiCommandElement;
  input: HTMLInputElement;
  resultsContainer: HTMLElement;
  emptyState: HTMLElement;
  provider: SearchProvider;
  onNavigate?: (url: string) => void;
}

export interface SearchInstance {
  reset(): Promise<void>;
  destroy(): void;
}

export function initSearch(config: SearchConfig): SearchInstance {
  const { command, input, resultsContainer, emptyState, provider, onNavigate } = config;

  let initialized = false;
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let activeController: AbortController | undefined;

  void customElements.whenDefined("ui-command").then(() => {
    command.filter = () => true;
  });

  function clearResults(): void {
    resultsContainer.replaceChildren();
    resultsContainer.hidden = true;
  }

  function buildItem(title: string, url: string, snippet?: string, isSub = false): HTMLElement {
    const item = document.createElement("ui-command-item");
    item.setAttribute("value", url);
    item.className = isSub
      ? "ms-4 block border-s border-border rounded-e-lg ps-3 py-1.5 transition-colors cursor-pointer hover:bg-accent data-highlighted:bg-accent"
      : "block rounded-lg px-2.5 py-2 transition-colors cursor-pointer hover:bg-accent data-highlighted:bg-accent";

    const titleEl = document.createElement("span");
    titleEl.className = isSub
      ? "block truncate text-xs text-muted-foreground"
      : "block truncate text-sm font-medium text-foreground";
    titleEl.textContent = title;
    item.appendChild(titleEl);

    if (snippet) {
      const snippetEl = document.createElement("p");
      snippetEl.className = "mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground";
      snippetEl.innerHTML = snippet;
      item.appendChild(snippetEl);
    }

    return item;
  }

  function buildResult(result: SearchResult): HTMLElement[] {
    const main = buildItem(result.title, result.url, result.snippet, false);
    const subs = (result.subResults ?? [])
      .filter((sub) => sub.url !== result.url)
      .slice(0, 3)
      .map((sub) => buildItem(sub.title, sub.url, undefined, true));
    return [main, ...subs];
  }

  async function ensureInitialized(): Promise<boolean> {
    if (initialized) return true;
    try {
      await provider.init?.();
      initialized = true;
      return true;
    } catch {
      emptyState.textContent = import.meta.env.DEV
        ? "搜索索引将在生产构建后可用。"
        : "搜索加载失败。请检查网络后刷新页面；若仍然失败，请联系站点维护者重新构建并部署搜索索引。";
      return false;
    }
  }

  async function runSearch(query: string): Promise<void> {
    activeController?.abort();
    activeController = new AbortController();
    const signal = activeController.signal;

    emptyState.style.display = "";
    emptyState.textContent = "搜索中…";
    command.setAttribute("status", "loading");
    clearResults();

    if (!(await ensureInitialized()) || signal.aborted) {
      command.removeAttribute("status");
      return;
    }

    try {
      const results = await provider.search(query, { signal });
      if (signal.aborted) return;

      command.removeAttribute("status");
      clearResults();

      if (results.length === 0) {
        emptyState.style.display = "";
        emptyState.textContent = "没有找到结果。";
        return;
      }

      emptyState.style.display = "none";
      for (const result of results) resultsContainer.append(...buildResult(result));
      resultsContainer.hidden = false;
    } catch {
      if (signal.aborted) return;
      command.removeAttribute("status");
      clearResults();
      emptyState.style.display = "";
      emptyState.textContent = "搜索暂时不可用。";
    }
  }

  function handleQueryChange(): void {
    activeController?.abort();
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      const query = input.value.trim();
      if (!query) {
        clearResults();
        emptyState.style.display = "";
        emptyState.textContent = "输入关键词开始搜索…";
        return;
      }
      void runSearch(query);
    }, 150);
  }

  function handleAction(event: Event): void {
    const { value } = (event as CustomEvent<{ value: string }>).detail;
    if (!value) return;
    onNavigate?.(value);
  }

  input.addEventListener("input", handleQueryChange);
  command.addEventListener("action", handleAction);

  return {
    async reset() {
      activeController?.abort();
      if (debounceTimer) clearTimeout(debounceTimer);
      input.value = "";
      command.query = "";
      input.focus();
      clearResults();
      emptyState.style.display = "";
      emptyState.textContent = "输入关键词开始搜索…";
      await ensureInitialized();
    },
    destroy() {
      activeController?.abort();
      if (debounceTimer) clearTimeout(debounceTimer);
      input.removeEventListener("input", handleQueryChange);
      command.removeEventListener("action", handleAction);
    },
  };
}

type SearchDialogElement = UiDialogElement & {
  __openSearchDialog?: () => void;
};

function primaryDialog(): SearchDialogElement | null {
  return document.querySelector<SearchDialogElement>("[data-search-dialog][data-search-ready]");
}

let globalsBound = false;

function bindGlobals() {
  if (globalsBound) return;
  globalsBound = true;

  document.addEventListener("action", (event) => {
    const btn = (event.target as Element | null)?.closest("[data-search-trigger-wrap]");
    if (!btn) return;
    primaryDialog()?.__openSearchDialog?.();
  }, true);

  onShortcut(shortcuts.search, (event) => {
    const dialog = primaryDialog();
    if (!dialog) return;
    event.preventDefault();
    if (dialog.open) dialog.open = false;
    else dialog.__openSearchDialog?.();
  });
}

mount("[data-search-dialog]", (root) => {
  const dialog = root as SearchDialogElement;
  dialog.setAttribute("data-search-ready", "true");

  const command = dialog.querySelector<UiCommandElement>("[data-search-command]");
  const input = dialog.querySelector<HTMLInputElement>("[data-search-input]");
  const resultsContainer = dialog.querySelector<HTMLElement>("[data-search-results]");
  const emptyState = dialog.querySelector<HTMLElement>("[data-search-empty]");
  if (!command || !input || !resultsContainer || !emptyState) return () => {};

  const search = initSearch({
    command,
    input,
    resultsContainer,
    emptyState,
    provider,
    onNavigate: (url) => {
      dialog.open = false;
      window.location.assign(url);
    },
  });

  dialog.__openSearchDialog = () => {
    dialog.open = true;
    void search.reset();
  };

  const onOpenChange = (event: Event) => {
    const open = (event as CustomEvent<{ value: boolean }>).detail.value;
    if (open) requestAnimationFrame(() => input.focus());
  };
  dialog.addEventListener("openchange", onOpenChange);

  return () => {
    dialog.removeEventListener("openchange", onOpenChange);
    search.destroy();
  };
});

bindGlobals();
