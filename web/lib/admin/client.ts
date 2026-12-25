import { type Failure, type Result, send } from "../send";

export type AdminFailure = Failure;
export type AdminResult<T> = Result<T>;

export const adminSend = <T = unknown>(
  method: Parameters<typeof send>[0],
  path: string,
  body?: unknown,
): Promise<AdminResult<T>> => send<T>(method, `/admin${path}`, body);
