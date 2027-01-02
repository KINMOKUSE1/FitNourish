import { useEffect, useRef, useState } from "react";
import { ImagePlus, Upload } from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Input } from "../../preview/ui/input";
import { Root as Label } from "@radix-ui/react-label";
import { useEditorExit } from "./useEditorExit";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import { ErrorNotice, useRequestKey } from "../requests";
import { uploadPhoto, photoAngles, type Photo } from "../photos/mutations";
import { businessToday } from "../business-time";
export function StudentPhotoUpload({
  studentId,
  hasCoach,
  close,
  saved,
}: {
  studentId: string;
  hasCoach: boolean;
  close: () => void;
  saved: (photo: Photo) => void;
}) {
  const [day, setDay] = useState(businessToday()),
    [angle, setAngle] = useState<Photo["angle"]>("front"),
    [file, setFile] = useState<File>(),
    [preview, setPreview] = useState<string>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(),
    [validation, setValidation] = useState("");
  const lock = useRef(false),
    key = useRequestKey();
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const exit = useEditorExit(!!file, busy, close);
  return (
    <Sheet open onOpenChange={exit.onOpenChange}>
      <SheetContent
        side="bottom"
        className="student-sheet max-h-[92dvh] gap-0 rounded-t-3xl"
      >
        <SheetHeader>
          <SheetTitle>留下一张进度照片</SheetTitle>
          <SheetDescription>同样的角度，更容易看到之后的变化</SheetDescription>
        </SheetHeader>
        <form
          className="student-editor-form"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!file || lock.current) return;
            setValidation("");
            if (!day || day > businessToday()) {
              setValidation("请选择今天或之前的拍摄日期");
              return;
            }
            if (
              !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
              file.size > 10 * 1024 * 1024
            ) {
              setValidation("请选择不超过10MB的JPG、PNG或WebP图片");
              return;
            }
            lock.current = true;
            setBusy(true);
            setError(undefined);
            try {
              const signature = {
                day,
                angle,
                name: file.name,
                size: file.size,
                lastModified: file.lastModified,
              };
              const result = await uploadPhoto(
                studentId,
                day,
                angle,
                file,
                key.keyFor(signature),
              );
              saved(result);
            } catch (reason) {
              setError(reason);
            } finally {
              lock.current = false;
              setBusy(false);
            }
          }}
        >
          <div className="student-editor-body">
            <fieldset disabled={busy}>
              <div className="student-photo-file">
                <input
                  id="student-photo-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    const selected = event.target.files?.[0];
                    setFile(selected);
                    setPreview(
                      selected ? URL.createObjectURL(selected) : undefined,
                    );
                    setValidation("");
                    setError(undefined);
                    key.resetKey();
                  }}
                  className="sr-only"
                />
                <label htmlFor="student-photo-file">
                  {preview ? (
                    <img src={preview} alt="待上传照片预览" />
                  ) : (
                    <>
                      <ImagePlus size={34} />
                      <strong>从相册选择照片</strong>
                    </>
                  )}
                  <span>
                    {preview ? "更换照片" : "JPG、PNG、WebP · 最大10MB"}
                  </span>
                </label>
              </div>
              <Label htmlFor="student-photo-day">拍摄日期</Label>
              <Input
                id="student-photo-day"
                className="h-11 text-base md:text-base"
                type="date"
                max={businessToday()}
                required
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
              <Label>拍摄角度</Label>
              <div
                className="student-angle-buttons"
                role="group"
                aria-label="照片角度"
              >
                {Object.entries(photoAngles).map(([id, label]) => (
                  <Button
                    key={id}
                    type="button"
                    variant="outline"
                    aria-pressed={angle === id}
                    onClick={() => setAngle(id as Photo["angle"])}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              <p className="student-input-hint">
                {hasCoach
                  ? "指导期内拍摄的照片默认对当前教练可见，可在照片详情修改。"
                  : "当前没有教练，照片仅自己可见。"}
              </p>
            </fieldset>
            <ErrorNotice error={error} />
            {validation && <p role="alert">{validation}</p>}
          </div>
          <div className="student-sheet-action">
            <Button className="student-primary w-full" disabled={busy || !file}>
              {busy ? "正在保存照片…" : "保存照片"}
              <Upload size={18} />
            </Button>
          </div>
        </form>
      </SheetContent>
      {exit.confirmation}
    </Sheet>
  );
}
