import { act, fireEvent } from "@testing-library/react";
import { vi } from "vitest";
import { byId, renderForm, sleep } from "../hotfix111/helpers";

export type Sent = {
  url: string;
  init: any;
  body: any;
  /** Answers it, with JSON unless the body is a text already. */
  answer: (body?: unknown, status?: number) => Promise<void>;
  fail: (error?: Error) => Promise<void>;
};

/** A server that answers when the test says so. */
export const server = () => {
  const sent: Sent[] = [];
  const fetch = vi.fn((url: any, init: any = {}) => {
    const request = {
      url: String(url),
      init,
      body: init.body === undefined ? undefined : JSON.parse(init.body),
    } as Sent;
    const answer = new Promise<Response>((resolve, reject) => {
      const settle = (run: () => void) => async () => {
        run();
        await sleep(0);
      };
      request.answer = (body, status = 200) =>
        settle(() =>
          resolve(
            new Response(
              body === undefined || status === 204
                ? null
                : typeof body === "string"
                  ? body
                  : JSON.stringify(body),
              { status }
            )
          )
        )();
      request.fail = (error = new TypeError("Failed to fetch")) =>
        settle(() => reject(error))();
      init.signal?.addEventListener("abort", () =>
        reject(new DOMException("aborted", "AbortError"))
      );
    });
    sent.push(request);
    return answer;
  });
  vi.stubGlobal("fetch", fetch);
  return sent;
};

export const button = (onCustomClick: unknown, rest: any = {}) => ({
  fieldId: "go",
  type: "button",
  text: "Go",
  events: { onCustomClick },
  ...rest,
});

/** Lets the code for the actions load, and what follows happen. */
export const settle = () => sleep(20);
export const click = async (id = "go") => {
  await act(async () => void fireEvent.click(byId(id)));
  await settle();
};
export const statusOf = (id = "go") =>
  document.getElementById(`${id}-status`) as HTMLElement;

/** A form that may ask for everything below /api/. */
export const eventForm = async (fields: any[], rest: any = {}) => {
  const view = await renderForm(fields, {
    ...rest,
    props: { allowedEndpoints: ["/api/"], ...rest.props },
  });
  await settle();
  return view;
};
