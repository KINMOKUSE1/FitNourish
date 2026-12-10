package com.fitnourish.nutrition;

import com.fitnourish.profile.StudentProfile;
import org.springframework.stereotype.Component;

/**
 * 无真实密钥时的确定性替身，返回 ai-stub 草稿，不可直接发布。
 */
@Component
public class StubAiNutritionGateway implements AiNutritionGateway {
    @Override
    public NutritionDraft generate(StudentProfile profile, String prompt) {
        NutritionDraft draft = new NutritionDraft();
        draft.goal = "每日蛋白质摄入充足，控制精制碳水";
        draft.body = "早餐补充蛋白质，训练后 1 小时内进食；晚餐减少油炸食品。";
        draft.mealExample = "早餐：鸡蛋、燕麦；午餐：鸡胸肉、米饭、青菜。";
        return draft;
    }
}
