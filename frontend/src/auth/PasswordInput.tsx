import { forwardRef, useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "../../preview/ui/input-group";
export const PasswordInput = forwardRef<
  HTMLInputElement,
  Omit<ComponentProps<"input">, "type">
>(function PasswordInput(props, ref) {
  const [visible, setVisible] = useState(false);
  return (
    <InputGroup className="h-12 bg-white">
      <InputGroupInput
        {...props}
        ref={ref}
        type={visible ? "text" : "password"}
        className="text-base md:text-base"
      />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          type="button"
          size="icon-sm"
          className="min-h-11 min-w-11"
          disabled={props.disabled}
          aria-label={visible ? "隐藏密码" : "显示密码"}
          aria-pressed={visible}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
});
