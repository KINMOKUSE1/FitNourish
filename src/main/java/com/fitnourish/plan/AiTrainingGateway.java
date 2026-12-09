package com.fitnourish.plan;

import com.fitnourish.profile.StudentProfile;

import java.time.LocalDate;
import java.util.List;

public interface AiTrainingGateway {

    TrainingDraft generate(StudentProfile profile, String prompt);

    class TrainingDraft {
        public LocalDate trainingDate;
        public List<TrainingItem> items;
    }

    class TrainingItem {
        public String exerciseId;
        public int sets;
        public int reps;
        public double weightKg;
    }
}
