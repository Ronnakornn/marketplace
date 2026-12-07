"use client";

import { createContext, useContext } from "react";

export const QuerySessionUserContext = createContext<string | null>(null);

export function useQuerySessionUserId() {
  return useContext(QuerySessionUserContext);
}
