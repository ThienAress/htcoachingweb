import {
  practiceCenterResponse, practiceEmailRequest, practiceEmailResponse, type PracticeEmailRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

export function createPracticeCenterApi(request: Client) {
  return {
    read: () => request("/practice-center", practiceCenterResponse),
    async send(input: PracticeEmailRequest) {
      return request("/practice-center/messages", practiceEmailResponse,
        { method: "POST", body: check(practiceEmailRequest.safeParse(input)) });
    },
  };
}
