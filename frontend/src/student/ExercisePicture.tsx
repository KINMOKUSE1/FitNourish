import { LibraryPicture } from "./LibraryPicture";
export function ExercisePicture({ name }: { name: string }) {
  return (
    <LibraryPicture
      name={name}
      kind="exercise"
      className="student-exercise-picture"
    />
  );
}
