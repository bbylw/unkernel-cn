import { toast } from "@ui-sdk/web/toast";

export function notify(title: string, description?: string): string {
  return toast(title, description ? { description } : undefined);
}
