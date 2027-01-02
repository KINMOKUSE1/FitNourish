import type { ReactNode } from "react";
import "./theme.css";

export function Frame({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full flex-col bg-linear-to-b from-background to-surface/40 px-2 py-6">
      <div className="mx-auto flex w-full max-w-[1400px] flex-col px-4 font-sans lg:px-8 3xl:max-w-screen-2xl">
        <div className="flex flex-col overflow-hidden rounded-lg border bg-background bg-clip-padding md:flex-1 xl:rounded-xl">
          {children}
        </div>
      </div>
    </main>
  );
}
