import type { Chat, Message } from "./models";
export interface ViewState {
  scope: string;
  title: string;
  avatar?: string;
  kind?: Chat["kind"];
  memberAvatars?: Chat["memberAvatars"];
  profile: string;
  accountLabel: string;
  backend: string;
  cached: boolean;
  readOnly: boolean;
  repliesEnabled: boolean;
  messages: Message[];
  readThroughAtOpen?: string;
  cursor: string;
  draft: string;
  busy: boolean;
  sending: boolean;
  error: string;
  recovery?: "selectAccount" | "connection" | "signIn";
  historyCheckFailed?: boolean;
  updatesPaused?: boolean;
  note: string;
  updated: string;
  pending: boolean;
  canCheck: boolean;
  sendOnEnter: boolean;
}
