package com.fitnourish.plan;

import com.fitnourish.admin.Exercise;
import com.fitnourish.admin.ExerciseRepository;
import com.fitnourish.profile.StudentProfile;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.List;

/**
 * 无真实密钥时的确定性替身。返回值明确标记为 ai-stub，不可直接发布。
 */
@Component
public class StubAiTrainingGateway implements AiTrainingGateway {
    private final ExerciseRepository exercises;

    public StubAiTrainingGateway(ExerciseRepository exercises) {
        this.exercises = exercises;
    }

    @Override
    public TrainingDraft generate(StudentProfile profile, String prompt) {
        List<Exercise> enabled = exercises.findAllByOrderByCreatedAtAsc().stream()
                .filter(e -> e.enabled)
                .toList();
        if (enabled.isEmpty()) {
            throw new AiUnavailableException("动作库为空，无法生成训练草稿");
        }
        Exercise exercise = enabled.get(0);
        TrainingItem item = new TrainingItem();
        item.exerciseId = exercise.id;
        item.sets = 3;
        item.reps = 10;
        item.weightKg = 12;

        TrainingDraft draft = new TrainingDraft();
        draft.trainingDate = LocalDate.now().plusDays(7);
        draft.items = List.of(item);
        return draft;
    }
}
