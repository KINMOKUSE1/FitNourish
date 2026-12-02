package com.fitnourish.ainutrition;

import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * T09 AI 饮食草稿存储（演示级，内存，替身样例）。
 * 只存 draft；从不置 published。学员可见性由控制器服务端判定。
 */
@Component
public class AiNutritionDraftStore {

    public static class Draft {
        public String id;
        public String owner;
        public String status;
        public String goal;
        public String body;
        public String mealExample;
        public String source;

        Draft(String id, String owner, String goal, String body, String mealExample, String source) {
            this.id = id; this.owner = owner; this.status = "draft";
            this.goal = goal; this.body = body; this.mealExample = mealExample; this.source = source;
        }
    }

    private final Map<String, Draft> drafts = new LinkedHashMap<>();

    /** 替身生成：固定三字段草稿，标记为 ai-stub，非真实 AI 调用。 */
    public Draft generateStub(String owner) {
        String id = String.format("N-%03d", drafts.size() + 1);
        Draft d = new Draft(id, owner, "蛋白质目标", "建议正文：均衡摄入", "燕麦、鸡蛋、牛奶", "ai-stub");
        drafts.put(id, d);
        return d;
    }

    public Map<String, Object> view(String id, String username) {
        Draft d = drafts.get(id);
        if (d == null || !username.equals(d.owner)) return null;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", d.id); m.put("status", d.status); m.put("goal", d.goal);
        m.put("body", d.body); m.put("mealExample", d.mealExample); m.put("source", d.source);
        return m;
    }

    public int count() { return drafts.size(); }
}
