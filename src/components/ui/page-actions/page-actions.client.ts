import "@ui-sdk/web/button";
import { mount } from "@cloudflare/nimbus-docs/client";
import { notify } from "@/lib/toast";

function initPageActions(root: HTMLElement): () => void {
  const copyBtn = root.querySelector<HTMLButtonElement>("[data-nb-page-actions-copy]");
  const uiButton = copyBtn?.closest("ui-button") ?? copyBtn;
  const copyIcon = root.querySelector<SVGElement>("[data-nb-page-actions-copy-icon]");
  const checkIcon = root.querySelector<SVGElement>("[data-nb-page-actions-check-icon]");
  const label = root.querySelector<HTMLSpanElement>("[data-nb-page-actions-label]");
  const mdUrl = root.dataset.mdUrl;

  if (!copyBtn || !uiButton || !mdUrl) return () => {};

  let resetTimer: number | undefined;

  function showState(state: "copied" | "error") {
    if (!copyIcon || !checkIcon || !label) return;
    if (state === "copied") {
      copyIcon.classList.add("hidden");
      checkIcon.classList.remove("hidden");
      label.textContent = "已复制";
      notify("已复制页面 Markdown");
    } else {
      copyIcon.classList.remove("hidden");
      checkIcon.classList.add("hidden");
      label.textContent = "复制失败";
    }
    if (resetTimer) window.clearTimeout(resetTimer);
    resetTimer = window.setTimeout(() => {
      copyIcon.classList.remove("hidden");
      checkIcon.classList.add("hidden");
      label.textContent = "复制页面";
    }, 1500);
  }

  async function handleCopyPage() {
    const markdown = fetch(mdUrl!).then(async (res) => {
      if (!res.ok) throw new Error(`${res.status}`);
      return new Blob([await res.text()], { type: "text/plain" });
    });
    markdown.catch(() => {});
    try {
      if (typeof ClipboardItem === "function") {
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": markdown })]);
      } else {
        await navigator.clipboard.writeText(await (await markdown).text());
      }
      showState("copied");
    } catch {
      showState("error");
    }
  }

  uiButton.addEventListener("action", handleCopyPage);

  return () => {
    if (resetTimer) window.clearTimeout(resetTimer);
    uiButton.removeEventListener("action", handleCopyPage);
  };
}

mount("[data-nb-page-actions]", initPageActions);
