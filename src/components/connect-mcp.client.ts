import "@ui-sdk/web/button";
import { mount } from "@cloudflare/nimbus-docs/client";
import { notify } from "@/lib/toast";

const RESET_MS = 1500;

function initConnectMcp(root: HTMLElement): () => void {
  const button = root.querySelector<HTMLButtonElement>("[data-nb-connect-mcp-copy]");
  const uiButton = button?.closest("ui-button") ?? button;
  const label = root.querySelector<HTMLElement>("[data-nb-connect-mcp-label]");
  const status = root.querySelector<HTMLElement>("[data-nb-connect-mcp-status]");
  const url = button?.dataset.copy;
  if (!button || !uiButton || !label || !url) return () => {};

  const idle = label.textContent;
  let timer: number | undefined;
  const onCopy = async () => {
    let copied = true;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      copied = false;
    }
    if (!root.isConnected) return;
    label.textContent = copied ? "已复制" : "复制失败";
    if (status) status.textContent = copied ? "已复制 MCP 服务地址" : "复制 MCP 服务地址失败";
    if (copied) notify("已复制 MCP 服务地址");
    if (timer !== undefined) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      label.textContent = idle;
      if (status) status.textContent = "";
    }, RESET_MS);
  };
  uiButton.addEventListener("action", onCopy);

  return () => {
    uiButton.removeEventListener("action", onCopy);
    if (timer !== undefined) window.clearTimeout(timer);
  };
}

mount("[data-nb-connect-mcp]", initConnectMcp);
