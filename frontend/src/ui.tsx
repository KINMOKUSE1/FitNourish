import * as Label from "@radix-ui/react-label";
import type { InputHTMLAttributes, ButtonHTMLAttributes } from "react";
import { forwardRef } from "react";
import { Button as PrimitiveButton } from "./components/ui/button";
export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { label: string }
>(({ label, id, ...props }, ref) => (
  <div className="field">
    <Label.Root htmlFor={id}>{label}</Label.Root>
    <input id={id} ref={ref} {...props} />
  </div>
));
export function Button(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <PrimitiveButton
      variant={props.type === "button" ? "outline" : "default"}
      {...props}
    />
  );
}
