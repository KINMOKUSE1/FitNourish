import { createContext, useContext } from "react";
import { Button as ShadButton } from "../preview/ui/button";
import { Input as ShadInput } from "../preview/ui/input";
import * as Label from "@radix-ui/react-label";
import type { InputHTMLAttributes, ButtonHTMLAttributes } from "react";
import { forwardRef } from "react";

export const Modern = createContext(false);
export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { label: string }
>(({ label, id, ...props }, ref) => {
  const Control = useContext(Modern) ? ShadInput : "input";
  return (
    <div className="field">
      <Label.Root htmlFor={id}>{label}</Label.Root>
      <Control id={id} ref={ref} {...props} />
    </div>
  );
});
export function Button({
  variant,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "outline" | "ghost" | "destructive" | "default" | "secondary";
}) {
  if (useContext(Modern))
    return (
      <ShadButton
        variant={
          variant ??
          (props.onClick || props.type === "button" ? "outline" : "default")
        }
        {...props}
      />
    );
  return <button {...props} />;
}
