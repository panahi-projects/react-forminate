import type { FormDataCollectionType, OnRequestType } from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

const schema: FormDataCollectionType = {
  formId: "events-demo",
  fields: [
    {
      fieldId: "username",
      type: "text",
      label: "Username",
      placeholder: '"admin" is taken',
      events: {
        onCustomChange: {
          if: { dependsOn: "username", condition: "not_equals", value: "" },
          then: {
            request: {
              endpoint: "/api/username-available",
              query: { u: "{{username}}" },
              delay: 400,
              loadingText: "Checking…",
            },
            onSuccess: {
              if: {
                dependsOn: "$response.available",
                condition: "equals",
                value: true,
              },
              then: { message: "This name is free.", tone: "success" },
              else: { message: "This name is taken.", tone: "error" },
            },
          },
        },
      },
    },
    {
      fieldId: "order",
      type: "text",
      label: "Order number (1001 or 1002)",
      _defaultValue: "1001",
    },
    {
      fieldId: "find",
      type: "button",
      text: "Find the order",
      events: {
        onCustomClick: {
          request: {
            endpoint: "/api/orders/{{order}}",
            loadingText: "Looking for it…",
          },
          onSuccess: {
            set: { name: "{{$response.customer.name}}" },
            setOptions: { item: "{{$response.items}}" },
            message: "Found {{$response.items.length}} items.",
            tone: "success",
          },
          onError: {
            if: { dependsOn: "$status", condition: "equals", value: 404 },
            then: { message: "There is no order {{order}}.", tone: "error" },
            else: { message: "Try again later.", tone: "error" },
          },
        },
      },
    },
    { fieldId: "name", type: "text", label: "Name" },
    {
      fieldId: "item",
      type: "select",
      label: "Item to send back",
      placeholder: "Find the order first",
      options: [],
    },
    {
      fieldId: "send",
      type: "button",
      text: "Send it back",
      disabled: {
        not: { dependsOn: "item", condition: "not_equals", value: "" },
      },
      events: {
        onCustomClick: {
          request: {
            method: "POST",
            endpoint: "/api/orders/{{order}}/returns",
            body: { item: "{{item}}", name: "{{name}}" },
          },
          onSuccess: {
            run: ({ response, values }) => ({
              message: `Thank you, ${values.name}. Your ticket is ${response.ticket}.`,
              tone: "success",
            }),
          },
        },
      },
    },
    ...[
      ["redirect", "/api/redirect", "A redirect"],
      ["text", "/api/text", "An answer that is no JSON"],
      ["late", "/api/slow", "An answer after the timeout"],
      ["refused", "/private/data", "An address that is not allowed"],
    ].map(([fieldId, endpoint, text]) => ({
      fieldId,
      type: "button" as const,
      variant: "secondary" as const,
      text: `${text} (see the console)`,
      events: {
        onCustomClick: {
          request: { endpoint, timeout: 1000, loadingText: "Waiting…" },
          onSuccess: { message: "This should not happen." },
        },
      },
    })),
  ],
};

const allowedEndpoints = ["/api/"];

const onRequest: OnRequestType = (url) =>
  url.includes("/returns") ? { headers: { Authorization: "Bearer demo" } } : {};

export const eventsDemo: Demo = {
  id: "events",
  title: "Requests on events",
  summary:
    "What a field event does, written as data: send a request, look at the answer, and then set values, load options, show a message or send the next one.",
  covers: [
    "events",
    "request",
    "onSuccess",
    "onError",
    "set",
    "setOptions",
    "message",
    "if / then / else",
    "run",
    "allowedEndpoints",
    "onRequest",
  ],
  render: () => (
    <DemoForm
      schema={schema}
      allowedEndpoints={allowedEndpoints}
      onRequest={onRequest}
    />
  ),
};
