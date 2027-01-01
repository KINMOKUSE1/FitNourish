import { Dumbbell, Utensils } from "lucide-react";
import { assetFor } from "../library/LibraryBrowse";
export function LibraryPicture({
  name,
  kind,
  className = "",
}: {
  name: string;
  kind: "exercise" | "food";
  className?: string;
}) {
  const source = assetFor(name)?.images[0];
  return (
    <span className={className}>
      {source ? (
        <img src={source} alt="" loading="lazy" />
      ) : kind === "food" ? (
        <Utensils size={23} />
      ) : (
        <Dumbbell size={27} />
      )}
    </span>
  );
}
