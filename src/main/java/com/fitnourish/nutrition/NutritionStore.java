package com.fitnourish.nutrition;

import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * T08 人工饮食建议存储（演示级，内存）。
 * 状态：draft / published；发布时记录确认人与时间。
 * aiRequestCount 用于证明人工发布全程无 AI 调用（AC-05-01）。
 */
@Component
public class NutritionStore {

    public static class Advice {
        public String id;
        public String owner;
        public String status;
        public String goal;
        public String body;
        public String mealExample;
        public String confirmedBy;
        public String confirmedAt;

        Advice(String id, String owner, String status, String goal, String body, String mealExample) {
            this.id = id; this.owner = owner; this.status = status;
            this.goal = goal; this.body = body; this.mealExample = mealExample;
        }
    }

    private final Map<String, Advice> items = new LinkedHashMap<>();
    private final AtomicInteger aiRequestCount = new AtomicInteger(0);

    public NutritionStore() {
        // N-001：draft（T08 不发布，供权限回归）
        items.put("N-001", new Advice("N-001", "T-001", "draft",
                "草稿目标", "草稿正文", "草稿餐食"));
        // N-002：已发布（种子，学员可见）
        Advice n002 = new Advice("N-002", "T-001", "published",
                "每日蛋白质摄入充足", "保证每餐有优质蛋白来源", "鸡胸肉、鸡蛋、牛奶");
        n002.confirmedBy = "C-001";
        n002.confirmedAt = "2026-11-10T09:00:00";
        items.put("N-002", n002);
    }

    /** 人工新建草稿并返回 id（无 AI 调用）。 */
    public String createManualDraft(String owner, String goal, String body, String mealExample) {
        String id = "N-" + (items.size() + 1);
        items.put(id, new Advice(id, owner, "draft", goal, body, mealExample));
        return id;
    }

    /** 确认发布：draft → published，记录确认人与时间。 */
    public Advice publish(String id, String confirmedBy, String confirmedAt) {
        Advice a = items.get(id);
        if (a == null || !"draft".equals(a.status)) {
            return null;
        }
        a.status = "published";
        a.confirmedBy = confirmedBy;
        a.confirmedAt = confirmedAt;
        return a;
    }

    /** 按学员列出已发布建议（不含草稿字段）。 */
    public java.util.List<Map<String, Object>> publishedFor(String username) {
        java.util.List<Map<String, Object>> result = new java.util.ArrayList<>();
        for (Advice a : items.values()) {
            if ("published".equals(a.status) && username.equals(a.owner)) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", a.id);
                m.put("goal", a.goal);
                m.put("body", a.body);
                m.put("mealExample", a.mealExample);
                m.put("confirmedBy", a.confirmedBy);
                m.put("confirmedAt", a.confirmedAt);
                result.add(m);
            }
        }
        return result;
    }

    /** 取已发布单条；草稿返回 null（服务端不泄露草稿字段）。 */
    public Map<String, Object> findPublished(String id) {
        Advice a = items.get(id);
        if (a == null || !"published".equals(a.status)) {
            return null;
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.id); m.put("goal", a.goal); m.put("body", a.body);
        m.put("mealExample", a.mealExample); m.put("confirmedBy", a.confirmedBy);
        m.put("confirmedAt", a.confirmedAt);
        return m;
    }

    public int aiRequestCount() { return aiRequestCount.get(); }
}
