import { useState } from "react";
import { LockKeyhole } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import { PrivateNoteEditor } from "../profiles/PrivateNote";
export function NoteSheet({
  relationshipId,
  close,
}: {
  relationshipId: string | null;
  close: () => void;
}) {
  const [dirty, setDirty] = useState(false);
  return (
    <Sheet
      open={!!relationshipId}
      onOpenChange={(open) => {
        if (!open && (!dirty || window.confirm("放弃未保存的备注？"))) {
          setDirty(false);
          close();
        }
      }}
    >
      <SheetContent className="desk note-sheet w-full sm:max-w-lg" side="right">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <LockKeyhole size={18} aria-hidden="true" />
            私人备注
          </SheetTitle>
          <SheetDescription className="sr-only">
            当前指导关系的私人备注
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
          {relationshipId && (
            <PrivateNoteEditor
              key={relationshipId}
              relationshipId={relationshipId}
              compact
              onDirtyChange={setDirty}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
