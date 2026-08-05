/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as accounts from "../accounts.js";
import type * as activity from "../activity.js";
import type * as crons from "../crons.js";
import type * as devices from "../devices.js";
import type * as healthCheck from "../healthCheck.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_credentials from "../lib/credentials.js";
import type * as lib_extensionRedirect from "../lib/extensionRedirect.js";
import type * as lib_intervals from "../lib/intervals.js";
import type * as pairing from "../pairing.js";
import type * as preferences from "../preferences.js";
import type * as retention from "../retention.js";
import type * as sync from "../sync.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  accounts: typeof accounts;
  activity: typeof activity;
  crons: typeof crons;
  devices: typeof devices;
  healthCheck: typeof healthCheck;
  "lib/auth": typeof lib_auth;
  "lib/credentials": typeof lib_credentials;
  "lib/extensionRedirect": typeof lib_extensionRedirect;
  "lib/intervals": typeof lib_intervals;
  pairing: typeof pairing;
  preferences: typeof preferences;
  retention: typeof retention;
  sync: typeof sync;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
