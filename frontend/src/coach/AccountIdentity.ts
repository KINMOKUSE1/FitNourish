import { createContext, useContext } from "react";
import { useLoaderData } from "react-router";
import type { Identity } from "../api";
export const AccountIdentity = createContext<Identity | undefined>(undefined);
export function useAccountIdentity() {
  const route = useLoaderData<Identity>();
  return useContext(AccountIdentity) ?? route;
}
