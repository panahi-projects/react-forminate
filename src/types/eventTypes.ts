import { StoredFunction, HostReference } from "./storedTypes";
import {
  APIEndpointType,
  APIHeadersType,
  APIMethodType,
  Condition,
  FieldIdType,
} from "./primitiveTypes";

/**
 * A request that a field event sends. `"{{fieldId}}"` stands for the value of a
 * field, and in what follows an answer, `"{{$response.name}}"` for a part of it
 * and `"{{$status}}"` for its status.
 */
export interface EventRequest {
  /** It has to be in the `allowedEndpoints` of the form. */
  endpoint: APIEndpointType;
  /** Default: `GET`. */
  method?: APIMethodType;
  /** Added to the endpoint; a list is added once per item. */
  query?: Record<string, unknown>;
  /** Sent as JSON. A value that is only a placeholder keeps its type. */
  body?: unknown;
  /** Only Accept, Accept-Language and Content-Type; others in `onRequest`. */
  headers?: APIHeadersType;
  /** Milliseconds to wait first. Another event meanwhile starts over. */
  delay?: number;
  /** Milliseconds, at most and by default 30,000. */
  timeout?: number;
  /** Shown below the field while the request is under way. */
  loadingText?: string;
}

/** What the function in `run` gets. The values of passwords are left out. */
export interface EventRunContext {
  fieldId: FieldIdType;
  /** The value of the field itself. */
  value: any;
  values: Record<string, any>;
  /** The answer that the function follows, if there is one. */
  response?: any;
  status?: number;
  /** Aborted once the result is of no use any more. */
  signal: AbortSignal;
}

export type EventActions = EventAction | EventAction[];

/**
 * What a field event does, described by data. Everything in one object happens
 * in this order: `set`, `setOptions`, `message`, `run`, `if`, `request`.
 */
export interface EventAction {
  request?: EventRequest;
  /** After an answer with a status of 200 to 299. */
  onSuccess?: EventActions;
  /** After any other answer, or none. Default: a message. */
  onError?: EventActions;
  /** Values by field id. */
  set?: Record<FieldIdType, unknown>;
  /** Options by the id of a select, multiSelect, radio or checkbox field. */
  setOptions?: Record<FieldIdType, unknown>;
  /** Shown below the field. It does not keep the form from being submitted. */
  message?: string;
  /** Default: `info`. */
  tone?: "info" | "success" | "error";
  /** A condition; `dependsOn` can also be `"$response.name"` or `"$status"`. */
  if?: Condition;
  then?: EventActions;
  else?: EventActions;
  /** Gives back the actions to go on with. */
  run?:
    | ((
        context: EventRunContext
      ) => EventActions | void | Promise<EventActions | void>)
    | StoredFunction
    | HostReference;
}

/**
 * Called before each request of a schema, after its address was checked. What it
 * returns is added to `init`, e.g. `headers` with a token; `false` refuses the
 * request.
 */
export type OnRequestType = (
  url: string,
  init: RequestInit
) => RequestInit | false | void | Promise<RequestInit | false | void>;
