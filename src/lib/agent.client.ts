import { createAgent, registerTools } from "@ui-sdk/web/agent";

const agent = createAgent();
registerTools(agent, { allow: () => true });

declare global {
  interface Window {
    __uiSdkAgent?: typeof agent;
  }
}

if (typeof window !== "undefined") {
  window.__uiSdkAgent = agent;
}

export { agent };
