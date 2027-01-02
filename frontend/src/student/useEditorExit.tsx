import { useBlocker } from "react-router";
import { useEffect, useState } from "react";
import { Button } from "../../preview/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../../preview/ui/dialog";
export function useEditorExit(
  dirty: boolean,
  busy: boolean,
  close: () => void,
) {
  const [discard, setDiscard] = useState(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      !["/login", "/password"].includes(nextLocation.pathname) &&
      currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const keepEditing = () => {
    setDiscard(false);
    if (blocker.state === "blocked") blocker.reset();
  };
  return {
    onOpenChange: (open: boolean) => {
      if (open || busy) return;
      if (dirty) setDiscard(true);
      else close();
    },
    confirmation: (
      <Dialog
        open={discard || blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open && !busy) keepEditing();
        }}
      >
        <DialogContent className="student-dialog max-w-[calc(100%_-_32px)] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>放弃这次输入？</DialogTitle>
            <DialogDescription>还没有保存的内容会清除。</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={keepEditing}>
              继续编辑
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => {
                setDiscard(false);
                if (blocker.state === "blocked") blocker.proceed();
                else close();
              }}
            >
              放弃输入
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    ),
  };
}
