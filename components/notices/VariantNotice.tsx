"use client";
import { createContext, useContext, useState, type ReactNode } from "react";
import type { NoticeMap } from "@/lib/product-notices";
import { NoticeDetails, NoticeWarning } from "./Notice";
const Selection = createContext({
  setVariant: (_id: string) => {},
  notices: {} as NoticeMap,
  variant: "",
});
export function VariantNoticeProvider({
  notices,
  initial,
  children,
}: {
  notices: NoticeMap;
  initial: string;
  children: ReactNode;
}) {
  const [variant, setVariant] = useState(initial);
  return (
    <Selection.Provider value={{ variant, setVariant, notices }}>
      {children}
    </Selection.Provider>
  );
}
export const useNoticeSelection = () => useContext(Selection);
export function SelectedNotice({ summary = false }: { summary?: boolean }) {
  const { notices, variant } = useNoticeSelection();
  const notice = notices[variant] ?? notices.base;
  return summary ? (
    <NoticeWarning notice={notice} />
  ) : (
    <NoticeDetails notice={notice} />
  );
}
