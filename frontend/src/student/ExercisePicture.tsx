import { Dumbbell } from "lucide-react";
import { assetFor } from "../library/LibraryBrowse";
export function ExercisePicture({ name }: { name: string }) {
  const src = assetFor(name)?.images[0];
  return (
    <span className="student-exercise-picture">
      {src ? <img src={src} alt="" loading="lazy" /> : <Dumbbell size={27} />}
    </span>
  );
}
