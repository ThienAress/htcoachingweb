import { Notice } from "../ui/Notice";

export function TimeWarning({ children }: { children: string }) {
  return <Notice tone="warning">{children}</Notice>;
}
