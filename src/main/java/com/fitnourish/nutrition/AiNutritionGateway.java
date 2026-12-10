package com.fitnourish.nutrition;

import com.fitnourish.profile.StudentProfile;

public interface AiNutritionGateway {
    NutritionDraft generate(StudentProfile profile, String prompt);

    class NutritionDraft {
        public String goal;
        public String body;
        public String mealExample;
    }
}
